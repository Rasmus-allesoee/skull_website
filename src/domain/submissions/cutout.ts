import type { CanonicalView } from "@/domain/content/types";

import type { RulesConfig } from "./config";

/**
 * Checks on an automatic cut-out (submission plan sections 6.1 and 6.2,
 * Gate 4). Pure arithmetic on probability planes, so ingest and the future
 * private processing workflow decide the same way.
 *
 * Two models cut out each photo with a background: the primary model, whose
 * mask is published, and a second opinion. With no hand-drawn cut-out to
 * compare against, three signals predict a failed cut-out (measured on the
 * owner's photographs, plan section 17):
 *
 * - **edge**: the foreground touches the frame. A skull should not, so a
 *   stand, paper or a cropped skull is in the mask.
 * - **reflection**: under a lateral or oblique view, the band below a
 *   horizontal line mirrors the band above it, dimmer: the skull's
 *   reflection in a glass plate or glossy surface.
 * - **disagreement**: the two models' masks overlap less than a threshold,
 *   so at least one of them is wrong about part of the outline.
 *
 * The owner's policy (2026-12-05):
 *
 * - No signal: the primary cut-out is used (`clean`).
 * - Only disagreement, on a dark background: the safe mask is used
 *   (`rough-edge`). It is the union of both models widened by a few pixels,
 *   which keeps every bone and some background; on black velvet that rim is
 *   nearly invisible on the site's charcoal stage.
 * - Extra objects (edge, reflection), or disagreement on a light background
 *   where a rim would show: ask for a new photo with a specific tip
 *   (`retake`). The reviewer can still accept a cut-out.
 *
 * A flagged cut-out is never published without the owner seeing it.
 */

/** A probability (0–1) per pixel, row by row. */
export interface Plane {
  width: number;
  height: number;
  data: Float32Array;
}

export type CutoutReason =
  | "empty"
  | "edge"
  | "reflection"
  | "disagreement"
  | "light-background"
  | "subject";

export type CutoutOutcome = "clean" | "rough-edge" | "retake";

export interface CutoutSignals {
  /** Share of the frame's border pixels inside the primary mask. */
  edge_contact: number;
  /** Intersection over union of the two models' masks. */
  agreement: number;
  /** Mirror correlation under lateral and oblique views; null for other views. */
  mirror: number | null;
  /** Mean luminance (0–255) of the photo just outside the primary mask. */
  ring_luminance: number;
  /** Share of the frame inside the primary mask. */
  foreground: number;
}

export interface CutoutAssessment {
  outcome: CutoutOutcome;
  /** Why it is not clean, most important first; empty when clean. */
  reasons: CutoutReason[];
  signals: CutoutSignals;
  /** Row of the mirror line, at the assessment size, for the reviewer's reflection cut. */
  reflection_row: number | null;
}

export type CutoutConfig = RulesConfig["photos"]["cutout"];

const mirroredViews = new Set<CanonicalView>(["lateral", "oblique"]);

export function toMask(plane: Plane, threshold: number): Uint8Array {
  const mask = new Uint8Array(plane.data.length);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = plane.data[i]! >= threshold ? 1 : 0;
  }
  return mask;
}

/**
 * Chamfer (3-4) distance, in pixels, from each pixel to the nearest pixel
 * where `mask` equals `target`; two passes, exact to within about 8%.
 */
export function distanceTo(
  mask: Uint8Array,
  width: number,
  height: number,
  target: 0 | 1,
): Float32Array {
  const far = 1e9;
  const d = new Float32Array(width * height);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] === target ? 0 : far;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let v = d[i]!;
      if (x > 0) v = Math.min(v, d[i - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[i - width]! + 3);
        if (x > 0) v = Math.min(v, d[i - width - 1]! + 4);
        if (x < width - 1) v = Math.min(v, d[i - width + 1]! + 4);
      }
      d[i] = v;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let v = d[i]!;
      if (x < width - 1) v = Math.min(v, d[i + 1]! + 3);
      if (y < height - 1) {
        v = Math.min(v, d[i + width]! + 3);
        if (x < width - 1) v = Math.min(v, d[i + width + 1]! + 4);
        if (x > 0) v = Math.min(v, d[i + width - 1]! + 4);
      }
      d[i] = v;
    }
  }
  for (let i = 0; i < d.length; i++) d[i] = d[i]! / 3;
  return d;
}

