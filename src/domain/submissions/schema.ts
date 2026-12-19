import { z } from "zod";

import { taxonomySnapshotV2MatchSchema } from "@/domain/content/schemas";
import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";
import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";
import { submissionIdPattern } from "@/domain/content/vocabulary";
import {
  acquisitionSourceChoices,
  defleshingChoices,
  degreasingChoices,
  observationChoices,
  pointPrecisionChoices,
  sexChoices,
  skeletonChoices,
  whiteningChoices,
} from "@/domain/vocabulary/choices";
import {
  ageClassCriteria,
  conditionCriteria,
  identificationConfidenceCriteria,
  measurementMethodCriteria,
} from "@/domain/vocabulary/criteria";

import { photoQualityVersion } from "./photo-metrics";

/**
 * The versioned submission payload (submission plan sections 4 and 8).
 *
 * `answers` hold what a person answered, in the form's own terms: a
 * measurement method rather than a status, a precision chip rather than an
 * uncertainty radius. Every answer is optional here, so a half-finished
 * draft still parses. Whether a submission is complete is decided by the
 * field registry and the rule registry, which give a person readable
 * findings; the schema only guarantees shapes and types.
 */
export const submissionSchemaVersion = 1;

/**
 * The contributor terms a licence consent accepts (plan P5). The text is
 * published with Gate 7; until then the form records this draft version.
 */
export const contributorTermsVersion = "contributor-terms-v1";

/** Hard caps that stop abuse; the friendly length limits are rules. */
const maxTextLength = 5000;
const text = z.string().max(maxTextLength);

const values = <T extends readonly { value: string }[]>(choices: T) =>
  choices.map((choice) => choice.value) as [
    T[number]["value"],
    ...T[number]["value"][],
  ];

/** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; calendar validity is a rule. */
export const partialDateSchema = z
  .string()
  .regex(/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/, "Use YYYY, YYYY-MM or YYYY-MM-DD");

const methodSchema = z.enum(values(measurementMethodCriteria));

export const measurementAnswerSchema = z.strictObject({
  value: z.number(),
  method: methodSchema,
});

/** A preparation amount, such as a strength; recorded unless marked approximate. */
const amountSchema = z.strictObject({
  value: z.number(),
  approximate: z.boolean().optional(),
});

/** Units a person may give a cleaning time in; ingest converts to days or hours. */
export const longDurationUnits = ["days", "weeks", "months"] as const;
export const shortDurationUnits = ["hours", "days"] as const;
export type DurationUnit =
  (typeof longDurationUnits)[number] | (typeof shortDurationUnits)[number];

const durationSchema = <U extends readonly [DurationUnit, ...DurationUnit[]]>(
  units: U,
) =>
  z.strictObject({
    value: z.number(),
    unit: z.enum(units),
    approximate: z.boolean().optional(),
  });

/**
 * Drafts and packages saved before 2026-12-04 recorded cleaning times as
 * `defleshing_days`, `degreasing_days` and `whitening_hours`. They are read
 * as durations in that unit. A payload with both spellings of one answer
 * stays invalid rather than losing either.
 */
const legacyDurations = {
  defleshing_days: ["defleshing_duration", "days"],
  degreasing_days: ["degreasing_duration", "days"],
  whitening_hours: ["whitening_duration", "hours"],
} as const;

function readLegacyDurations(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  const preparation: Record<string, unknown> = { ...value };
  for (const [legacy, [key, unit]] of Object.entries(legacyDurations)) {
    if (!(legacy in preparation) || key in preparation) continue;
    const amount = preparation[legacy];
    delete preparation[legacy];
    preparation[key] =
      amount && typeof amount === "object" && !Array.isArray(amount)
        ? { ...amount, unit }
        : amount;
  }
  return preparation;
}

const gbifQuerySchema = z.strictObject({
  scientific_name: text,
  taxon_rank: text,
  kingdom: z.literal("Animalia"),
  class: text.optional(),
});

/**
 * The animal, in one of three forms: a taxon already in the collection, a
 * GBIF match, or the "I can't find it" fallback that the curator resolves.
 * A GBIF match is the accepted taxon's own match; `entered_name` keeps the
 * name the person typed when it was a synonym of that taxon.
 */
