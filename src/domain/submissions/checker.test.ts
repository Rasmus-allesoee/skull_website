import { describe, expect, it } from "vitest";

import { rulesConfig } from "../../../tests/fixtures/submissions/repository";
import {
  checkerInput,
  findSubject,
  previewCutout,
  subjectCrop,
  trimToSubject,
} from "./checker";
import type { Region } from "./checker";
import { assessCutout } from "./cutout";
import type { Plane } from "./cutout";

const checker = rulesConfig.photos.checker;
const cutout = rulesConfig.photos.cutout;
const width = 400;
const height = 300;

function plane(inside: (x: number, y: number) => boolean): Plane {
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data[y * width + x] = inside(x, y) ? 1 : 0;
  }
  return { width, height, data };
}

const ellipse = (x: number, y: number) =>
  ((x - 200) / 120) ** 2 + ((y - 140) / 70) ** 2 <= 1;
/** A stand under the skull, reaching the bottom of the frame. */
const stand = (x: number, y: number) => x >= 190 && x < 210 && y >= 200;
const area = (p: Plane) =>
  p.data.reduce((sum, v) => sum + (v >= 0.5 ? 1 : 0), 0);
const flat = new Float32Array(width * height).fill(100);

describe("checkerInput", () => {
  it("scales by the brightest value, then normalizes per channel", () => {
    // One pixel: RGB 200, 100, 0 in a 1 × 1 input.
    const tensor = checkerInput([200, 100, 0, 255], 4, 1);
    expect(tensor[0]).toBeCloseTo((1 - 0.485) / 0.229, 5);
    expect(tensor[1]).toBeCloseTo((0.5 - 0.456) / 0.224, 5);
    expect(tensor[2]).toBeCloseTo((0 - 0.406) / 0.225, 5);
  });
});

describe("subjectCrop", () => {
  it("frames the subject with a margin", () => {
    const crop = subjectCrop(plane(ellipse), checker)!;
    expect(crop.x).toBeLessThan(80);
    expect(crop.x + crop.width).toBeGreaterThan(320);
    expect(crop.y).toBeLessThan(70);
    expect(crop.y + crop.height).toBeGreaterThan(220);
    expect(crop.y + crop.height).toBeLessThan(height);
  });

  it("skips a crop that is nearly the whole frame, and an empty photo", () => {
    expect(
      subjectCrop(
        plane(() => true),
        checker,
      ),
    ).toBeNull();
    expect(
      subjectCrop(
        plane(() => false),
        checker,
      ),
    ).toBeNull();
  });
});

describe("findSubject", () => {
  it("runs the whole photo, then the subject's crop", async () => {
    const regions: Region[] = [];
    const size = checker.input_px;
    const subject = await findSubject({
      width,
      height,
      config: { ...checker, crop_margin: 0.1 },
      sample: async (region) => {
        regions.push(region);
        return new Float32Array(3 * size * size);
      },
      // First pass: the middle ninth is the subject. Second: all of the crop.
      infer: async () => {
        const out = new Float32Array(size * size);
        const all = regions.length > 1;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const middle =
              x > size / 3 &&
              x < (2 * size) / 3 &&
              y > size / 3 &&
              y < (2 * size) / 3;
            out[y * size + x] = all || middle ? 8 : -8; // logits
          }
        }
        return out;
      },
    });
    expect(regions).toHaveLength(2);
    expect(regions[0]).toEqual({ x: 0, y: 0, width, height });
    const crop = regions[1]!;
    expect(crop.width).toBeLessThan(width);
    // Inside the crop the second pass wins; outside it nothing is subject.
    expect(subject.data[(crop.y + 1) * width + crop.x + 1]).toBeGreaterThan(
      0.99,
    );
    expect(subject.data[0]).toBe(0);
  });
});

