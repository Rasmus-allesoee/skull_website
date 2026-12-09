import { describe, expect, it } from "vitest";

import { rulesConfig } from "../../../tests/fixtures/submissions/repository";
import {
  assessCutout,
  cutBelow,
  edgeContact,
  safeMask,
  toMask,
} from "./cutout";
import type { Plane } from "./cutout";

const config = rulesConfig.photos.cutout;
const width = 400;
const height = 300;

/** A plane that is 1 inside `inside(x, y)` and 0 elsewhere. */
function plane(inside: (x: number, y: number) => boolean): Plane {
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data[y * width + x] = inside(x, y) ? 1 : 0;
  }
  return { width, height, data };
}

const skull = (x: number, y: number) =>
  ((x - 200) / 120) ** 2 + ((y - 150) / 80) ** 2 <= 1;

function luminance(background: number, bone = 200): Float32Array {
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      values[y * width + x] = skull(x, y) ? bone : background;
    }
  }
  return values;
}

describe("assessCutout", () => {
  it("accepts two agreeing masks of a skull clear of the frame", () => {
    const result = assessCutout({
      view: "dorsal",
      primary: plane(skull),
      second: plane(skull),
      luminance: luminance(8),
      config,
    });
    expect(result.outcome).toBe("clean");
    expect(result.reasons).toEqual([]);
    expect(result.signals.agreement).toBe(1);
    expect(result.signals.edge_contact).toBe(0);
    expect(result.signals.mirror).toBeNull();
    expect(result.signals.ring_luminance).toBe(8);
  });

  it("uses the rough edge when only the models disagree, on a dark background", () => {
    const extra = (x: number, y: number) =>
      skull(x, y) || (x >= 330 && x < 380 && y >= 100 && y < 200);
    const result = assessCutout({
      view: "dorsal",
      primary: plane(skull),
      second: plane(extra),
      luminance: luminance(10),
      config,
    });
    expect(result.signals.agreement).toBeLessThan(config.min_agreement);
    expect(result.outcome).toBe("rough-edge");
    expect(result.reasons).toEqual(["disagreement"]);
  });

  it("asks for a new photo when a disagreement would leave a light rim", () => {
    const extra = (x: number, y: number) =>
      skull(x, y) || (x >= 330 && x < 380 && y >= 100 && y < 200);
    const result = assessCutout({
      view: "dorsal",
      primary: plane(skull),
      second: plane(extra),
      luminance: luminance(220),
      config,
    });
    expect(result.outcome).toBe("retake");
    expect(result.reasons).toEqual(["disagreement", "light-background"]);
  });

  it("asks for a new photo when the mask reaches the frame's edge", () => {
    const stand = (x: number, y: number) =>
      skull(x, y) || (x >= 190 && x < 210 && y >= 200);
    const result = assessCutout({
      view: "frontal",
      primary: plane(stand),
      second: plane(stand),
      luminance: luminance(8),
      config,
    });
    expect(result.signals.edge_contact).toBeGreaterThan(
      config.max_edge_contact,
    );
    expect(result.outcome).toBe("retake");
    expect(result.reasons).toEqual(["edge"]);
  });

  it("finds a dimmer mirror image below a lateral view", () => {
    // Smooth texture on rows 100–199; rows 200–279 mirror it at 60%.
    const box = (x: number, y: number) =>
      x >= 80 && x < 320 && y >= 100 && y < 280;
    const values = new Float32Array(width * height).fill(6);
    for (let y = 100; y < 200; y++) {
      for (let x = 80; x < 320; x++) {
        values[y * width + x] =
          60 + 1.5 * (y - 100) + 40 * Math.sin(x / 9 + (y - 100) / 15);
      }
    }
    for (let y = 200; y < 280; y++) {
      for (let x = 80; x < 320; x++) {
        values[y * width + x] = 0.6 * values[(400 - y) * width + x]!;
      }
    }
    const lateral = assessCutout({
      view: "lateral",
      primary: plane(box),
      second: plane(box),
      luminance: values,
      config,
    });
    expect(lateral.signals.mirror).toBeGreaterThan(0.9);
    expect(lateral.reasons).toEqual(["reflection"]);
    expect(lateral.outcome).toBe("retake");
    expect(lateral.reflection_row).toBe(200);

    // Frontal views are not checked: a palate can be symmetric too.
    const frontal = assessCutout({
      view: "frontal",
      primary: plane(box),
      second: plane(box),
      luminance: values,
      config,
    });
    expect(frontal.signals.mirror).toBeNull();
    expect(frontal.outcome).toBe("clean");
  });

  it("asks for a new photo when nothing was found", () => {
    const result = assessCutout({
      view: "dorsal",
      primary: plane(() => false),
      second: plane(() => false),
      luminance: luminance(8),
      config,
    });
    expect(result.reasons).toEqual(["empty"]);
    expect(result.outcome).toBe("retake");
  });

  it("refuses planes of different sizes", () => {
    expect(() =>
      assessCutout({
        view: "dorsal",
        primary: plane(skull),
        second: { width: 10, height: 10, data: new Float32Array(100) },
        luminance: luminance(8),
        config,
      }),
    ).toThrow("share one size");
  });
});

describe("safeMask", () => {
  it("keeps both models' foreground and widens it by the margin", () => {
    const left = plane((x, y) => x >= 100 && x < 150 && y >= 100 && y < 200);
    const right = plane((x, y) => x >= 150 && x < 200 && y >= 100 && y < 200);
    const safe = safeMask(left, right, 0.5, 4);
    const at = (x: number, y: number) => safe.data[y * width + x]!;
    expect(at(120, 150)).toBe(1);
    expect(at(180, 150)).toBe(1);
    // Four pixels outside the union: still inside; six: outside.
    expect(at(203, 150)).toBe(1);
    expect(at(206, 150)).toBe(0);
    expect(toMask(safe, 0.5).reduce((sum, v) => sum + v, 0)).toBeGreaterThan(
      100 * 100,
    );
  });
});

describe("cutBelow", () => {
  it("clears every row below the mirror line", () => {
    const cut = cutBelow(
      plane(() => true),
      220,
    );
    expect(cut.data[220 * width + 5]).toBe(1);
    expect(cut.data[221 * width + 5]).toBe(0);
    expect(cut.data[299 * width + 399]).toBe(0);
  });
});

describe("edgeContact", () => {
  it("is the share of border pixels inside the mask", () => {
    const mask = toMask(
      plane((x, y) => y === 0),
      0.5,
    );
    expect(edgeContact(mask, width, height)).toBeCloseTo(
      width / (2 * width + 2 * (height - 2)),
      6,
    );
  });
});
