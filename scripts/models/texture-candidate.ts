import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import { sha256 } from "./glb";

interface View {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
}
interface Document {
  bufferViews: View[];
  buffers: { byteLength: number; uri?: string }[];
  images: { mimeType: string; bufferView?: number; uri?: string }[];
  textures: { source?: number; extensions?: Record<string, unknown> }[];
  extensionsRequired?: string[];
  extensionsUsed?: string[];
}

/** Rewrite the image container only. Every non-image buffer view is copied verbatim. */
export async function textureCandidate(
  source: Buffer,
  out: string,
  encoder: string,
  size?: number,
) {
  const jsonLength = source.readUInt32LE(12);
  const json = JSON.parse(
    source.subarray(20, 20 + jsonLength).toString(),
  ) as Document;
  const binary = source.subarray(28 + jsonLength);
  if (
    json.images.length !== 1 ||
    json.textures.length !== 1 ||
    json.images[0]?.mimeType !== "image/jpeg"
  )
    throw new Error(
      "Texture experiment currently accepts the pilot's single embedded JPEG only",
    );
  const image = json.images[0];
  const viewIndex = image.bufferView;
  if (viewIndex === undefined)
    throw new Error("Expected embedded source image");
  const view = json.bufferViews[viewIndex]!;
  const jpeg = binary.subarray(
    view.byteOffset ?? 0,
    (view.byteOffset ?? 0) + view.byteLength,
  );
  await mkdir(out, { recursive: true });
  const png = path.join(out, "texture.png");
  const ktx = path.join(out, "texture.ktx2");
  let pipeline = sharp(jpeg);
  const original = await pipeline.metadata();
  if (size)
    pipeline = pipeline.resize({
      width: size,
      height: size,
      fit: "inside",
      withoutEnlargement: true,
    });
  await pipeline.png().toFile(png);
  const args = [
    "--t2",
    "--encode",
    "uastc",
    "--uastc_quality",
    "3",
    "--zcmp",
    "18",
    "--genmipmap",
    "--assign_oetf",
    "srgb",
    "--assign_primaries",
    "bt709",
    "--threads",
    "4",
    ktx,
    png,
  ];
  const start = performance.now();
  await promisify(execFile)(encoder, args, { maxBuffer: 1024 * 1024 });
  const encoded = await readFile(ktx);
  const chunks: Buffer[] = [];
  let offset = 0;
  const preserved: string[] = [];
  json.bufferViews.forEach((v, i) => {
    const bytes =
      i === viewIndex
        ? encoded
        : binary.subarray(
            v.byteOffset ?? 0,
            (v.byteOffset ?? 0) + v.byteLength,
          );
    if (i !== viewIndex) preserved.push(sha256(bytes));
    v.byteOffset = offset;
    v.byteLength = bytes.length;
    v.buffer = 0;
    const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
    bytes.copy(padded);
    chunks.push(padded);
    offset += padded.length;
  });
  image.mimeType = "image/ktx2";
  const texture = json.textures[0]!;
  delete texture.source;
  texture.extensions = {
    ...texture.extensions,
    KHR_texture_basisu: { source: 0 },
  };
  json.extensionsRequired = [
    ...new Set([...(json.extensionsRequired ?? []), "KHR_texture_basisu"]),
  ];
  json.extensionsUsed = [
    ...new Set([...(json.extensionsUsed ?? []), "KHR_texture_basisu"]),
  ];
  json.buffers[0]!.byteLength = offset;
  const jsonBytes = Buffer.from(JSON.stringify(json));
  const paddedJson = Buffer.alloc(Math.ceil(jsonBytes.length / 4) * 4, 32);
  jsonBytes.copy(paddedJson);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + paddedJson.length + offset, 8);
  header.writeUInt32LE(paddedJson.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(offset, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  const result = Buffer.concat([header, paddedJson, binHeader, ...chunks]);
  // Check that rebuilding offsets did not change any compressed geometry view.
  const rebuiltBinary = result.subarray(28 + paddedJson.length);
  const after = json.bufferViews
    .filter((_, i) => i !== viewIndex)
    .map((v) =>
      sha256(
        rebuiltBinary.subarray(
          v.byteOffset ?? 0,
          (v.byteOffset ?? 0) + v.byteLength,
        ),
      ),
    );
  if (JSON.stringify(preserved) !== JSON.stringify(after))
    throw new Error("Geometry payload changed during texture packaging");
  await writeFile(path.join(out, "model.glb"), result);
  if (viewIndex !== json.bufferViews.length - 1)
    throw new Error(
      "External candidate packaging expects the source image view last",
    );
  const geometryBytes = Buffer.concat(chunks.slice(0, viewIndex));
  json.bufferViews.pop();
  delete image.bufferView;
  image.uri = "texture.ktx2";
  json.buffers = [{ byteLength: geometryBytes.length, uri: "geometry.bin" }];
  const entryBytes = Buffer.from(JSON.stringify(json));
  await writeFile(path.join(out, "model.gltf"), entryBytes);
  await writeFile(path.join(out, "geometry.bin"), geometryBytes);
  const resources = [
    {
      path: "model.gltf",
      bytes: entryBytes.length,
      sha256: sha256(entryBytes),
      mime: "model/gltf+json",
    },
    {
      path: "geometry.bin",
      bytes: geometryBytes.length,
      sha256: sha256(geometryBytes),
      mime: "application/octet-stream",
    },
    {
      path: "texture.ktx2",
      bytes: encoded.length,
      sha256: sha256(encoded),
      mime: "image/ktx2",
    },
  ];
  await writeFile(
    path.join(out, "candidate.json"),
    JSON.stringify(
      {
        entry: "model.gltf",
        resources,
        requiredExtensions: json.extensionsRequired,
      },
      null,
      2,
    ) + "\n",
  );
  const report = {
    sourceHash: sha256(source),
    candidateHash: sha256(result),
    originalDimensions: [original.width, original.height],
    candidateResolution: size ?? original.width,
    textureBytes: encoded.length,
    glbBytes: result.length,
    geometryBufferHashes: preserved,
    geometryPreserved: true,
    encodeMilliseconds: Math.round(performance.now() - start),
    recipe: { encoder, args },
    resources,
    publicationStatus: "experiment-only",
    fitsGlbLimit: result.length <= 25 * 1024 * 1024,
    textureFitsSeparateLimit: encoded.length <= 25 * 1024 * 1024,
  };
  await writeFile(
    path.join(out, "report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  return report;
}