describe("trimToSubject", () => {
  it("removes a stand the cut-out kept but the checker did not", () => {
    const primary = plane((x, y) => ellipse(x, y) || stand(x, y));
    const result = trimToSubject({
      primary,
      second: primary,
      subject: plane(ellipse),
      checker,
      cutout,
    });
    expect(result.status).toBe("trimmed");
    expect(area(result.primary)).toBeGreaterThanOrEqual(area(plane(ellipse)));
    // The stand is gone beyond the trim margin, but the skull is whole.
    expect(result.primary.data[(height - 1) * width + 200]).toBe(0);
    expect(result.primary.data[140 * width + 200]).toBe(1);
    expect(result.removed).toBeGreaterThan(0);
  });

  it("drops detached pieces outside the skull, keeps those inside it", () => {
    // A fragment just below the skull (inside the trim margin) and a
    // detached tooth inside the checker's core.
    const fragment = (x: number, y: number) =>
      x >= 150 && x < 170 && y >= 213 && y < 218;
    const subject = plane(
      (x, y) => ellipse(x, y) || (x >= 300 && x < 330 && y >= 40 && y < 60),
    );
    const tooth = (x: number, y: number) =>
      x >= 305 && x < 325 && y >= 45 && y < 55;
    const primary = plane(
      (x, y) => ellipse(x, y) || fragment(x, y) || tooth(x, y),
    );
    const result = trimToSubject({
      primary,
      second: primary,
      subject,
      checker,
      cutout,
    });
    expect(result.status).toBe("trimmed");
    expect(result.primary.data[215 * width + 160]).toBe(0);
    expect(result.primary.data[50 * width + 315]).toBe(1);
  });

  it("refuses a trim that would remove much of the cut-out", () => {
    const primary = plane(ellipse);
    const result = trimToSubject({
      primary,
      second: primary,
      subject: plane((x, y) => Math.hypot(x - 100, y - 140) < 15),
      checker,
      cutout,
    });
    expect(result.status).toBe("refused");
    expect(result.removed).toBeGreaterThan(checker.max_trim_share);
    expect(result.primary).toBe(primary);
  });

  it("leaves a cut-out that matches the checker unchanged", () => {
    const primary = plane(ellipse);
    const result = trimToSubject({
      primary,
      second: primary,
      subject: primary,
      checker,
      cutout,
    });
    expect(result.status).toBe("unchanged");
    expect(result.primary).toBe(primary);
  });

  it("trims what only the second model kept when the first needs no trim", () => {
    const primary = plane(ellipse);
    const second = plane((x, y) => ellipse(x, y) || stand(x, y));
    const result = trimToSubject({
      primary,
      second,
      subject: primary,
      checker,
      cutout,
    });
    expect(result.status).toBe("unchanged");
    expect(result.primary).toBe(primary);
    expect(result.second.data[(height - 1) * width + 200]).toBe(0);
    const assessment = assessCutout({
      view: "frontal",
      primary: result.primary,
      second: result.second,
      luminance: flat,
      config: cutout,
    });
    expect(assessment.outcome).toBe("clean");
  });
});

describe("previewCutout", () => {
  it("reports a stand the checker sees, and nothing for a lone skull", () => {
    const withStand = previewCutout({
      view: "frontal",
      subject: plane((x, y) => ellipse(x, y) || stand(x, y)),
      luminance: flat,
      checker,
      cutout,
    });
    expect(withStand.reasons).toEqual(["edge"]);
    const alone = previewCutout({
      view: "frontal",
      subject: plane(ellipse),
      luminance: flat,
      checker,
      cutout,
    });
    expect(alone.reasons).toEqual([]);
    expect(alone.signals.mirror).toBeNull();
  });
});

describe("assessCutout with the checker", () => {
  it("asks for a new photo when the checker found a different subject", () => {
    const primary = plane(ellipse);
    const result = assessCutout({
      view: "dorsal",
      primary,
      second: primary,
      luminance: flat,
      config: cutout,
      subjectConflict: true,
    });
    expect(result.outcome).toBe("retake");
    expect(result.reasons).toEqual(["subject"]);
  });
});
