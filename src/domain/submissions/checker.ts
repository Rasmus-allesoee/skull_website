import type { CanonicalView } from "@/domain/content/types";

import type { RulesConfig } from "./config";
import { assessCutout, distanceTo, toMask } from "./cutout";
import type {
  CutoutConfig,
  CutoutReason,
  CutoutSignals,
  Plane,
} from "./cutout";

/**
 * The checking model (submission plan sections 4.3 and 6.1, owner decisions
 * Q6 and Q8). u2netp, a 4.6 MB salient-object model, finds the skull in a
 * photo with a background. It runs in the form's photo worker and in
 * processing, through the same runtime (`onnxruntime-web`), and this module
 * decides the same way in both. Model execution and image resizing come in
 * as callbacks, so the module stays pure.
 *
 * - **Outline.** Two passes at the model's square input: the whole photo,
 *   then the subject's crop with a margin (skipped when the crop is nearly
 *   the whole frame). Its core (`core_threshold`) replaces the border-colour
 *   estimate for the photo statistics.
 * - **Preview of the cut-out.** The broad outline (`broad_threshold`,
 *   widened `broad_margin_px`) is the most a trimmed cut-out can keep. The
 *   form runs the cut-out's edge and reflection checks on it, so a stand or
 *   reflection that processing could not remove is reported before Submit.
 * - **Trim.** Processing cuts the cut-out models' planes to within
 *   `trim_margin_px` of the broad outline, then drops detached pieces that
 *   lie mostly outside the core. BiRefNet keeps stands and reflections and
 *   u2netp does not, so the trim removes them while BiRefNet's edge stays.
 *   A trim that would remove more than `max_trim_share` of the cut-out means
 *   u2netp found something else: nothing is trimmed and the owner decides.
 */

export type CheckerConfig = RulesConfig["photos"]["checker"];

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

const imagenetMean = [0.485, 0.456, 0.406] as const;
const imagenetStd = [0.229, 0.224, 0.225] as const;

/**
 * The model's input tensor (1 × 3 × size × size, planar) from pixels already
 * resized to size × size. As upstream (rembg) prepares u2netp: scaled by the
 * brightest channel value, then ImageNet-normalized.
 */
export function checkerInput(
  pixels: ArrayLike<number>,
  channels: 3 | 4,
  size: number,
): Float32Array {
  const plane = size * size;
  let top = 1;
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) top = Math.max(top, pixels[i * channels + c]!);
  }
  const tensor = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) {
      tensor[c * plane + i] =
        (pixels[i * channels + c]! / top - imagenetMean[c]!) / imagenetStd[c]!;
    }
  }
  return tensor;
}

/** Bilinear resize of a probability plane, pixel centres aligned. */
export function resizePlane(
  data: Float32Array,
  width: number,
  height: number,
  targetWidth: number,
  targetHeight: number,
): Float32Array {
  const out = new Float32Array(targetWidth * targetHeight);
  const sx = width / targetWidth;
  const sy = height / targetHeight;
  for (let y = 0; y < targetHeight; y++) {
    const fy = Math.min(height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(height - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < targetWidth; x++) {
      const fx = Math.min(width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(width - 1, x0 + 1);
      const wx = fx - x0;
      const top =
        data[y0 * width + x0]! * (1 - wx) + data[y0 * width + x1]! * wx;
      const bottom =
        data[y1 * width + x0]! * (1 - wx) + data[y1 * width + x1]! * wx;
      out[y * targetWidth + x] = top * (1 - wy) + bottom * wy;
    }
  }
  return out;
}

/** Probabilities from the model's output, which may be logits. */
function toProbability(values: ArrayLike<number>, length: number) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < length; i++) {
    min = Math.min(min, values[i]!);
    max = Math.max(max, values[i]!);
  }
  const logits = min < -0.01 || max > 1.01;
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const v = values[i]!;
    out[i] = logits ? 1 / (1 + Math.exp(-v)) : Math.min(1, Math.max(0, v));
  }
  return out;
}

/**
 * The second pass's crop: the box where the first pass reaches
 * `crop_threshold`, widened by `crop_margin` of its size on each side.
 * Null when nothing was found or the crop is nearly the whole frame.
 */
