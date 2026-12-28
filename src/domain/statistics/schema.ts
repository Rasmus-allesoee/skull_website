import { z } from "zod";

import { measurementDefinitions } from "@/domain/content/types";
import type { MeasurementKey } from "@/domain/content/types";

const measurementKey = z.enum(
  Object.keys(measurementDefinitions) as [MeasurementKey, ...MeasurementKey[]],
);
const text = z.string().trim().min(1);
const positive = z.number().positive();
const count = z.number().int().positive();
const fit = z.enum(["same", "close"]);

const base = { fit, source_label: text };

/** Averages as printed. State exactly one measure of spread. */
const summary = z
  .strictObject({
    ...base,
    n: count.nullable(),
    mean: positive,
    sd: positive.optional(),
    se: positive.optional(),
    cv: positive.optional(),
    variance: positive.optional(),
    min: positive.optional(),
    max: positive.optional(),
  })
  .superRefine((value, context) => {
    const spreads = [value.sd, value.se, value.cv, value.variance].filter(
      (spread) => spread !== undefined,
    );
    if (spreads.length !== 1)
      context.addIssue({
        code: "custom",
        message: "State exactly one of sd, se, cv and variance, as printed.",
      });
    if (value.se !== undefined && value.n === null)
      context.addIssue({
        code: "custom",
        message: "A standard error needs its sample size.",
      });
    if ((value.min === undefined) !== (value.max === undefined))
      context.addIssue({
        code: "custom",
        message: "State both min and max, or neither.",
      });
    if (
      (value.min !== undefined && value.min > value.mean) ||
      (value.max !== undefined && value.max < value.mean)
    )
      context.addIssue({
        code: "custom",
        message: "The mean must lie between min and max.",
      });
  });

/**
 * Subgroups of one printed table that are combined into this group. The
 * combined limits are known only when every subgroup prints its own.
 */
const strata = z.strictObject({
  ...base,
  strata: z
    .array(
      z
        .strictObject({
          label: text,
          n: count,
          mean: positive,
          sd: positive,
          min: positive.optional(),
          max: positive.optional(),
        })
        .refine(
          ({ mean, min, max }) =>
            min === undefined || max === undefined
              ? min === max
              : min <= mean && mean <= max,
          "State both min and max around the mean, or neither.",
        ),
    )
    .min(2),
});

/**
 * Skulls counted in fixed steps. `at` is the step's midpoint. The printed
 * total and mean prove that the table was read correctly.
 */
const counts = z
  .strictObject({
    ...base,
    bin_width: positive,
    bins: z.array(z.strictObject({ at: positive, n: count })).min(1),
    printed: z.strictObject({ n: count, mean: positive }),
  })
  .superRefine(({ bins, bin_width, printed }, context) => {
    const n = bins.reduce((total, bin) => total + bin.n, 0);
    const mean = bins.reduce((total, bin) => total + bin.n * bin.at, 0) / n;
    if (n !== printed.n)
      context.addIssue({
        code: "custom",
        message: `The counts add up to ${n}, not the printed ${printed.n}.`,
      });
    if (Math.abs(mean - printed.mean) > bin_width / 10)
      context.addIssue({
        code: "custom",
        message: `The counts average ${mean.toFixed(2)}, not the printed ${printed.mean}.`,
      });
  });

const sample = z
  .strictObject({
    sample_id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    taxon_id: z.string().regex(/^TAX-\d{4}$/),
    sex: z.enum(["male", "female", "mixed"]),
    age_group: z.enum(["adult", "juvenile", "unspecified"]),
    age_label: text,
    region: text,
    area: z.enum([
      "south_scandinavia",
      "nordic",
      "central_europe",
      "british_isles",
      "eastern_europe",
      "southern_europe",
      "mediterranean_islands",
      "north_atlantic",
      "east_asia",
      "unspecified",
    ]),
    period: text.optional(),
    measurements: z
      .partialRecord(measurementKey, z.union([summary, strata, counts]))
      .optional(),
    /** Printed correlations, which tilt the oval drawn from averages. */
    correlations: z
      .array(
        z.strictObject({
          between: z.tuple([measurementKey, measurementKey]),
          r: z.number().gt(-1).lt(1),
        }),
      )
      .min(1)
      .optional(),
    fit: z.partialRecord(measurementKey, fit).optional(),
    skull_columns: z.array(measurementKey).min(1).optional(),
    skulls: z.array(z.array(positive.nullable())).min(1).optional(),
  })
  .superRefine((value, context) => {
    const individual = [value.skulls, value.skull_columns, value.fit];
    const stated = individual.filter((part) => part !== undefined).length;
    if (stated !== 0 && stated !== 3)
      context.addIssue({
        code: "custom",
        message: "State skulls, skull_columns and fit together.",
      });
    if ((stated === 3) === (value.measurements !== undefined))
      context.addIssue({
        code: "custom",
        message: "A sample holds either measurements or skulls.",
      });
    for (const { between } of value.correlations ?? [])
      if (between.some((key) => value.measurements?.[key] === undefined))
        context.addIssue({
          code: "custom",
          message: "A correlation needs both of its measurements.",
        });
    for (const column of value.skull_columns ?? [])
      if (value.fit?.[column] === undefined)
        context.addIssue({
          code: "custom",
          message: `State the fit of ${column}.`,
        });
    for (const [row, skull] of (value.skulls ?? []).entries())
      if (skull.length !== value.skull_columns?.length)
        context.addIssue({
          code: "custom",
          path: ["skulls", row],
          message: "Every skull needs one value or null per column.",
        });
  });

export const skullReferenceSchema = z
  .strictObject({
    reference_id: z.string().regex(/^REF-\d{4}$/),
    kind: z.enum(["article", "dataset", "collection_page"]),
    authors: text,
    year: z.number().int().min(1800).max(2100).nullable(),
    title: text,
    container: text,
    url: z.url({ protocol: /^https?$/ }),
    doi: z.string().startsWith("10.").optional(),
    licence: z.enum([
      "CC0-1.0",
      "CC-BY-4.0",
      "CC-BY-NC",
      "all_rights_reserved",
      "not_stated",
    ]),
    accessed: z.iso.date(),
    read_from: text,
    reading_notes: text.optional(),
    samples: z.array(sample).min(1),
  })
  .superRefine((value, context) => {
    const ids = value.samples.map((entry) => entry.sample_id);
    if (new Set(ids).size !== ids.length)
      context.addIssue({
        code: "custom",
        path: ["samples"],
        message: "Sample IDs must be unique within a reference.",
      });
  });

export type SkullReferenceSource = z.infer<typeof skullReferenceSchema>;
export type SkullReferenceSample = SkullReferenceSource["samples"][number];
