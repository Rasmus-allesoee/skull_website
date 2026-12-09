import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { exifDate, orientedSize, readImageHeader } from "./image-header";

const bytes = (buffer: Buffer) => new Uint8Array(buffer);

describe("image headers", () => {
  it("reads JPEG size, orientation and capture date, but nothing else", async () => {
    const jpeg = await sharp({
      create: { width: 64, height: 32, channels: 3, background: "#456" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .withExif({
        IFD2: { DateTimeOriginal: "2025:01:18 17:35:00" },
        IFD3: { GPSLatitudeRef: "N" },
      })
      .toBuffer();
    const header = readImageHeader(bytes(jpeg));
    expect(header).toEqual({
      mediaType: "image/jpeg",
      width: 64,
      height: 32,
      alphaCapable: false,
      frames: 1,
      orientation: 6,
      capturedOn: "2025-01-18",
    });
    expect(orientedSize(header)).toEqual({ width: 32, height: 64 });
  });

  it("reads PNG and WebP transparency and sizes", async () => {
    const transparent = {
      create: {
        width: 301,
        height: 199,
        channels: 4 as const,
        background: { r: 1, g: 2, b: 3, alpha: 0.5 },
      },
    };
    const opaque = {
      create: {
        width: 333,
        height: 222,
        channels: 3 as const,
        background: "#123",
      },
    };
    const cases = [
      [await sharp(transparent).png().toBuffer(), "image/png", 301, 199, true],
      [await sharp(opaque).png().toBuffer(), "image/png", 333, 222, false],
      [
        await sharp(transparent).webp().toBuffer(),
        "image/webp",
        301,
        199,
        true,
      ],
      [
        await sharp(transparent).webp({ lossless: true }).toBuffer(),
        "image/webp",
        301,
        199,
        true,
      ],
      [await sharp(opaque).webp().toBuffer(), "image/webp", 333, 222, false],
    ] as const;
    for (const [buffer, mediaType, width, height, alphaCapable] of cases) {
      expect(readImageHeader(bytes(buffer))).toEqual(
        expect.objectContaining({
          mediaType,
          width,
          height,
          alphaCapable,
          frames: 1,
        }),
      );
    }
  });

  it("recognizes animation, HEIC and other formats the form refuses", async () => {
    // Hand-built headers: the reader only looks at chunk structure.
    const chunk = (type: string, body: number[]) => [
      ...Array.from(type, (character) => character.charCodeAt(0)),
      body.length & 0xff,
      (body.length >> 8) & 0xff,
      0,
      0,
      ...body,
    ];
    const vp8x = [0x12, 0, 0, 0, 19, 0, 0, 9, 0, 0];
    const webpChunks = [
      ...chunk("VP8X", vp8x),
      ...chunk("ANIM", [0, 0, 0, 0, 0, 0]),
      ...chunk("ANMF", [0, 0]),
      ...chunk("ANMF", [0, 0]),
      ...chunk("ANMF", [0, 0]),
    ];
    const riff = new Uint8Array([
      ...Array.from("RIFF", (character) => character.charCodeAt(0)),
      0,
      0,
      0,
      0,
      ...Array.from("WEBP", (character) => character.charCodeAt(0)),
      ...webpChunks,
    ]);
    expect(readImageHeader(riff)).toEqual(
      expect.objectContaining({
        mediaType: "image/webp",
        width: 20,
        height: 10,
        alphaCapable: true,
        frames: 3,
      }),
    );
    const pngChunk = (type: string, body: number[]) => [
      0,
      0,
      0,
      body.length,
      ...Array.from(type, (character) => character.charCodeAt(0)),
      ...body,
      0,
      0,
      0,
      0,
    ];
    const apng = new Uint8Array([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      ...pngChunk("IHDR", [0, 0, 0, 20, 0, 0, 0, 10, 8, 2, 0, 0, 0]),
      ...pngChunk("acTL", [0, 0, 0, 4, 0, 0, 0, 0]),
      ...pngChunk("IDAT", []),
    ]);
    expect(readImageHeader(apng)).toEqual(
      expect.objectContaining({
        mediaType: "image/png",
        width: 20,
        height: 10,
        alphaCapable: false,
        frames: 4,
      }),
    );

    const box = (brand: string, compatible: string[]) => {
      const text = `ftyp${brand}\0\0\0\0${compatible.join("")}`;
      const size = 4 + text.length;
      return new Uint8Array([
        0,
        0,
        0,
        size,
        ...Array.from(text, (character) => character.charCodeAt(0)),
      ]);
    };
    expect(readImageHeader(box("heic", ["mif1", "heic"])).mediaType).toBe(
      "image/heic",
    );
    expect(readImageHeader(box("mif1", ["mif1"])).mediaType).toBe("image/heif");
    expect(readImageHeader(box("avif", ["mif1", "avif"])).mediaType).toBe(
      "image/avif",
    );
    expect(
      readImageHeader(new TextEncoder().encode("GIF89a.......")).mediaType,
    ).toBe("image/gif");
    expect(readImageHeader(new Uint8Array([1, 2, 3])).mediaType).toBe(
      "unknown",
    );
  });

  it("survives truncated files without throwing", async () => {
    const jpeg = await sharp({
      create: { width: 40, height: 30, channels: 3, background: "#456" },
    })
      .jpeg()
      .toBuffer();
    for (const length of [3, 10, 40, 120]) {
      expect(() =>
        readImageHeader(bytes(jpeg.subarray(0, length))),
      ).not.toThrow();
    }
  });

  it("accepts only real calendar dates from EXIF", () => {
    expect(exifDate("2025:01:18 17:35:00")).toBe("2025-01-18");
    expect(exifDate("0000:00:00 00:00:00")).toBeNull();
    expect(exifDate("2025:02:30 10:00:00")).toBeNull();
    expect(exifDate("    :  :     :  :  ")).toBeNull();
  });
});