export function edgeContact(
  mask: Uint8Array,
  width: number,
  height: number,
): number {
  let covered = 0;
  for (let x = 0; x < width; x++) {
    covered += mask[x]! + mask[(height - 1) * width + x]!;
  }
  for (let y = 1; y < height - 1; y++) {
    covered += mask[y * width]! + mask[y * width + width - 1]!;
  }
  return covered / (2 * width + 2 * Math.max(0, height - 2));
}

export function agreement(a: Uint8Array, b: Uint8Array): number {
  let both = 0;
  let either = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) both++;
    if (a[i] || b[i]) either++;
  }
  return either === 0 ? 1 : both / either;
}

/** Mean luminance in a ring between `inner` and `outer` pixels outside the mask. */
export function ringLuminance(
  mask: Uint8Array,
  luminance: Float32Array,
  width: number,
  height: number,
  [inner, outer]: readonly [number, number],
): number {
  const distance = distanceTo(mask, width, height, 1);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] || distance[i]! <= inner || distance[i]! > outer) continue;
    sum += luminance[i]!;
    count++;
  }
  return count === 0 ? 0 : sum / count;
}

/**
 * The strongest mirror line in the lower part of the mask's bounding box:
 * for each candidate row, the correlation of the luminance above it with the
 * flipped band below it, inside the mask. Bands are at least 12 rows, and at
 * least `minimumBandShare` of the box's height.
 *
 * Two uses, measured on the owner's glass-plate photos (plan section 17):
 *
 * - **Detecting** a reflection: any band. The strongest match is then often a
 *   short band near the bottom of the mask, because a reflection fades
 *   smoothly downwards while bone ends in a crisp edge. Every reflection
 *   scored 0.76 or more and every clean photo 0.73 or less.
 * - **Locating** the line where the skull meets the glass, for the
 *   reviewer's reflection cut: bands of at least a tenth of the height, so a
 *   short band near the bottom cannot win.
 */
export function findReflection(
  mask: Uint8Array,
  luminance: Float32Array,
  width: number,
  height: number,
  minimumBandShare = 0,
): { r: number; row: number } | null {
  let x0 = width;
  let x1 = -1;
  let y0 = height;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return null;
  const boxHeight = y1 - y0 + 1;
  let best: { r: number; row: number } | null = null;
  for (let row = Math.round(y0 + 0.45 * boxHeight); row < y1 - 8; row++) {
    const band = Math.min(Math.round(0.2 * boxHeight), row - y0, y1 - row);
    if (band < Math.max(12, Math.round(minimumBandShare * boxHeight))) {
      continue;
    }
    let n = 0;
    let sa = 0;
    let sb = 0;
    let saa = 0;
    let sbb = 0;
    let sab = 0;
    for (let d = 1; d <= band; d++) {
      const up = (row - d) * width;
      const down = (row + d) * width;
      for (let x = x0; x <= x1; x += 2) {
        if (!mask[up + x] || !mask[down + x]) continue;
        const p = luminance[up + x]!;
        const q = luminance[down + x]!;
        n++;
        sa += p;
        sb += q;
        saa += p * p;
        sbb += q * q;
        sab += p * q;
      }
    }
    if (n < 200) continue;
    const covariance = sab / n - (sa / n) * (sb / n);
    const variance = (saa / n - (sa / n) ** 2) * (sbb / n - (sb / n) ** 2);
    const r = covariance / Math.sqrt(Math.max(1e-9, variance));
    if (!best || r > best.r) {
      best = { r, row };
    }
  }
  return best;
}

