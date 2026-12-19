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
