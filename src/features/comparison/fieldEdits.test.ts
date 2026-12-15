import { expect, it } from "vitest";
import { colorMatrix, original, encodeScene, decodeScene } from "./fieldEdits";
const subjects = [
  { id: "sample", views: ["lateral" as const, "dorsal" as const] },
];
const scene = {
  positions: {
    "sample:lateral": { x: -7.35, y: 400, z: 2 },
    "sample:dorsal": { x: 0, y: 500, z: -1 },
  },
  edits: {
    "sample:lateral": {
      ...original,
      rotation: 90,
      opacity: 0,
      temperature: -33,
      exposure: -0.75,
    },
  },
};
it("restores positions, stacking and edits by stable view", () => {
  expect(decodeScene(encodeScene(scene), subjects, [])).toEqual(scene);
});
it("rejects foreign, incomplete, duplicate, nonfinite and unbounded layouts", () => {
  const encoded = encodeScene(scene);
  for (const value of [
    encoded.replace("sample", "other"),
    encoded.split(";")[0]!,
    encoded.replace("dorsal", "lateral"),
    encoded.replace("500", "NaN"),
    encoded.replace("90", "500"),
  ]) {
    const warnings: string[] = [];
    expect(decodeScene(value, subjects, warnings)).toEqual({
      positions: {},
      edits: {},
    });
    expect(warnings.length).toBeGreaterThan(0);
  }
});
it("keeps the original channels at neutral and adjusts warmth in opposite directions", () => {
  expect(colorMatrix(original)).toEqual([
    1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0,
  ]);
  const warm = colorMatrix({ ...original, temperature: 100 });
  expect(warm[0]).toBeGreaterThan(1);
  expect(warm[12]).toBeLessThan(1);
});