export const taxonChoiceSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("collection"),
    taxon_id: z.string().regex(/^TAX-\d{4,}$/),
  }),
  z.strictObject({
    kind: z.literal("gbif"),
    queried_on: z.iso.date(),
    query: gbifQuerySchema,
    match: taxonomySnapshotV2MatchSchema,
    entered_name: text.optional(),
    english_name: text.optional(),
    danish_name: text.optional(),
  }),
  z.strictObject({
    kind: z.literal("unmatched"),
    scientific_name: text,
    family_name: text,
    class_name: z.enum(["Mammalia", "Aves"]),
  }),
]);

export type TaxonChoice = z.infer<typeof taxonChoiceSchema>;

const share = z.number().min(0).max(1);

const fingerprintSchema = z.strictObject({
  hash: z.string().regex(/^[0-9a-f]+$/),
  mirrored: z.string().regex(/^[0-9a-f]+$/),
});

/** An automatic cut-out's `method@version`, as media declarations record it. */
const cutoutMethodSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:[-_.][a-z0-9]+)*@[A-Za-z0-9][\w.-]*$/);

/**
 * One photo, described by the browser after decoding it (Gate 3) or by the
 * processing step from the uploaded bytes. `file` is the photo's path in a
 * package or its storage key in hosted mode. `media_type` stays a free
 * string so an unsupported type gets a readable finding, not a parse error.
 */
