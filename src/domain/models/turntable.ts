/**
 * Turntable card previews: one shared, reproducible render specification and
 * the pure geometry used by both the local capture hook and the card scrubber.
 *
 * Every model is photographed from the same camera direction while the skull
 * turns about the vertical axis through its centre. The camera distance is
 * fitted once over all frames, so the skull never changes size while turning,
 * and frame 0 is also the catalog poster.
 */
export const turntableSpec = {
  frames: 36,
  columns: 6,
  rows: 6,
  frameWidth: 600,
  frameHeight: 348,
  posterWidth: 1000,
  posterHeight: 580,
  /** Supersampled capture size; both outputs are downscaled from it. */
  renderWidth: 2000,
  renderHeight: 1160,
  /** Matches the interactive viewer's default perspective lens. */
  fov: 35,
  /** Camera above the horizontal plane, in degrees. */
  elevationDeg: 12,
  /** Camera turned from the true lateral view toward the rostrum, in degrees. */
  obliqueDeg: 20,
  /** Largest silhouette across all frames fills this share of the frame. */
  fill: 0.9,
  background: "#0b0d0c",
} as const;

export type TurntableSpec = typeof turntableSpec;
type Vec3 = [number, number, number];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Unit vector from the subject toward the camera (lateral view is +Z, rostrum +X). */
export function turntableCameraDirection(
  spec: Pick<TurntableSpec, "elevationDeg" | "obliqueDeg"> = turntableSpec,
): Vec3 {
  const elevation = (spec.elevationDeg * Math.PI) / 180;
  const oblique = (spec.obliqueDeg * Math.PI) / 180;
  return [
    Math.sin(oblique) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(oblique) * Math.cos(elevation),
  ];
}

/** Yaw, in radians, applied to the skull for a frame. Positive yaw moves the near surface to the right. */
export function turntableYaw(
  index: number,
  frames: number = turntableSpec.frames,
) {
  return (index / frames) * Math.PI * 2;
}

export interface TurntableFit {
  /** World-space point the camera looks at. */
  target: Vec3;
  /** Camera distance from the target along the camera direction. */
  distance: number;
  /** Largest distance of any sampled point from the target; bounds clipping planes. */
  radius: number;
}

/**
 * Fit a fixed perspective camera so every sampled surface point stays inside
 * the frame for every turntable angle. Points are world-space xyz triples;
 * the rotation axis is vertical through `center`.
 */
export function fitTurntableCamera(
  points: ArrayLike<number>,
  center: Vec3,
  options: {
    direction?: Vec3;
    fov?: number;
    aspect?: number;
    fill?: number;
    frames?: number;
  } = {},
): TurntableFit {
  const direction = normalize(options.direction ?? turntableCameraDirection());
  const frames = options.frames ?? turntableSpec.frames;
  const fill = options.fill ?? turntableSpec.fill;
  const aspect =
    options.aspect ?? turntableSpec.renderWidth / turntableSpec.renderHeight;
  const tanV = Math.tan(
    (((options.fov ?? turntableSpec.fov) / 2) * Math.PI) / 180,
  );
  const tanH = tanV * aspect;
  const right = normalize(cross([0, 1, 0], direction));
  const up = cross(direction, right);
  const count = Math.floor(points.length / 3);
  if (count === 0) throw new Error("Turntable fit needs surface points");
  // Camera-space coordinates of every point at every angle.
  const a = new Float64Array(count * frames);
  const b = new Float64Array(count * frames);
  const w = new Float64Array(count * frames);
  let radius = 0;
  for (let f = 0; f < frames; f++) {
    const yaw = turntableYaw(f, frames);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    for (let i = 0; i < count; i++) {
      const x = points[i * 3]! - center[0];
      const y = points[i * 3 + 1]! - center[1];
      const z = points[i * 3 + 2]! - center[2];
      const q: Vec3 = [x * cos + z * sin, y, -x * sin + z * cos];
      const k = f * count + i;
      a[k] = dot(q, right);
      b[k] = dot(q, up);
      w[k] = dot(q, direction);
      if (f === 0) radius = Math.max(radius, Math.hypot(x, y, z));
    }
  }
  let offsetX = 0;
  let offsetY = 0;
  let distance = 0;
  for (let iteration = 0; iteration < 6; iteration++) {
    distance = 0;
    for (let k = 0; k < a.length; k++) {
      distance = Math.max(
        distance,
        w[k]! + Math.abs(a[k]! - offsetX) / (tanH * fill),
        w[k]! + Math.abs(b[k]! - offsetY) / (tanV * fill),
      );
    }
    // Centre the union of all silhouettes on screen, then refit.
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (let k = 0; k < a.length; k++) {
      const depth = distance - w[k]!;
      const sx = (a[k]! - offsetX) / depth;
      const sy = (b[k]! - offsetY) / depth;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }
    const shiftX = ((minX + maxX) / 2) * distance;
    const shiftY = ((minY + maxY) / 2) * distance;
    offsetX += shiftX;
    offsetY += shiftY;
    if (Math.hypot(shiftX, shiftY) < distance * 1e-5) break;
  }
  const target: Vec3 = [
    center[0] + right[0] * offsetX + up[0] * offsetY,
    center[1] + right[1] * offsetX + up[1] * offsetY,
    center[2] + right[2] * offsetX + up[2] * offsetY,
  ];
  return { target, distance, radius: radius + Math.hypot(offsetX, offsetY) };
}

/**
 * Relative scrubbing: the frame shown is the pose at entry plus one full turn
 * per element width, wrapping in both directions. Half a frame of travel is
 * needed before the first change, so a resting pointer never flickers.
 */
export function turntableFrameAt(
  startFrame: number,
  deltaX: number,
  width: number,
  frames: number = turntableSpec.frames,
) {
  if (!(width > 0)) return ((startFrame % frames) + frames) % frames;
  const step = Math.round((deltaX / width) * frames);
  return (((startFrame + step) % frames) + frames) % frames;
}

/** Largest rectangle of the given aspect centred inside a box (object-fit: contain). */
export function containRect(
  boxWidth: number,
  boxHeight: number,
  aspect: number,
) {
  const width = Math.min(boxWidth, boxHeight * aspect);
  const height = width / aspect;
  return {
    x: (boxWidth - width) / 2,
    y: (boxHeight - height) / 2,
    width,
    height,
  };
}

export function turntableSpritePath(modelId: string) {
  return `/media/models/${modelId}-turntable.webp`;
}
