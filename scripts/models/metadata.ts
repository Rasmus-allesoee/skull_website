import { createHash } from "node:crypto";
import sharp from "sharp";
import { sha256 } from "./glb";

export function stripJpegMetadata(input: Buffer): Buffer {
  if (input.readUInt16BE(0) !== 0xffd8) throw new Error("Expected JPEG");
  const parts = [input.subarray(0, 2)];
  let offset = 2;
  while (offset < input.length) {
    const start = offset;
    if (input[offset] !== 0xff) throw new Error("Invalid JPEG marker");
    while (input[offset] === 0xff) offset++;
    const marker = input[offset++]!;
    if (marker === 0xda || marker === 0xd9) {
      parts.push(input.subarray(start));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(input.subarray(start, offset));
      continue;
    }
    const length = input.readUInt16BE(offset);
    if (length < 2 || offset + length > input.length)
      throw new Error("Truncated JPEG segment");
    offset += length;
    // Remove EXIF/XMP (APP1), IPTC (APP13), and private comments; preserve colour profiles.
    if (![0xe1, 0xed, 0xfe].includes(marker))
      parts.push(input.subarray(start, offset));
  }
  return Buffer.concat(parts);
}

async function decodedHash(jpeg: Buffer) {
  const hash = createHash("sha256");
  for await (const chunk of sharp(jpeg).raw()) hash.update(chunk);
  return hash.digest("hex");
}

interface View {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
}
interface Document {
  bufferViews: View[];
  images: { mimeType: string; bufferView: number }[];
  buffers: { byteLength: number }[];
}

export async function sanitizeGlb(source: Buffer) {
  const length = source.readUInt32LE(12);
  const json = JSON.parse(
    source.subarray(20, 20 + length).toString(),
  ) as Document;
  const binary = source.subarray(28 + length);
  const replacements = new Map<number, Buffer>();
  const pixels: string[] = [];
  for (const image of json.images ?? []) {
    const view = json.bufferViews[image.bufferView]!;
    const bytes = binary.subarray(
      view.byteOffset ?? 0,
      (view.byteOffset ?? 0) + view.byteLength,
    );
    const before = await sharp(bytes).metadata();
    if (image.mimeType !== "image/jpeg") {
      if (before.exif || before.iptc || before.xmp)
        throw new Error(
          "Metadata-bearing non-JPEG textures require a reviewed lossless recipe",
        );
      continue;
    }
    if (before.orientation && before.orientation !== 1)
      throw new Error(
        "Non-neutral embedded orientation requires explicit review before metadata removal",
      );
    const clean = stripJpegMetadata(bytes);
    if (clean.equals(bytes)) continue;
    const after = await sharp(clean).metadata();
    if (after.exif || after.iptc || after.xmp)
      throw new Error("Embedded metadata remains after stripping");
    const originalPixels = await decodedHash(bytes);
    if (originalPixels !== (await decodedHash(clean)))
      throw new Error("Metadata removal changed decoded texture pixels");
    pixels.push(originalPixels);
    replacements.set(image.bufferView, clean);
  }
  if (!replacements.size)
    return {
      bytes: source,
      report: {
        metadataStripped: false,
        geometryPreserved: true,
        texturePixelsPreserved: true,
      },
    };
  if (json.bufferViews.some((view) => view.buffer !== 0))
    throw new Error(
      "Metadata packaging for multiple/fallback buffers requires a buffer-aware recipe; original retained",
    );
  const chunks: Buffer[] = [];
  const geometry: string[] = [];
  let offset = 0;
  json.bufferViews.forEach((view, i) => {
    const original = binary.subarray(
      view.byteOffset ?? 0,
      (view.byteOffset ?? 0) + view.byteLength,
    );
    const bytes = replacements.get(i) ?? original;
    if (!replacements.has(i)) geometry.push(sha256(original));
    view.byteOffset = offset;
    view.byteLength = bytes.length;
    view.buffer = 0;
    const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
    bytes.copy(padded);
    chunks.push(padded);
    offset += padded.length;
  });
  json.buffers[0]!.byteLength = offset;
  const text = Buffer.from(JSON.stringify(json));
  const paddedJson = Buffer.alloc(Math.ceil(text.length / 4) * 4, 32);
  text.copy(paddedJson);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + paddedJson.length + offset, 8);
  header.writeUInt32LE(paddedJson.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(offset, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  const bytes = Buffer.concat([header, paddedJson, binHeader, ...chunks]);
  const resultBinary = bytes.subarray(28 + paddedJson.length);
  const afterGeometry = json.bufferViews
    .filter((_, i) => !replacements.has(i))
    .map((view) =>
      sha256(
        resultBinary.subarray(
          view.byteOffset ?? 0,
          (view.byteOffset ?? 0) + view.byteLength,
        ),
      ),
    );
  if (JSON.stringify(geometry) !== JSON.stringify(afterGeometry))
    throw new Error("Geometry payload changed while sanitizing");
  return {
    bytes,
    report: {
      metadataStripped: true,
      geometryPreserved: true,
      texturePixelsPreserved: true,
      geometryBufferHashes: geometry,
      texturePixelHashes: pixels,
      bytesRemoved: source.length - bytes.length,
    },
  };
}