const photoShape = {
  file: z
    .string()
    .regex(/^[A-Za-z0-9][\w.-]*(?:\/[A-Za-z0-9][\w.-]*)*$/, "Use a safe path"),
  media_type: z.string().max(100),
  bytes: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  has_alpha: z.boolean(),
  frames: z.number().int().positive().optional(),
  fingerprint: fingerprintSchema.optional(),
  /** Size of the subject's bounding box, once the photo has been analysed. */
  subject: z
    .strictObject({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .optional(),
  /**
   * Pixel statistics for the photo-quality rules (`photo-metrics.ts`).
   * Processing recomputes them, so a value sent by a browser is never
   * trusted.
   */
  quality: z
    .strictObject({
      version: z.literal(photoQualityVersion),
      /**
       * How the subject was found: a cut-out's alpha, the checking model's
       * outline (`checker.ts`), or estimated from the background colour.
       */
      mask: z.enum(["alpha", "model", "estimated"]),
      blur: share,
      clipped_highlights: share,
      highlight_level: z.number().min(0).max(255),
      cast_a: z.number().min(-200).max(200),
      cast_b: z.number().min(-200).max(200),
      edge_contact: share,
    })
    .optional(),
  /**
   * The automatic cut-out of a photo with a background and its checks
   * (`cutout.ts`, IMG-CUTOUT). Only processing fills it in; ingest replaces
   * whatever a package says.
   */
  cutout: z
    .strictObject({
      method: cutoutMethodSchema,
      outcome: z.enum(["clean", "rough-edge", "retake"]),
      reasons: z.array(
        z.enum([
          "empty",
          "edge",
          "reflection",
          "disagreement",
          "light-background",
          "subject",
        ]),
      ),
      signals: z.strictObject({
        edge_contact: share,
        agreement: share,
        mirror: z.number().min(-1).max(1).nullable(),
        ring_luminance: z.number().min(0).max(255),
        foreground: share,
      }),
    })
    .optional(),
  /**
   * The form's preview of the automatic cut-out for a photo with a
   * background (`checker.ts`, IMG-CUTOUT before Submit): what the trimmed
   * cut-out would still keep besides the skull. The browser fills it in;
   * processing makes the real cut-out and ignores it.
   */
  outline: z
    .strictObject({
      /** The checking model, as `name@version`. */
      method: cutoutMethodSchema,
      reasons: z.array(z.enum(["edge", "reflection"])),
      signals: z.strictObject({
        edge_contact: share,
        mirror: z.number().min(-1).max(1).nullable(),
        ring_luminance: z.number().min(0).max(255),
      }),
    })
    .optional(),
};

export const photoSchema = z.strictObject(photoShape);
export const lateralPhotoSchema = z.strictObject({
  ...photoShape,
  /** "Which way does the snout point?" */
  orientation: z.enum(["left", "right"]).optional(),
});

export type PhotoAnswer = z.infer<typeof photoSchema>;

const photosSchema = z.strictObject(
  Object.fromEntries(
    canonicalViews.map((view) => [
      view,
      (view === "lateral" ? lateralPhotoSchema : photoSchema).optional(),
    ]),
  ) as {
    lateral: z.ZodOptional<typeof lateralPhotoSchema>;
  } & Record<
    Exclude<CanonicalView, "lateral">,
    z.ZodOptional<typeof photoSchema>
  >,
);

const measurementValuesSchema = z.strictObject(
  Object.fromEntries(
    Object.keys(measurementFields).map((field) => [
      field,
      measurementAnswerSchema.optional(),
    ]),
  ) as Record<MeasurementField, z.ZodOptional<typeof measurementAnswerSchema>>,
);

const observationSchema = z.strictObject({
  status: z.enum(values(observationChoices)),
  description: text.optional(),
});

const methodListSchema = <T extends readonly { value: string }[]>(choices: T) =>
  z.array(z.enum(values(choices))).max(choices.length);

export const submissionAnswersSchema = z.strictObject({
  correction: z
    .strictObject({
      specimen_id: z.string().regex(/^SPEC-\d{4,}$/),
      base_sha256: z.string().regex(/^[a-f0-9]{64}$/),
      reason: text.optional(),
    })
    .optional(),
  identification: z
    .strictObject({
      taxon: taxonChoiceSchema.optional(),
      confidence: z.enum(values(identificationConfidenceCriteria)).optional(),
    })
    .optional(),
  photos: photosSchema.optional(),
  /**
   * An incomplete (Poor or Fragmentary) skull records the greatest length of
   * what remains as its skull length, so every lateral photo keeps a
   * calibration (owner decision Q1, 2026-12-02).
   */
  measurements: z
    .strictObject({
      values: measurementValuesSchema.optional(),
    })
    .optional(),
  biology: z
    .strictObject({
      condition: z.enum(values(conditionCriteria)).optional(),
      condition_description: text.optional(),
      age_class: z.enum(values(ageClassCriteria)).optional(),
      age_detail: text.optional(),
      sex: z.enum(values(sexChoices)).optional(),
      pathology: observationSchema.optional(),
      trauma: observationSchema.optional(),
      missing_teeth_count: z.number().optional(),
      skeleton: z.enum(values(skeletonChoices)).optional(),
    })
    .optional(),
  location: z
    .strictObject({
      /** An ISO 3166-1 alpha-2 code, or `unknown`. */
      country: z.string().max(10).optional(),
      place_name: text.optional(),
      point: z
        .strictObject({
          latitude: z.number(),
          longitude: z.number(),
          precision: z.enum(values(pointPrecisionChoices)),
        })
        .optional(),
      date_found: partialDateSchema.optional(),
      acquisition_source: z.enum(values(acquisitionSourceChoices)).optional(),
      found_by: text.optional(),
      story: text.optional(),
    })
    .optional(),
  preparation: z
    .preprocess(
      readLegacyDurations,
      z.strictObject({
        /** "Bought or received already cleaned": every preparation field stays unrecorded. */
        already_cleaned: z.boolean().optional(),
        defleshing: methodListSchema(defleshingChoices).optional(),
        defleshing_duration: durationSchema(longDurationUnits).optional(),
        degreasing: methodListSchema(degreasingChoices).optional(),
        degreasing_duration: durationSchema(longDurationUnits).optional(),
        whitening: methodListSchema(whiteningChoices).optional(),
        hydrogen_peroxide_percent: amountSchema.optional(),
        whitening_duration: durationSchema(shortDurationUnits).optional(),
        notes: text.optional(),
      }),
    )
    .optional(),
  credit: z
    .strictObject({
      /** Public credit name; pseudonyms are allowed. */
      name: text.optional(),
      /** Someone else who took the photos and agreed to their use. */
      photographer: z
        .strictObject({ name: text, agreed: z.boolean() })
        .optional(),
      /** The person's own label for the specimen, published as `specimen_id_raw`. */
      own_label: text.optional(),
      photographed_on: partialDateSchema.optional(),
    })
    .optional(),
  consents: z
    .strictObject({
      photos: z.boolean().optional(),
      licence: z.boolean().optional(),
      possession: z.boolean().optional(),
      not_human: z.boolean().optional(),
      privacy: z.boolean().optional(),
    })
    .optional(),
});

export type SubmissionAnswers = z.infer<typeof submissionAnswersSchema>;

/** A warning the person confirmed ("I've checked this"), with an optional note. */
export const acknowledgementSchema = z.strictObject({
  rule: z.string().regex(/^[A-Z]+(?:-[A-Z0-9]+)+$/),
  field: z.string().max(200).optional(),
  note: text.optional(),
});

export type Acknowledgement = z.infer<typeof acknowledgementSchema>;

export const submissionModes = ["hosted", "package"] as const;
export type SubmissionMode = (typeof submissionModes)[number];

const submissionIdSchema = z.string().regex(submissionIdPattern);

/**
 * What the form submits (hosted mode) or saves into a package. `contact`
 * holds personal data; it never leaves the private intake store and is
 * removed by {@link toProposal}.
 */
export const submissionPayloadSchema = z.strictObject({
  schema_version: z.literal(submissionSchemaVersion),
  submission_id: submissionIdSchema,
  revision: z.number().int().positive(),
  mode: z.enum(submissionModes),
  submitted_on: z.iso.date(),
  /** Ruleset identifier the browser checked the answers with. */
  ruleset: z.string().max(100),
  /** Contributor terms version accepted with the licence consent. */
  terms_version: z.string().max(100).optional(),
  answers: submissionAnswersSchema,
  acknowledgements: z.array(acknowledgementSchema).max(200),
  contact: z
    .strictObject({
      email: z.string().max(320),
      curator_note: text.optional(),
    })
    .optional(),
});

export type SubmissionPayload = z.infer<typeof submissionPayloadSchema>;

/**
 * The reviewable proposal that ingest turns into canonical files. It holds
 * no personal data. The curator's decisions live in `review`; editing them
 * in the review pull request is "approve with edits" (plan section 8.2).
 */
export const proposalSchema = z.strictObject({
  proposal_version: z.literal(1),
  submission_id: submissionIdSchema,
  revision: z.number().int().positive(),
  submitted_on: z.iso.date(),
  ruleset: z.string().max(100),
  terms_version: z.string().max(100).optional(),
  answers: submissionAnswersSchema,
  acknowledgements: z.array(acknowledgementSchema).max(200),
  review: z.strictObject({
    record_source: z.enum(["collection", "community"]),
    /** The reviewer can resolve an existing per-taxon label collision on a move. */
    replacement_label: z.string().trim().min(1).max(100).optional(),
    /** Replaces the submitted identification, for example a refined genus. */
    taxon: taxonChoiceSchema.optional(),
    /** Set when the curator checked the identification. */
    identified_by_curator: z.literal(true).optional(),
    confidence: z.enum(values(identificationConfidenceCriteria)).optional(),
    reference_specimen: z.literal(true).optional(),
    /** Views accepted below the photographic standard (`photo-nonstandard:{view}`). */
    non_standard_views: z.array(z.enum(canonicalViews)).optional(),
    /** Slug and names for a new taxon, proposed at processing and editable. */
    new_taxon: z
      .strictObject({
        slug: z
          .string()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .optional(),
        english_name: text.optional(),
        danish_name: text.optional(),
      })
      .optional(),
    /** Automatic cut-outs made by processing (Gate 4), as `method@version`. */
    cutouts: z
      .partialRecord(z.enum(canonicalViews), cutoutMethodSchema)
      .optional(),
    /**
     * The identification's IUCN Red List category as GBIF reports it, null
     * when GBIF has none. Processing and publication look it up themselves
     * (`src/server/submissions/gbifCheck.ts`) instead of trusting the browser, and
     * ingest generalizes a threatened community location from it (P7).
     */
    iucn_category: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable()
      .optional(),
  }),
});

export type Proposal = z.infer<typeof proposalSchema>;
export type ProposalReview = Proposal["review"];

/** Removes personal data and opens the curator's review block. */
export function toProposal(
  payload: SubmissionPayload,
  review: ProposalReview,
): Proposal {
  return proposalSchema.parse({
    proposal_version: 1,
    submission_id: payload.submission_id,
    revision: payload.revision,
    submitted_on: payload.submitted_on,
    ruleset: payload.ruleset,
    ...(payload.terms_version ? { terms_version: payload.terms_version } : {}),
    answers: payload.answers,
    acknowledgements: payload.acknowledgements,
    review,
  });
}
