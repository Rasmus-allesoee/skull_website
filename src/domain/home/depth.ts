/** Centres in percent, near-plane width, maximum height and roll in degrees.
 * The first nine places have a portrait composition as well. */
type Pose = [x: number, y: number, width: number, height: number, roll: number];
export const slots: { depth: number; wide: Pose; narrow?: Pose }[] = [
  { depth: 0.94, wide: [35, 43, 32, 44, 12], narrow: [32, 38, 57, 23, 9] },
  { depth: 1, wide: [8, 79, 31, 42, -12], narrow: [22, 82, 61, 24, -15] },
  { depth: 0.97, wide: [90, 16, 34, 43, -5], narrow: [81, 12, 60, 21, -8] },
  { depth: 0.68, wide: [21, 14, 21, 18, 7], narrow: [21, 11, 45, 16, -9] },
  { depth: 0.87, wide: [87, 75, 27, 43, -16], narrow: [79, 79, 48, 21, -12] },
  { depth: 0.76, wide: [66, 46, 26, 34, 5], narrow: [68, 60, 54, 19, 7] },
  { depth: 0.72, wide: [52, 80, 23, 30, -15], narrow: [82, 35, 44, 17, -9] },
  { depth: 0.81, wide: [6, 24, 16, 43, -22], narrow: [17, 58, 29, 18, -20] },
  { depth: 0.37, wide: [50, 22, 17, 20, -8], narrow: [44, 22, 36, 14, 10] },
  { depth: 0.63, wide: [31, 76, 21, 24, 14] },
  { depth: 0.34, wide: [16, 44, 18, 22, 17] },
  { depth: 0.58, wide: [69, 86, 16, 16, -16] },
  { depth: 0.18, wide: [38, 10, 19, 20, -8] },
  { depth: 0.24, wide: [53, 56, 14, 15, -18] },
  { depth: 0.32, wide: [88, 45, 18, 17, -19] },
  { depth: 0.2, wide: [64, 11, 18, 19, 12] },
];
export const portraitCount = slots.filter((slot) => slot.narrow).length;

export function getHeroDepthPresentation(depth: number) {
  const d = Math.min(1, Math.max(0, depth));
  return {
    scale: 0.44 + 0.56 * d,
    opacity: 0.7 + 0.3 * d,
    brightness: 0.56 + 0.39 * d,
    contrast: 0.92 + 0.17 * d,
    blurPx: Math.max(0, (0.59 - d) * 5.5),
    parallaxX: 2 + 12 * d,
    parallaxY: 1 + 9 * d,
    zIndex: Math.round(d * 100),
  };
}

// Stride by the smaller window so even on a phone the cycle reaches every
// subject. No fixed arrangement count and no duplicate in a single scene.
export function arrangement<T>(subjects: T[], index: number) {
  const count = Math.ceil(subjects.length / portraitCount);
  return {
    count,
    visible: Array.from(
      { length: Math.min(subjects.length, slots.length) },
      (_, i) => subjects[(index * portraitCount + i) % subjects.length]!,
    ),
  };
}