export function assessCutout(input: {
  view: CanonicalView;
  primary: Plane;
  second: Plane;
  /** Luminance (0–255) of the photo at the planes' size. */
  luminance: Float32Array;
  config: CutoutConfig;
  /**
   * The checking model found a different subject: trimming to it would have
   * removed too much of the cut-out (`checker.ts`), so a person decides.
   */
  subjectConflict?: boolean;
}): CutoutAssessment {
  const { view, primary, second, luminance, config } = input;
  const { width, height } = primary;
  if (
    second.width !== width ||
    second.height !== height ||
    luminance.length !== width * height
  ) {
    throw new Error("Cut-out planes and luminance must share one size");
  }
  const mask = toMask(primary, config.threshold);
  const other = toMask(second, config.threshold);
  let inside = 0;
  for (const value of mask) inside += value;
  const mirrored = mirroredViews.has(view);
  const reflection = mirrored
    ? findReflection(mask, luminance, width, height)
    : null;
  const signals: CutoutSignals = {
    edge_contact: edgeContact(mask, width, height),
    agreement: agreement(mask, other),
    mirror: mirrored ? (reflection?.r ?? 0) : null,
    ring_luminance: ringLuminance(mask, luminance, width, height, [
      config.ring_px[0],
      config.ring_px[1],
    ]),
    foreground: inside / mask.length,
  };
  // A reflection is usually dimmer than the skull, but requiring it missed
  // two of the owner's glass-plate photos, so only the correlation counts.
  const reflected = reflection !== null && reflection.r >= config.min_mirror;

  const reasons: CutoutReason[] = [];
  if (signals.foreground < config.min_foreground) reasons.push("empty");
  if (signals.edge_contact > config.max_edge_contact) reasons.push("edge");
  if (reflected) reasons.push("reflection");
  if (input.subjectConflict) reasons.push("subject");
  if (signals.agreement < config.min_agreement) reasons.push("disagreement");
  const light = signals.ring_luminance > config.max_dark_ring_luminance;
  if (reasons.includes("disagreement") && light) {
    reasons.push("light-background");
  }

  const outcome: CutoutOutcome =
    reasons.length === 0
      ? "clean"
      : reasons.length === 1 && reasons[0] === "disagreement"
        ? "rough-edge"
        : "retake";
  return {
    outcome,
    reasons,
    signals: roundSignals(signals),
    reflection_row: reflected
      ? (findReflection(mask, luminance, width, height, 0.1)?.row ?? null)
      : null,
  };
}

/**
 * The safe mask: the union of both models' masks widened by `margin`
 * pixels, so a cut-out keeps every bone either model found (owner option 2).
 */
export function safeMask(
  primary: Plane,
  second: Plane,
  threshold: number,
  margin: number,
): Plane {
  const { width, height } = primary;
  const union = new Uint8Array(width * height);
  for (let i = 0; i < union.length; i++) {
    union[i] =
      primary.data[i]! >= threshold || second.data[i]! >= threshold ? 1 : 0;
  }
  const distance = distanceTo(union, width, height, 1);
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) {
    // A one-pixel ramp keeps the widened edge from stair-stepping.
    data[i] = Math.max(
      primary.data[i]!,
      Math.min(1, Math.max(0, margin + 1 - distance[i]!)),
    );
  }
  return { width, height, data };
}

/** The reviewer's reflection cut: everything below the mirror line removed. */
export function cutBelow(plane: Plane, row: number): Plane {
  const data = Float32Array.from(plane.data);
  data.fill(0, Math.max(0, row + 1) * plane.width);
  return { ...plane, data };
}

function roundSignals(signals: CutoutSignals): CutoutSignals {
  const round = (value: number) => Math.round(value * 10_000) / 10_000;
  return {
    edge_contact: round(signals.edge_contact),
    agreement: round(signals.agreement),
    mirror: signals.mirror === null ? null : round(signals.mirror),
    ring_luminance: Math.round(signals.ring_luminance * 10) / 10,
    foreground: round(signals.foreground),
  };
}

/** The tip a contributor sees when a new photo is needed, per reason. */
export const retakeTips: Record<
  Exclude<CutoutReason, "disagreement">,
  string
> = {
  empty:
    "No skull could be found in the photo. Photograph the skull alone, filling most of the frame.",
  edge: "Something reaches the edge of the photo: a stand, paper, or the skull itself. Photograph the skull alone on a plain background, with a margin all around it.",
  reflection:
    "The skull is reflected in the surface under it. Use a matte surface, such as black velvet or paper, instead of glass or a glossy table.",
  "light-background":
    "The background could not be separated cleanly from the bone. A plain, dark, matte background, such as black velvet, gives the cleanest cut-out.",
  subject:
    "The skull could not be told apart from what surrounds it. Photograph the skull alone on a plain background, filling most of the frame.",
};
