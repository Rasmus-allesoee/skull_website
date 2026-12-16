import { describe, expect, it } from "vitest";

import {
  arrangeComparisonLayers,
  rotatedBounds,
  comparisonWorldHeight,
  comparisonWorldWidth,
  getFittedComparisonCamera,
  type ComparisonLayerGeometry,
} from "./workbenchLayout";

const layers: ComparisonLayerGeometry[] = [
  {
    key: "a:lateral",
    subjectId: "a",
    subjectIndex: 0,
    view: "lateral",
    width: 240,
    height: 160,
    subjectX: 20,
    subjectY: 10,
    subjectWidth: 200,
    subjectHeight: 140,
  },
  {
    key: "b:lateral",
    subjectId: "b",
    subjectIndex: 1,
    view: "lateral",
    width: 300,
    height: 180,
    subjectX: 30,
    subjectY: 20,
    subjectWidth: 240,
    subjectHeight: 150,
  },
];

const multiViewLayers: ComparisonLayerGeometry[] = [
  ...layers,
  {
    key: "a:frontal",
    subjectId: "a",
    subjectIndex: 0,
    view: "frontal",
    width: 120,
    height: 180,
    subjectX: 15,
    subjectY: 24,
    subjectWidth: 90,
    subjectHeight: 132,
  },
  {
    key: "b:frontal",
    subjectId: "b",
    subjectIndex: 1,
    view: "frontal",
    width: 150,
    height: 210,
    subjectX: 18,
    subjectY: 30,
    subjectWidth: 114,
    subjectHeight: 150,
  },
  {
    key: "c:lateral",
    subjectId: "c",
    subjectIndex: 2,
    view: "lateral",
    width: 220,
    height: 130,
    subjectX: 12,
    subjectY: 14,
    subjectWidth: 190,
    subjectHeight: 100,
  },
];

describe("comparison workbench layout", () => {
  it("builds deterministic in-world placements for every arrangement", () => {
    for (const arrangement of [
      "by-specimen",
      "by-view",
      "side-by-side",
      "overlay-pair",
      "vertical-stack",
      "custom",
    ] as const) {
      const result = arrangeComparisonLayers(layers, arrangement, ["a", "b"]);
      expect(Object.keys(result)).toEqual(["a:lateral", "b:lateral"]);
      for (const placement of Object.values(result)) {
        expect(Number.isFinite(placement.x)).toBe(true);
        expect(Number.isFinite(placement.y)).toBe(true);
        expect(placement.z).toBeGreaterThan(0);
      }
    }
  });

  it("centres a matching directed pair in overlay mode", () => {
    const result = arrangeComparisonLayers(layers, "overlay-pair", ["a", "b"]);
    expect(result["a:lateral"]?.x).toBe(
      comparisonWorldWidth / 2 - layers[0]!.width / 2,
    );
    expect(result["b:lateral"]?.y).toBe(
      comparisonWorldHeight / 2 - 20 - 150 / 2,
    );
  });

  it("overlays every subject within each matching view group", () => {
    const result = arrangeComparisonLayers(multiViewLayers, "overlay-pair", [
      "a",
      "b",
    ]);
    for (const layer of multiViewLayers) {
      const position = result[layer.key]!;
      const first = multiViewLayers.find((item) => item.view === layer.view)!;
      const anchor = result[first.key]!;
      expect(position.x + layer.subjectX + layer.subjectWidth / 2).toBe(
        anchor.x + first.subjectX + first.subjectWidth / 2,
      );
      expect(position.y + layer.subjectY + layer.subjectHeight / 2).toBe(
        anchor.y + first.subjectY + first.subjectHeight / 2,
      );
    }
    expect(result["a:lateral"]?.y).not.toBe(result["a:frontal"]?.y);
  });

  it("fits the arrangement within the camera zoom limits", () => {
    const placements = arrangeComparisonLayers(layers, "side-by-side", null);
    const camera = getFittedComparisonCamera(layers, placements, {
      width: 900,
      height: 500,
    });
    expect(camera.zoom).toBeGreaterThanOrEqual(0.25);
    expect(camera.zoom).toBeLessThanOrEqual(20);
    expect(Number.isFinite(camera.x)).toBe(true);
    expect(Number.isFinite(camera.y)).toBe(true);
  });

  it("centres every visible subject in the custom arrangement", () => {
    const result = arrangeComparisonLayers(multiViewLayers, "custom", null);
    for (const layer of multiViewLayers) {
      expect(result[layer.key]).toEqual({
        x: (comparisonWorldWidth - layer.subjectWidth) / 2 - layer.subjectX,
        y: (comparisonWorldHeight - layer.subjectHeight) / 2 - layer.subjectY,
        z: multiViewLayers.indexOf(layer) + 1,
      });
    }
  });

  it("fits visible subject bounds instead of transparent canvas bounds", () => {
    const placements = arrangeComparisonLayers(layers, "side-by-side", null);
    const camera = getFittedComparisonCamera(layers, placements, {
      width: 900,
      height: 500,
    });
    expect(camera.zoom).toBeGreaterThan(1.55);
  });
});

it("keeps the subject centre and a compact gap with asymmetric padding and rotation", () => {
  const a = layers[0]!,
    b = rotatedBounds(layers[1]!, 90);
  expect(b.subjectWidth).toBeCloseTo(150);
  expect(b.subjectHeight).toBeCloseTo(240);
  expect(b.subjectY + b.subjectHeight / 2).toBeCloseTo(95);
  const p = arrangeComparisonLayers([a, b], "by-specimen", null);
  expect(
    p[b.key]!.x + b.subjectX - (p[a.key]!.x + a.subjectX + a.subjectWidth),
  ).toBeCloseTo(20);
});
