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

// Each half starts at the poster so either direction can start with one download.
export const fieldSweep = {
  columns: 11,
  rows: 11,
  frameWidth: 256,
  frameHeight: 148,
} as const;
export const sweepSteps = fieldSweep.columns * fieldSweep.rows - 1;
export const sweepStepDegrees = fieldTurntable.sweepDegrees / (2 * sweepSteps);

export function sweepPath(modelId: string, side: number) {
  return `/media/models/${modelId}-sweep-${side}.webp`;
}

// Travel at constant angular speed except for a short quadratic turnaround.
// A quarter cycle covers the poster to either end of the sweep.
export function sweepPosition(elapsedMs: number, slot: number) {
  const msPerStep = 160 + slot * 7;
  const easingSteps = 6;
  const quarter = sweepSteps + easingSteps / 2;
  const phase = (elapsedMs / msPerStep) % (4 * quarter);
  const distanceToEnd = Math.abs((phase % (2 * quarter)) - quarter);
  const position =
    distanceToEnd < easingSteps
      ? sweepSteps - distanceToEnd ** 2 / (2 * easingSteps)
      : quarter - distanceToEnd;
  const initialSide = slot % 2;
  const side = phase < 2 * quarter ? initialSide : 1 - initialSide;
  return { position, side, returning: phase % (2 * quarter) > quarter };
}
