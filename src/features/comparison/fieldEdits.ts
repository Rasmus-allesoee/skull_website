import type { ComparisonLayerPlacement } from "./workbenchLayout";
import type { ComparisonSubjectState } from "./workbenchState";

export const controls = [
  ["opacity", "Opacity", 0, 100, 1, "%"],
  ["rotation", "Rotation", -180, 180, 1, "°"],
  ["exposure", "Exposure", -2, 2, 0.05, " EV"],
  ["temperature", "White balance", -100, 100, 1, ""],
  ["contrast", "Contrast", 0, 200, 1, "%"],
  ["saturation", "Saturation", 0, 200, 1, "%"],
] as const;
export type Edits = Record<(typeof controls)[number][0], number>;
export const original: Edits = {
  opacity: 100,
  rotation: 0,
  exposure: 0,
  temperature: 0,
  contrast: 100,
  saturation: 100,
};
export type Scene = {
  positions: Record<string, ComparisonLayerPlacement>;
  edits: Record<string, Edits>;
};
export function changed(edits: Edits) {
  return controls.some(([key]) => edits[key] !== original[key]);
}

// One sRGB transform for the live SVG filter and the PNG pixel pass.
export function colorMatrix(edit: Edits) {
  const contrast = edit.contrast / 100;
  const warmth = edit.temperature / 400;
  const saturation = edit.saturation / 100;
  const luminance = [0.2126, 0.7152, 0.0722];
  return [1 + warmth, 1, 1 - warmth]
    .flatMap((gain, i) => [
      ...luminance.map(
        (weight, j) =>
          ((1 - saturation) * weight + (i === j ? saturation : 0)) *
          gain *
          contrast *
          2 ** edit.exposure,
      ),
      0,
      (1 - contrast) / 2,
    ])
    .concat([0, 0, 0, 1, 0]);
}

export function encodeScene({ positions, edits }: Scene) {
  return Object.entries(positions)
    .map(([key, { x, y, z }]) => {
      const edit = edits[key] ?? original;
      return [
        key,
        Math.round(x * 100) / 100,
        Math.round(y * 100) / 100,
        z,
        ...(changed(edit) ? controls.map(([k]) => edit[k]) : []),
      ].join(",");
    })
    .join(";");
}

export function decodeScene(
  value: string | null,
  subjects: ComparisonSubjectState[],
  warnings: string[],
): Scene {
  const scene: Scene = { positions: {}, edits: {} };
  if (!value) return scene;
  const keys = subjects.flatMap(({ id, views }) =>
    views.map((view) => id + ":" + view),
  );
  const entries = value.split(";");
  for (const entry of entries) {
    const [key, ...values] = entry.split(",");
    const [x, y, z, ...adjustments] = values.map(Number);
    if (
      !key ||
      !keys.includes(key) ||
      scene.positions[key] ||
      values.some((v) => !v.trim()) ||
      x === undefined ||
      y === undefined ||
      z === undefined ||
      !(
        Math.abs(x) <= 100000 &&
        Math.abs(y) <= 100000 &&
        Number.isSafeInteger(z) &&
        Math.abs(z) <= 1000000
      ) ||
      (adjustments.length !== 0 &&
        (adjustments.length !== controls.length ||
          !controls.every(
            ([, , min, max], i) =>
              adjustments[i]! >= min && adjustments[i]! <= max,
          )))
    ) {
      warnings.push(
        "Invalid field layout discarded. Views have been fitted again.",
      );
      return { positions: {}, edits: {} };
    }
    scene.positions[key] = { x, y, z };
    if (adjustments.length) {
      const edit = { ...original };
      controls.forEach(([k], i) => {
        edit[k] = adjustments[i]!;
      });
      scene.edits[key] = edit;
    }
  }
  if (entries.length !== keys.length) {
    warnings.push("Incomplete field layout discarded.");
    return { positions: {}, edits: {} };
  }
  return scene;
}
