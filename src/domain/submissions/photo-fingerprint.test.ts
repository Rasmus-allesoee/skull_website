import { readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { fingerprintBytes } from "../../../scripts/lib/submission-artifacts";
import { isReferenceSpecimen } from "../../../scripts/lib/reference-collection";

import { rulesConfig } from "../../../tests/fixtures/submissions/repository";
import {
  fingerprintDistance,
  hammingDistance,
  photoFingerprint,
  subjectRegion,
} from "./photo-fingerprint";
import type { PixelImage } from "./photo-fingerprint";
import type { PublishedPhotoFingerprints } from "./rules/types";

/** A synthetic skull: an asymmetric shaded blob at a given offset and scale. */
function image(options: {
  width: number;
  height: number;
  background?: [number, number, number] | "transparent";
  offset?: [number, number];
  scale?: number;
  mirror?: boolean;
}): PixelImage {
  const {
    width,
    height,
    background = "transparent",
    offset = [0, 0],
    scale = 1,
  } = options;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offsetIndex = (y * width + x) * 4;
      const u = ((options.mirror ? width - 1 - x : x) - offset[0]) / scale;
      const v = (y - offset[1]) / scale;
      const inside = u > 20 && u < 180 && v > 30 && v < 90 + u * 0.2;
      if (inside) {
        const shade = 80 + ((u * 1.3 + v * 0.7) % 150);
        data.set([shade, shade * 0.9, shade * 0.8, 255], offsetIndex);
      } else if (background === "transparent") {
        data.set([0, 0, 0, 0], offsetIndex);
      } else {
        data.set([...background, 255], offsetIndex);
      }
    }
  }
  return { data, width, height, channels: 4 };
}

describe("photo fingerprints", () => {
  const original = photoFingerprint(image({ width: 220, height: 160 }));

  it("crops to the subject, whatever the padding", () => {
    expect(subjectRegion(image({ width: 220, height: 160 }))).toEqual(
      expect.objectContaining({ x: 21, y: 31 }),
    );
    const padded = photoFingerprint(
      image({ width: 400, height: 300, offset: [90, 60] }),
    );
    expect(fingerprintDistance(original, padded)).toBeLessThanOrEqual(4);
  });

  it("ignores the background colour and survives scaling and mirroring", () => {
    const onWhite = photoFingerprint(
      image({ width: 220, height: 160, background: [250, 250, 250] }),
    );
    const larger = photoFingerprint(
      image({ width: 440, height: 320, scale: 2 }),
    );
    const mirrored = photoFingerprint(
      image({ width: 220, height: 160, mirror: true }),
    );
    expect(fingerprintDistance(original, onWhite)).toBeLessThanOrEqual(6);
    expect(fingerprintDistance(original, larger)).toBeLessThanOrEqual(6);
    expect(fingerprintDistance(original, mirrored)).toBeLessThanOrEqual(6);
    expect(hammingDistance(original.hash, mirrored.hash)).toBeGreaterThan(20);
  });

  it("refuses to compare fingerprints of different sizes", () => {
    expect(() => hammingDistance("ab", "abc")).toThrow();
  });
});

describe("published photo fingerprints", () => {
  const generated = JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        ".generated/submission-photo-fingerprints-v1.json",
      ),
      "utf8",
    ),
  ) as PublishedPhotoFingerprints;

  it("keep every pair of distinct published photos apart, so none can block another", () => {
    // The reference photos the threshold was calibrated on; a later
    // publication was already compared with them when it was processed.
    const photos = generated.photos.filter((photo) =>
      isReferenceSpecimen(photo.specimen_id),
    );
    expect(photos).toHaveLength(110);
    let closest = Infinity;
    for (let left = 0; left < photos.length; left += 1) {
      for (let right = left + 1; right < photos.length; right += 1) {
        closest = Math.min(
          closest,
          fingerprintDistance(photos[left]!, photos[right]!),
        );
      }
    }
    // Measured 2026-12-01: 25 of 256 bits (two harbour seal mandibles).
    expect(closest).toBeGreaterThan(
      rulesConfig.photos.published_similar_distance,
    );
  });

  it("recognize re-encoded, resized and mirrored copies of a published photo", async () => {
    const file = path.join(
      process.cwd(),
      "public/media/specimens/SPEC-0018/SPEC-0018__lateral.webp",
    );
    const published = generated.photos.find(
      (photo) => photo.specimen_id === "SPEC-0018" && photo.view === "lateral",
    )!;
    const bytes = readFileSync(file);
    const copies = await Promise.all([
      sharp(bytes).resize({ width: 1200 }).webp({ quality: 60 }).toBuffer(),
      sharp(bytes).flop().png().toBuffer(),
      sharp(bytes)
        .flatten({ background: "#0b0d0c" })
        .jpeg({ quality: 70 })
        .toBuffer(),
    ]);
    for (const copy of copies) {
      const distance = fingerprintDistance(
        await fingerprintBytes(copy),
        published,
      );
      expect(distance).toBeLessThanOrEqual(
        rulesConfig.photos.published_similar_distance,
      );
    }
    expect(
      fingerprintDistance(await fingerprintBytes(copies[0]!), published),
    ).toBeLessThanOrEqual(rulesConfig.photos.published_duplicate_distance);
  });
});
