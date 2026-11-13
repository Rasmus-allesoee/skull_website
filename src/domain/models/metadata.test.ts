import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  stripJpegMetadata,
  sanitizeGlb,
} from "../../../scripts/models/metadata";
import { sha256 } from "../../../scripts/models/glb";

describe("lossless model texture metadata removal", () => {
  async function jpeg() {
    return sharp({
      create: { width: 8, height: 8, channels: 3, background: "#b9ad92" },
    })
      .jpeg()
      .withExif({
        IFD0: { Artist: "Private fixture", ImageDescription: "Do not publish" },
      })
      .toBuffer();
  }
  it("removes EXIF while leaving decoded pixels identical", async () => {
    const source = await jpeg();
    const clean = stripJpegMetadata(source);
    expect((await sharp(source).metadata()).exif).toBeDefined();
    expect((await sharp(clean).metadata()).exif).toBeUndefined();
    expect(await sharp(clean).raw().toBuffer()).toEqual(
      await sharp(source).raw().toBuffer(),
    );
    expect(stripJpegMetadata(clean)).toEqual(clean);
  });
  it("repackages the image without altering a non-image geometry payload", async () => {
    const image = await jpeg();
    const geometry = Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]);
    const binary = Buffer.concat([
      geometry,
      image,
      Buffer.alloc((4 - (image.length % 4)) % 4),
    ]);
    const json = {
      asset: { version: "2.0" },
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: geometry.length },
        { buffer: 0, byteOffset: geometry.length, byteLength: image.length },
      ],
      buffers: [{ byteLength: binary.length }],
      images: [{ mimeType: "image/jpeg", bufferView: 1 }],
    };
    const text = Buffer.from(JSON.stringify(json));
    const padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 32);
    text.copy(padded);
    const head = Buffer.alloc(20);
    head.writeUInt32LE(0x46546c67, 0);
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(28 + padded.length + binary.length, 8);
    head.writeUInt32LE(padded.length, 12);
    head.writeUInt32LE(0x4e4f534a, 16);
    const bin = Buffer.alloc(8);
    bin.writeUInt32LE(binary.length, 0);
    bin.writeUInt32LE(0x004e4942, 4);
    const result = await sanitizeGlb(
      Buffer.concat([head, padded, bin, binary]),
    );
    expect(result.report.metadataStripped).toBe(true);
    expect(result.report.geometryBufferHashes).toEqual([sha256(geometry)]);
    expect(result.report.texturePixelsPreserved).toBe(true);
    expect((await sanitizeGlb(result.bytes)).bytes).toEqual(result.bytes);
  });
});
