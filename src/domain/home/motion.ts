import { getHeroDepthPresentation, slots } from "./depth";

/** A full turn of the mesh. Frame zero also supplies the resting poster. */
export const fieldTurntable = {
  columns: 8,
  rows: 9,
  frameWidth: 320,
  frameHeight: 186,
  stepDegrees: 5,
  sweepDegrees: 120,
} as const;
export const fieldFrames = fieldTurntable.rows * fieldTurntable.columns;

// Two sheets on each side of the poster, so a visitor only downloads the 30°
// that are about to be shown. Neighbouring sheets repeat their shared view.
export const fieldSweep = {
  columns: 8,
  rows: 8,
  steps: 60,
  frameWidth: 256,
  frameHeight: 148,
} as const;
export const sweepSteps = 2 * fieldSweep.steps;
export const sweepStepDegrees = fieldTurntable.sweepDegrees / (2 * sweepSteps);

/** Sheets run near then far from the poster, negative yaw before positive. */
export const sweepSheets = [0, 1, 2, 3] as const;
export function sweepPath(modelId: string, sheet: number) {
  return `/media/models/${modelId}-sweep-${sheet}.avif`;
}

const msPerStep = (slot: number) => 160 + slot * 7;

// Travel at constant angular speed except for a short quadratic turnaround.
// A quarter cycle covers the poster to either end of the sweep.
export function sweepPosition(elapsedMs: number, slot: number) {
  const easingSteps = 6;
  const quarter = sweepSteps + easingSteps / 2;
  const phase = (elapsedMs / msPerStep(slot)) % (4 * quarter);
  const distanceToEnd = Math.abs((phase % (2 * quarter)) - quarter);
  const position =
    distanceToEnd < easingSteps
      ? sweepSteps - distanceToEnd ** 2 / (2 * easingSteps)
      : quarter - distanceToEnd;
  const initialSide = slot % 2;
  const side = phase < 2 * quarter ? initialSide : 1 - initialSide;
  return { position, side, returning: phase % (2 * quarter) > quarter };
}

/** The sheet and view for a pose, and the sheet to fetch before it is reached. */
export function sweepSheet(pose: ReturnType<typeof sweepPosition>) {
  const { position, side, returning } = pose;
  const far = position > fieldSweep.steps;
  const view = far ? position - fieldSweep.steps : position;
  const next = far ? 2 * side : returning ? 2 * (1 - side) : 2 * side + 1;
  // About three seconds for the next download. The skull waits if it is late.
  const left = returning ? view : fieldSweep.steps - view;
  const due = left <= 18;
  return { sheet: 2 * side + Number(far), view, upcoming: due ? next : null };
}

/** The same view as a sheet's first one, in the sheet it continues from. */
export function sweepJoint(sheet: number) {
  if (sheet % 2) return { sheet: sheet - 1, view: fieldSweep.steps };
  return sheet ? { sheet: 0, view: 0 } : null;
}

// Share of the period, sideways shift in percent of the skull's width, vertical
// shift as a share of its parallax travel, and roll in degrees.
const driftPoses = [
  [0, -1, 0, -1],
  [0.31, 1.3, -0.85, 0.5],
  [0.69, 1, 0.61, 1.4],
  [1, -1, 0, -1],
] as const;

/** The gentle weightless drift of one place in the field, as a CSS transform. */
export function driftTransform(elapsedMs: number, slot: number) {
  const period = 14_000 + slot * 1170;
  const phase = ((elapsedMs + slot * 3230) / period) % 1;
  const next = driftPoses.findIndex(([share]) => share > phase);
  const from = driftPoses[next - 1]!;
  const to = driftPoses[next]!;
  const along = (phase - from[0]) / (to[0] - from[0]);
  const eased = 0.5 - Math.cos(Math.PI * along) / 2;
  const { parallaxY } = getHeroDepthPresentation(slots[slot]!.depth);
  const at = (part: 1 | 2 | 3) =>
    (
      (from[part] + (to[part] - from[part]) * eased) *
      (part === 2 ? parallaxY : 1)
    ).toFixed(3);
  return `translate(${at(1)}%, ${at(2)}px) rotate(${at(3)}deg)`;
}

/** Frames to wait between redraws while the surface moves under a third of a
 * CSS pixel per frame. A skull fills about 90% of its frame's width. */
export function redrawEvery(width: number, slot: number, frameMs: number) {
  const radius = 0.45 * width;
  const degrees = (sweepStepDegrees * frameMs) / msPerStep(slot);
  const moved = (radius * degrees * Math.PI) / 180;
  return Math.min(4, Math.max(1, Math.floor(0.36 / moved)));
}