export function subjectCrop(
  first: Plane,
  config: CheckerConfig,
): Region | null {
  const { width, height, data } = first;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x]! < config.crop_threshold) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return null;
  const minimum = Math.max(1, Math.round(Math.max(width, height) / 128));
  const dx = Math.max(minimum, Math.round((x1 - x0 + 1) * config.crop_margin));
  const dy = Math.max(minimum, Math.round((y1 - y0 + 1) * config.crop_margin));
  const left = Math.max(0, x0 - dx);
  const top = Math.max(0, y0 - dy);
  const right = Math.min(width, x1 + 1 + dx);
  const bottom = Math.min(height, y1 + 1 + dy);
  const region = { x: left, y: top, width: right - left, height: bottom - top };
  return region.width * region.height >= config.crop_max_share * width * height
    ? null
    : region;
}

/**
 * The skull's probability at the working size (`width` × `height`).
 * `sample` returns the model input for a region of the working image
 * (resized to `input_px` square, see {@link checkerInput}); `infer` runs the
 * model and returns its first output.
 */
export async function findSubject(input: {
  width: number;
  height: number;
  sample: (region: Region) => Promise<Float32Array>;
  infer: (tensor: Float32Array) => Promise<ArrayLike<number>>;
  config: CheckerConfig;
}): Promise<Plane> {
  const { width, height, sample, infer, config } = input;
  const size = config.input_px;
  const pass = async (region: Region) =>
    resizePlane(
      toProbability(await infer(await sample(region)), size * size),
      size,
      size,
      region.width,
      region.height,
    );
  const first: Plane = {
    width,
    height,
    data: await pass({ x: 0, y: 0, width, height }),
  };
  const crop = subjectCrop(first, config);
  if (!crop) return first;
  const fine = await pass(crop);
  const data = new Float32Array(width * height);
  for (let y = 0; y < crop.height; y++) {
    data.set(
      fine.subarray(y * crop.width, (y + 1) * crop.width),
      (crop.y + y) * width + crop.x,
    );
  }
  return { width, height, data };
}

/** The subject at another size (for the cut-out's assessment size). */
export function scalePlane(plane: Plane, width: number, height: number): Plane {
  if (plane.width === width && plane.height === height) return plane;
  return {
    width,
    height,
    data: resizePlane(plane.data, plane.width, plane.height, width, height),
  };
}

/** 1 within `margin` pixels of the subject at `threshold`, else 0. */
export function broadOutline(
  subject: Plane,
  threshold: number,
  margin: number,
): Plane {
  const { width, height } = subject;
  const distance = distanceTo(toMask(subject, threshold), width, height, 1);
  return {
    width,
    height,
    data: Float32Array.from(distance, (d) => (d <= margin ? 1 : 0)),
  };
}

/** 4-connected pieces of a mask: a label per pixel (0 = outside) and sizes. */
function pieces(mask: Uint8Array, width: number, height: number) {
  const labels = new Int32Array(width * height);
  const sizes = [0];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue;
    const label = sizes.length;
    let size = 0;
    labels[start] = label;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const x = i % width;
      const near = [
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1,
        i >= width ? i - width : -1,
        i < mask.length - width ? i + width : -1,
      ];
      for (const n of near) {
        if (n < 0 || !mask[n] || labels[n]) continue;
        labels[n] = label;
        stack.push(n);
      }
    }
    sizes.push(size);
  }
  return { labels, sizes };
}

/**
 * Which pixels of one model's plane survive the trim (1) or go (0): those
 * beyond the gate go, then detached pieces less than
 * `island_min_core_share` inside the core (the largest piece always stays).
 */
function keepMask(
  plane: Plane,
  gate: Float32Array,
  core: Uint8Array,
  checker: CheckerConfig,
  threshold: number,
): Float32Array {
  const { width, height } = plane;
  const keep = Float32Array.from(gate, (d) =>
    d <= checker.trim_margin_px ? 1 : 0,
  );
  const gated = plane.data.map((p, i) => p * keep[i]!);
  const { labels, sizes } = pieces(
    toMask({ width, height, data: gated }, threshold),
    width,
    height,
  );
  const inCore = new Float64Array(sizes.length);
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] && core[i]) inCore[labels[i]!]!++;
  }
  let largest = 0;
  for (let k = 1; k < sizes.length; k++) {
    if (sizes[k]! > (sizes[largest] ?? 0)) largest = k;
  }
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i]!;
    if (!label || label === largest) continue;
    if (inCore[label]! < checker.island_min_core_share * sizes[label]!)
      keep[i] = 0;
  }
  return keep;
}

