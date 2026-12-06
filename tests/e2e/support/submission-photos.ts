import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";

/**
 * Synthetic test photographs for the submission journeys: a textured,
 * bone-coloured oval on transparency, different for every seed, so the
 * fingerprints neither match each other nor a published photograph. They
 * pass the photo-quality rules; nothing private is committed.
 */
export async function syntheticCutout(
  seed: number,
  options: { width?: number; height?: number; touchEdge?: boolean } = {},
): Promise<Buffer> {
  const { width = 2400, height = 1600, touchEdge = false } = options;
  const data = Buffer.alloc(width * height * 4);
  let state = seed * 7919 + 13;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const cx = touchEdge ? width * 0.25 : width / 2 + (random() - 0.5) * 120;
  const rx = width * (0.3 + random() * 0.08);
  const ry = height * (0.24 + random() * 0.06);
  const tilt = (random() - 0.5) * 0.4;
  const blobs = Array.from({ length: 40 }, () => ({
    x: random() * width,
    y: random() * height,
    r: 20 + random() * 120,
    shade: -40 + random() * 50,
  }));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - cx;
      const dy = y - height / 2;
      const u = (dx * Math.cos(tilt) + dy * Math.sin(tilt)) / rx;
      const v = (-dx * Math.sin(tilt) + dy * Math.cos(tilt)) / ry;
      if (u * u + v * v > 1) continue;
      let shade = 160 + random() * 70;
      for (const blob of blobs) {
        if ((x - blob.x) ** 2 + (y - blob.y) ** 2 < blob.r ** 2) {
          shade += blob.shade;
        }
      }
      const offset = (y * width + x) * 4;
      data[offset] = Math.max(0, Math.min(245, shade));
      data[offset + 1] = Math.max(0, Math.min(240, shade * 0.95));
      data[offset + 2] = Math.max(0, Math.min(230, shade * 0.83));
      data[offset + 3] = 255;
    }
  }
  return sharp(data, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 3 })
    .toBuffer();
}

/**
 * The same oval photographed on a dark cloth: a photo with a background,
 * which the form's checking model outlines (ADR 0019). JPEG, like a camera.
 */
export async function syntheticOnCloth(
  seed: number,
  options: { touchEdge?: boolean } = {},
): Promise<Buffer> {
  const cutout = await syntheticCutout(seed, options);
  return sharp(cutout)
    .flatten({ background: { r: 22, g: 20, b: 19 } })
    .jpeg({ quality: 92 })
    .toBuffer();
}

/** Writes photos to a fresh temporary folder and returns their paths. */
export async function writeSyntheticPhotos(
  photos: Record<string, Promise<Buffer>>,
): Promise<Record<string, string>> {
  const directory = mkdtempSync(path.join(tmpdir(), "submission-photos-"));
  const paths: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(photos)) {
    const file = path.join(directory, name);
    writeFileSync(file, await bytes);
    paths[name] = file;
  }
  return paths;
}
