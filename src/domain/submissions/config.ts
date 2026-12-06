import { z } from "zod";

import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";

/**
 * Reviewed, tunable thresholds (`content/submissions/rules-config.json`,
 * submission plan section 5.1). The owner can loosen or tighten a threshold
 * without touching code; the ruleset identifier changes with every edit.
 */

const measurementFieldSchema = z.enum(
  Object.keys(measurementFields) as [MeasurementField, ...MeasurementField[]],
);

/**
 * Part–whole pairs that hold by definition, so they may block. Any other
 * pair can only warn: for example, cranium width can legitimately exceed
 * zygomatic width in some mammals (plan section 5.3). A prepared skull is
 * part of the animal, so it cannot weigh more than the animal did.
 */
export const definitionalRelations: readonly (readonly [
  MeasurementField,
  MeasurementField,
])[] = [["skull_mass_g", "body_mass_g"]];

const positive = z.number().positive();

const absoluteMaximumSchema = z.strictObject({
  length_mm: positive,
  skull_mass_g: positive,
  body_mass_g: positive,
});

export const rulesConfigSchema = z.strictObject({
  schema_version: z.literal(1),
  text_limits: z.strictObject({
    short: z.number().int().positive(),
    medium: z.number().int().positive(),
    long: z.number().int().positive(),
  }),
  dates: z.strictObject({
    earliest_plausible_year: z.number().int().min(1000),
  }),
  location: z.strictObject({
    /**
     * LOC-OUTSIDE: how far outside its country's simplified border a pin may
     * fall before the rule warns, covering coasts, islands and border
     * crossings; a larger chosen precision widens it to that radius.
     */
    country_buffer_km: positive,
  }),
  photos: z.strictObject({
    media_types: z.array(z.string()).min(1),
    min_long_edge_px: z.number().int().positive(),
    max_megapixels: positive,
    min_subject_long_edge_px: z.number().int().positive(),
    self_duplicate_distance: z.number().int().nonnegative(),
    published_duplicate_distance: z.number().int().nonnegative(),
    published_similar_distance: z.number().int().nonnegative(),
    /** Photo-quality thresholds (IMG-SHARP, IMG-EXPOSURE, IMG-FRAMING, IMG-CAST). */
    quality: z.strictObject({
      max_blur: z.number().gt(0).lt(1),
      max_clipped_share: z.number().gt(0).lt(1),
      min_highlight_level: z.number().int().min(0).max(255),
      max_edge_contact: z.number().min(0).lt(1),
      /** The bone tone that colour casts are measured from, in CIELAB a* and b*. */
      cast_reference: z.strictObject({ a: z.number(), b: z.number() }),
      max_cast_distance: z.number().positive(),
    }),
    /**
     * Automatic cut-out checks (`cutout.ts`, IMG-CUTOUT). Planes are
     * assessed with the photo's long edge at `assessment_long_edge` pixels;
     * pixel distances are at that size.
     */
    cutout: z.strictObject({
      assessment_long_edge: z.number().int().positive(),
      /** Probability at which a pixel belongs to the mask. */
      threshold: z.number().gt(0).lt(1),
      /** Least share of the frame a skull covers. */
      min_foreground: z.number().min(0).lt(1),
      max_edge_contact: z.number().min(0).lt(1),
      /** Least intersection over union of the two models' masks. */
      min_agreement: z.number().gt(0).lte(1),
      /** Least mirror correlation for a reflection under a lateral or oblique view. */
      min_mirror: z.number().gt(0).lt(1),
      /** Inner and outer distance of the ring outside the mask, in pixels. */
      ring_px: z.tuple([z.number().nonnegative(), z.number().positive()]),
      /** Brightest ring (0–255) on which a rough edge stays nearly invisible. */
      max_dark_ring_luminance: z.number().min(0).max(255),
      /** How far the safe mask widens the union of both masks, in pixels. */
      safe_margin_px: z.number().nonnegative(),
    }),
    /**
     * The checking model (`checker.ts`, owner decisions Q6 and Q8): u2netp
     * finds the skull in the form and in processing. Pixel distances are
     * at the cut-out's `assessment_long_edge`.
     */
    checker: z.strictObject({
      /** Model file in `content/submissions/checker/`, and its SHA-256. */
      file: z.string().regex(/^[a-z0-9-]+\.onnx$/),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      /** Short version recorded in method strings: the hash's first 7 digits. */
      version: z.string().regex(/^[0-9a-f]{7}$/),
      /** The model's square input, in pixels. */
      input_px: z.number().int().positive(),
      /** Long edge of the photo the checker reads, in pixels. */
      working_long_edge: z.number().int().positive(),
      /** Probability that marks the subject when choosing the second pass's crop. */
      crop_threshold: z.number().gt(0).lt(1),
      /** Margin added around the subject's box, as a share of its size. */
      crop_margin: z.number().min(0),
      /** A crop at least this share of the frame is skipped. */
      crop_max_share: z.number().gt(0).lte(1),
      /** Probability of the skull's core outline (photo statistics, islands). */
      core_threshold: z.number().gt(0).lt(1),
      /** Probability of the broad outline (what a trimmed cut-out can keep). */
      broad_threshold: z.number().gt(0).lt(1),
      /** Widening of the broad outline for the form's cut-out check. */
      broad_margin_px: z.number().nonnegative(),
      /** How far beyond the broad outline a trimmed cut-out may reach. */
      trim_margin_px: z.number().nonnegative(),
      /** A detached piece is kept if at least this share lies in the core. */
      island_min_core_share: z.number().min(0).lte(1),
      /** A trim that would remove more of the cut-out is not applied. */
      max_trim_share: z.number().gt(0).lt(1),
    }),
  }),
  measurements: z.strictObject({
    max_decimals: z.number().int().nonnegative(),
    absolute_maximum: z.strictObject({
      mammal: absoluteMaximumSchema,
      bird: absoluteMaximumSchema,
    }),
    relations: z
      .array(
        z
          .strictObject({
            part: measurementFieldSchema,
            whole: measurementFieldSchema,
            severity: z.enum(["block", "warn"]),
          })
          .refine(
            (relation) =>
              relation.severity === "warn" ||
              definitionalRelations.some(
                ([part, whole]) =>
                  part === relation.part && whole === relation.whole,
              ),
            "Only a definitional part–whole relation may block",
          ),
      )
      .refine(
        (relations) =>
          new Set(
            relations.map((relation) => `${relation.part}<${relation.whole}`),
          ).size === relations.length,
        "Each relation may appear once",
      ),
    /**
     * MEAS-PHOTO: a ratio of two measurements against the same ratio of the
     * skull's outline in one photo, as (measurement ÷ against) ÷ (short side
     * ÷ long side). Outside [min, max] warns.
     */
    photo_consistency: z.array(
      z.strictObject({
        view: z.enum(["lateral", "dorsal"]),
        measurement: measurementFieldSchema,
        against: measurementFieldSchema,
        min: z.number().positive(),
        max: z.number().positive(),
      }),
    ),
    plausibility: z.strictObject({
      min_specimens: z.number().int().positive(),
      tolerance: z.strictObject({
        taxon: z.number().nonnegative(),
        genus: z.number().nonnegative(),
        family: z.number().nonnegative(),
        order: z.number().nonnegative(),
        class: z.number().nonnegative(),
      }),
      unit_factors: z.strictObject({
        mm: z.number().gt(1),
        g: z.number().gt(1),
      }),
    }),
  }),
});

export type RulesConfig = z.infer<typeof rulesConfigSchema>;

export function parseRulesConfig(json: unknown): RulesConfig {
  return rulesConfigSchema.parse(json);
}