const applyKeep = (plane: Plane, keep: Float32Array): Plane => ({
  width: plane.width,
  height: plane.height,
  data: plane.data.map((p, i) => p * keep[i]!),
});

export interface TrimResult {
  primary: Plane;
  second: Plane;
  /**
   * 1 where the primary cut-out survives the trim, 0 where it goes; all 1
   * unless trimmed. Scale it to apply the same trim at another size.
   */
  keep: Plane;
  /** Share of the primary cut-out the trim removed (or would have removed). */
  removed: number;
  /** "trimmed": something was removed; "unchanged": nothing to remove; "refused": too much would go. */
  status: "trimmed" | "unchanged" | "refused";
}

/** Trims both cut-out models' planes to the checker's subject (Q8). */
export function trimToSubject(input: {
  primary: Plane;
  second: Plane;
  subject: Plane;
  checker: CheckerConfig;
  cutout: CutoutConfig;
}): TrimResult {
  const { primary, second, subject, checker, cutout } = input;
  const { width, height } = primary;
  const gate = distanceTo(
    toMask(subject, checker.broad_threshold),
    width,
    height,
    1,
  );
  const core = toMask(subject, checker.core_threshold);
  const keep = keepMask(primary, gate, core, checker, cutout.threshold);
  const trimmed = applyKeep(primary, keep);
  let before = 0;
  let after = 0;
  for (let i = 0; i < keep.length; i++) {
    if (primary.data[i]! >= cutout.threshold) before++;
    if (trimmed.data[i]! >= cutout.threshold) after++;
  }
  const removed = before === 0 ? 0 : (before - after) / before;
  const untouched = {
    width,
    height,
    data: new Float32Array(width * height).fill(1),
  };
  if (removed > checker.max_trim_share) {
    return { primary, second, keep: untouched, removed, status: "refused" };
  }
  // Also when the primary needs no trim: otherwise a reflection only the second
  // model kept would look like a disagreement and return with the rough edge.
  const trimmedSecond = applyKeep(
    second,
    keepMask(second, gate, core, checker, cutout.threshold),
  );
  if (before === after) {
    return {
      primary,
      second: trimmedSecond,
      keep: untouched,
      removed: 0,
      status: "unchanged",
    };
  }
  return {
    primary: trimmed,
    second: trimmedSecond,
    keep: { width, height, data: keep },
    removed,
    status: "trimmed",
  };
}

export interface CutoutPreview {
  /** What the automatic cut-out would still keep besides the skull. */
  reasons: Extract<CutoutReason, "edge" | "reflection">[];
  signals: Pick<CutoutSignals, "edge_contact" | "mirror" | "ring_luminance">;
}

/**
 * The form's prediction of the trimmed cut-out: the cut-out's edge and
 * reflection checks on the broad outline. On the benchmark it agreed with
 * processing on all 28 photos (plan section 17, 2026-12-06).
 */
export function previewCutout(input: {
  view: CanonicalView;
  subject: Plane;
  /** Luminance (0–255) at the subject's size. */
  luminance: Float32Array;
  checker: CheckerConfig;
  cutout: CutoutConfig;
}): CutoutPreview {
  const { view, subject, luminance, checker, cutout } = input;
  const broad = broadOutline(
    subject,
    checker.broad_threshold,
    checker.broad_margin_px,
  );
  const assessment = assessCutout({
    view,
    primary: broad,
    second: broad,
    luminance,
    config: cutout,
  });
  return {
    reasons: assessment.reasons.filter(
      (reason): reason is "edge" | "reflection" =>
        reason === "edge" || reason === "reflection",
    ),
    signals: {
      edge_contact: assessment.signals.edge_contact,
      mirror: assessment.signals.mirror,
      ring_luminance: assessment.signals.ring_luminance,
    },
  };
}
