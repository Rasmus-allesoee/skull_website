import path from "node:path";
import { readFileSync } from "node:fs";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { analysePhotoBytes } from "../../../scripts/lib/submission-artifacts";
import { rulesConfig } from "../../../tests/fixtures/submissions/repository";
import type { PixelImage } from "./photo-fingerprint";
import {
  backgroundModel,
  photoBlur,
  photoOverview,
  toPhotoQuality,
} from "./photo-metrics";

/** A textured oval "skull" with fine, seeded detail, on transparency or a colour. */
function skull(options: {
  width?: number;
  height?: number;
  background?: [number, number, number];
  gain?: [number, number, number];
  offsetX?: number;
}): PixelImage {
  const {
    width = 600,
    height = 400,
    background,
    gain = [1, 1, 1],
    offsetX = 0,
  } = options;
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const u = (x - width / 2 - offsetX) / (width * 0.38);
      const v = (y - height / 2) / (height * 0.32);
      if (u * u + v * v <= 1) {
        // Bone tone with fine speckled detail.
        const shade = 150 + random() * 80;
        data[offset] = Math.min(255, shade * gain[0]);
        data[offset + 1] = Math.min(255, shade * 0.95 * gain[1]);
        data[offset + 2] = Math.min(255, shade * 0.82 * gain[2]);
        data[offset + 3] = 255;
      } else if (background) {
        data.set([...background, 255], offset);
      }
    }
  }
  return { data, width, height, channels: 4 };
}

// Some cases decode real photographs; allow for a busy machine.
describe("photo-quality statistics", { timeout: 30_000 }, () => {
  it("measures blur inside the subject, not at its outline", async () => {
    // A real published cut-out, then the same photo blurred (σ = 3 px), the
    // softness every calibration copy at that blur was flagged for.
    const bytes = readFileSync(
      path.join(
        process.cwd(),
        "public/media/specimens/SPEC-0001/SPEC-0001__lateral.webp",
      ),
    );
    const soft = await sharp(bytes).blur(3).png().toBuffer();
    const original = await analysePhotoBytes(new Uint8Array(bytes));
    const softened = await analysePhotoBytes(new Uint8Array(soft));
    expect(original.quality.blur).toBeLessThan(
      rulesConfig.photos.quality.max_blur,
    );
    expect(softened.quality.blur).toBeGreaterThan(
      rulesConfig.photos.quality.max_blur,
    );
  });

  it("finds clipped highlights, under-exposure and colour casts in the subject", () => {
    const normal = photoOverview(skull({}));
    expect(normal.transparent).toBe(true);
    expect(normal.clippedHighlights).toBe(0);
    expect(normal.highlightLevel).toBeGreaterThan(
      rulesConfig.photos.quality.min_highlight_level,
    );

    const bright = photoOverview(skull({ gain: [1.6, 1.6, 1.6] }));
    expect(bright.clippedHighlights).toBeGreaterThan(
      rulesConfig.photos.quality.max_clipped_share,
    );
    const dark = photoOverview(skull({ gain: [0.5, 0.5, 0.5] }));
    expect(dark.highlightLevel).toBeLessThan(
      rulesConfig.photos.quality.min_highlight_level,
    );

    const reference = rulesConfig.photos.quality.cast_reference;
    const distance = (overview: ReturnType<typeof photoOverview>) =>
      Math.hypot(overview.cast.a - reference.a, overview.cast.b - reference.b);
    expect(distance(normal)).toBeLessThan(
      rulesConfig.photos.quality.max_cast_distance,
    );
    const blue = photoOverview(skull({ gain: [0.8, 0.95, 1.25] }));
    expect(blue.cast.b).toBeLessThan(normal.cast.b);
    expect(distance(blue)).toBeGreaterThan(
      rulesConfig.photos.quality.max_cast_distance,
    );
  });

  it("ignores a subject too small to measure", () => {
    const tiny: PixelImage = {
      data: new Uint8ClampedArray(8 * 8 * 4).fill(200),
      width: 8,
      height: 8,
      channels: 4,
    };
    expect(photoBlur(tiny, null)).toBe(0);
  });

  it("notices a subject cut off by the frame", () => {
    expect(photoOverview(skull({})).edgeContact).toBe(0);
    expect(photoOverview(skull({ offsetX: 200 })).edgeContact).toBeGreaterThan(
      rulesConfig.photos.quality.max_edge_contact,
    );
  });

  it("estimates the subject of a photo with a plain background", () => {
    const image = skull({ background: [24, 26, 25] });
    expect(backgroundModel(image).colour).toEqual([24, 26, 25]);
    const overview = photoOverview(image);
    expect(overview.transparent).toBe(false);
    expect(overview.subject.width).toBeCloseTo(0.76, 1);
    expect(toPhotoQuality(overview, 0.3).mask).toBe("estimated");
  });

  it("finds nothing to warn about in a sample of published photographs", async () => {
    // A mammal lateral, a bird lateral and a mandible; the full set of 104 is
    // checked by `pnpm submissions:photo-report` (plan section 17).
    for (const file of [
      "SPEC-0001/SPEC-0001__lateral.webp",
      "SPEC-0006/SPEC-0006__lateral.webp",
      "SPEC-0018/SPEC-0018__mandible-dorsal.webp",
    ]) {
      const bytes = readFileSync(
        path.join(process.cwd(), "public/media/specimens", file),
      );
      const { quality } = await analysePhotoBytes(new Uint8Array(bytes));
      const limits = rulesConfig.photos.quality;
      expect(quality.mask, file).toBe("alpha");
      expect(quality.blur, file).toBeLessThanOrEqual(limits.max_blur);
      expect(quality.clipped_highlights, file).toBeLessThanOrEqual(
        limits.max_clipped_share,
      );
      expect(quality.highlight_level, file).toBeGreaterThanOrEqual(
        limits.min_highlight_level,
      );
      expect(quality.edge_contact, file).toBeLessThanOrEqual(
        limits.max_edge_contact,
      );
    }
  });
});
