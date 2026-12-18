import { z } from "zod";

import { photoFilePattern, photoHostOrigins } from "@/config/photos";

import {
  acquisitionSources,
  coordinateGeneralizations,
  cutoutSources,
  identificationConfidences,
  identificationQualifiers,
  identifiers,
  mediaQualities,
  recordSources,
  rightsStates,
  taxonRanks,
} from "./vocabulary";
import { canonicalViews, publicationStatuses } from "./types";

const cell = z.string();

export const taxonHeaders = [
  "taxon_id",
  "slug",
  "scientific_name",
  "taxon_rank",
  "identification_qualifier",
  "taxonomic_status",
  "english_name",
  "danish_name",
  "aliases",
  "class_name",
  "class_slug",
  "order_name",
  "order_slug",
  "family_name",
  "family_slug",
  "genus_name",
  "genus_slug",
  "gbif_taxon_key",
  "col_taxon_id",
  "taxonomy_checked_on",
  "taxonomy_snapshot_id",
  "default_specimen_id",
  "previous_slugs",
  "publication_status",
  "published_on",
  "updated_on",
] as const;

export const specimenHeaders = [
  "specimen_id",
  "taxon_id",
  "species_name",
  "specimen_id_raw",
  "record_source",
  "submission_id",
  "previous_taxon_ids",
  "correction_ids",
  "publication_status",
  "is_type_or_reference_specimen",
  "identification_confidence",
  "identified_by",
  "condition",
  "condition_description",
  "sex",
  "age_class",
  "age_detail",
  "pathology_status",
  "pathology_description",
  "trauma_status",
  "trauma_description",
  "missing_teeth_count",
  "skeleton_completeness",
  "body_mass_g",
  "body_mass_g_status",
  "acquisition_source",
  "acquisition_date",
  "acquisition_date_precision",
  "location_label",
  "country_code",
  "latitude",
  "longitude",
  "coordinate_precision",
  "coordinate_uncertainty_m",
  "coordinate_generalization",
  "collector_credit",
  "contributor_credit",
  "owner_credit",
  "collection_history",
  "defleshing_method",
  "defleshing_duration_days",
  "defleshing_duration_days_status",
  "degreasing_agents",
  "degreasing_duration_days",
  "degreasing_duration_days_status",
  "whitening_method",
  "hydrogen_peroxide_percent",
  "hydrogen_peroxide_percent_status",
  "whitening_duration_hours",
  "whitening_duration_hours_status",
  "preparation_notes",
  "photographed_on",
  "photographed_on_precision",
  "uploaded_on",
  "skull_mass_g",
  "skull_mass_g_status",
  "skull_length_mm",
  "skull_length_mm_status",
  "condylobasal_length_mm",
  "condylobasal_length_mm_status",
  "skull_width_mm",
  "skull_width_mm_status",
  "skull_height_mm",
  "skull_height_mm_status",
  "cranium_width_mm",
  "cranium_width_mm_status",
  "cranium_height_mm",
  "cranium_height_mm_status",
  "rostrum_width_mm",
  "rostrum_width_mm_status",
  "interorbital_width_mm",
  "interorbital_width_mm_status",
  "postorbital_width_mm",
  "postorbital_width_mm_status",
  "orbital_width_mm",
  "orbital_width_mm_status",
  "bill_length_mm",
  "bill_length_mm_status",
  "bill_width_mm",
  "bill_width_mm_status",
  "bill_height_mm",
  "bill_height_mm_status",
  "mandible_length_mm",
  "mandible_length_mm_status",
  "maxillary_tooth_row_length_mm",
  "maxillary_tooth_row_length_mm_status",
  "mandibular_tooth_row_length_mm",
  "mandibular_tooth_row_length_mm_status",
  "mandible_ramus_height_mm",
  "mandible_ramus_height_mm_status",
  "mandible_body_height_mm",
  "mandible_body_height_mm_status",
  "maxillary_canine_length_mm",
  "maxillary_canine_length_mm_status",
  "mandibular_canine_length_mm",
  "mandibular_canine_length_mm_status",
  "specimen_credit",
  "data_rights",
  "media_credit",
  "media_rights",
  "public_notes",
  "source_references",
] as const;

export const rawTaxonSchema = z.strictObject({
  taxon_id: cell,
  slug: cell,
  scientific_name: cell,
  taxon_rank: z.enum(taxonRanks),
  identification_qualifier: z.enum(identificationQualifiers),
  taxonomic_status: z.enum([
    "accepted",
    "synonym",
    "unresolved",
    "not_checked",
  ]),
  english_name: cell,
  danish_name: cell,
  aliases: cell,
  class_name: cell,
  class_slug: cell,
  order_name: cell,
  order_slug: cell,
  family_name: cell,
  family_slug: cell,
  genus_name: cell,
  genus_slug: cell,
  gbif_taxon_key: cell,
  col_taxon_id: cell,
  taxonomy_checked_on: cell,
  taxonomy_snapshot_id: cell,
  default_specimen_id: cell,
  previous_slugs: cell,
  publication_status: z.enum(publicationStatuses),
  published_on: cell,
  updated_on: cell,
});

export const rawSpecimenSchema = z.strictObject({
  specimen_id: cell,
  taxon_id: cell,
  species_name: cell,
  specimen_id_raw: cell,
  record_source: z.enum(recordSources),
  submission_id: cell,
  previous_taxon_ids: cell,
  correction_ids: cell,
  publication_status: z.enum(publicationStatuses),
  is_type_or_reference_specimen: z.enum(["true", "false"]),
  identification_confidence: z.enum(identificationConfidences),
  identified_by: z.enum(identifiers),
  condition: z.enum([
    "excellent",
    "good",
    "fair",
    "poor",
    "fragmentary",
    "not_recorded",
  ]),
  condition_description: cell,
  sex: z.enum(["female", "male", "intersex", "unknown", "not_recorded"]),
  age_class: z.enum([
    "neonate",
    "juvenile",
    "subadult",
    "young_adult",
    "adult",
    "old_adult",
    "indeterminate",
    "not_recorded",
  ]),
  age_detail: cell,
  pathology_status: observationStatusSchema(),
  pathology_description: cell,
  trauma_status: observationStatusSchema(),
  trauma_description: cell,
  missing_teeth_count: cell,
  skeleton_completeness: z.enum(["full", "partial", "none", "not_recorded"]),
  body_mass_g: cell,
  body_mass_g_status: measurementStatusSchema(),
  acquisition_source: z.enum(acquisitionSources),
  acquisition_date: cell,
  acquisition_date_precision: datePrecisionSchema(),
  location_label: cell,
  country_code: cell,
  latitude: cell,
  longitude: cell,
  coordinate_precision: z.enum(["exact", "approximate", "unknown"]),
  coordinate_uncertainty_m: cell,
  coordinate_generalization: z.union([
    z.literal(""),
    z.enum(coordinateGeneralizations),
  ]),
  collector_credit: cell,
  contributor_credit: cell,
  owner_credit: cell,
  collection_history: cell,
  defleshing_method: cell,
  defleshing_duration_days: cell,
  defleshing_duration_days_status: measurementStatusSchema(),
  degreasing_agents: cell,
  degreasing_duration_days: cell,
  degreasing_duration_days_status: measurementStatusSchema(),
  whitening_method: cell,
  hydrogen_peroxide_percent: cell,
  hydrogen_peroxide_percent_status: measurementStatusSchema(),
  whitening_duration_hours: cell,
  whitening_duration_hours_status: measurementStatusSchema(),
  preparation_notes: cell,
  photographed_on: cell,
  photographed_on_precision: datePrecisionSchema(),
  uploaded_on: cell,
  skull_length_mm: cell,
  skull_length_mm_status: measurementStatusSchema(),
  condylobasal_length_mm: cell,
  condylobasal_length_mm_status: measurementStatusSchema(),
  skull_width_mm: cell,
  skull_width_mm_status: measurementStatusSchema(),
  skull_height_mm: cell,
  skull_height_mm_status: measurementStatusSchema(),
  skull_mass_g: cell,
  skull_mass_g_status: measurementStatusSchema(),
  cranium_width_mm: cell,
  cranium_width_mm_status: measurementStatusSchema(),
  cranium_height_mm: cell,
  cranium_height_mm_status: measurementStatusSchema(),
  rostrum_width_mm: cell,
  rostrum_width_mm_status: measurementStatusSchema(),
  interorbital_width_mm: cell,
  interorbital_width_mm_status: measurementStatusSchema(),
  postorbital_width_mm: cell,
  postorbital_width_mm_status: measurementStatusSchema(),
  orbital_width_mm: cell,
  orbital_width_mm_status: measurementStatusSchema(),
  bill_length_mm: cell,
  bill_length_mm_status: measurementStatusSchema(),
  bill_width_mm: cell,
  bill_width_mm_status: measurementStatusSchema(),
  bill_height_mm: cell,
  bill_height_mm_status: measurementStatusSchema(),
  mandible_length_mm: cell,
  mandible_length_mm_status: measurementStatusSchema(),
  maxillary_tooth_row_length_mm: cell,
  maxillary_tooth_row_length_mm_status: measurementStatusSchema(),
  mandibular_tooth_row_length_mm: cell,
  mandibular_tooth_row_length_mm_status: measurementStatusSchema(),
  mandible_ramus_height_mm: cell,
  mandible_ramus_height_mm_status: measurementStatusSchema(),
  mandible_body_height_mm: cell,
  mandible_body_height_mm_status: measurementStatusSchema(),
  maxillary_canine_length_mm: cell,
  maxillary_canine_length_mm_status: measurementStatusSchema(),
  mandibular_canine_length_mm: cell,
  mandibular_canine_length_mm_status: measurementStatusSchema(),
  specimen_credit: cell,
  data_rights: z.enum(rightsStates),
  media_credit: cell,
  media_rights: z.enum(rightsStates),
  public_notes: cell,
  source_references: cell,
});

const comparisonCalibrationMeasurementSchema = z.enum([
  "skull_length_mm",
  "skull_width_mm",
  "cranium_width_mm",
  "mandible_length_mm",
]);

const normalizedCalibrationPointSchema = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

const comparisonCalibrationSpanSourceSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("subject-bounds-width") }),
    z.strictObject({ kind: z.literal("subject-bounds-height") }),
    z.strictObject({
      kind: z.literal("landmark-span"),
      start: normalizedCalibrationPointSchema,
      end: normalizedCalibrationPointSchema,
    }),
  ])
  .superRefine((span, context) => {
    if (
      span.kind === "landmark-span" &&
      span.start.x === span.end.x &&
      span.start.y === span.end.y
    ) {
      context.addIssue({
        code: "custom",
        message: "Calibration landmark endpoints must be distinct",
      });
    }
  });

const comparisonCalibrationSourceSchema = z.strictObject({
  measurement: comparisonCalibrationMeasurementSchema,
  span: comparisonCalibrationSpanSourceSchema,
});

/**
 * Photo provenance (schema version 4): who made the transparent cut-out, the
 * `method@version` of an automatic one, and a `non_standard` flag for photos
 * the curator accepted outside the photo guide. Omitted quality is standard.
 */
const mediaProvenanceShape = {
  cutout_source: z.enum(cutoutSources),
  cutout_method: z
    .string()
    .regex(/^[a-z0-9]+(?:[-_.][a-z0-9]+)*@[A-Za-z0-9][\w.-]*$/)
    .optional(),
  quality: z.literal("non_standard").optional(),
};

const lateralMediaSourceAssetSchema = z.strictObject({
  view: z.literal("lateral"),
  alt: z.string().min(1),
  orientation: z.enum(["left", "right"]),
  ...mediaProvenanceShape,
  comparison_calibration: comparisonCalibrationSourceSchema.optional(),
});

const nonLateralMediaSourceAssetSchema = z.strictObject({
  view: z.enum(canonicalViews.filter((view) => view !== "lateral")),
  alt: z.string().min(1),
  ...mediaProvenanceShape,
  comparison_calibration: comparisonCalibrationSourceSchema.optional(),
});

export const mediaSourceSchema = z
  .strictObject({
    schema_version: z.literal(4),
    specimen_id: z.string(),
    assets: z
      .array(
        z.discriminatedUnion("view", [
          lateralMediaSourceAssetSchema,
          nonLateralMediaSourceAssetSchema,
        ]),
      )
      .min(1),
  })
  .superRefine((source, context) => {
    source.assets.forEach((asset, index) => {
      if (asset.view === "oblique" && asset.comparison_calibration) {
        context.addIssue({
          code: "custom",
          path: ["assets", index, "comparison_calibration"],
          message: "Oblique views cannot be calibrated for comparison",
        });
      }
      if (
        (asset.cutout_source === "automatic") !==
        Boolean(asset.cutout_method)
      ) {
        context.addIssue({
          code: "custom",
          path: ["assets", index, "cutout_method"],
          message:
            "An automatic cut-out needs its method@version, and only an automatic one has it",
        });
      }
    });
  });

export const mediaAssetSchema = z.strictObject({
  specimenId: z.string(),
  view: z.enum(canonicalViews),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  subjectBounds: z.strictObject({
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  hitPath: z.string().min(1).optional(),
  orientation: z.enum(["left", "right"]).nullable(),
  comparisonCalibration: z
    .strictObject({
      measurementKey: z.enum([
        "skullLength",
        "skullWidth",
        "craniumWidth",
        "mandibleLength",
      ]),
      span: z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("subject-bounds-width") }),
        z.strictObject({ kind: z.literal("subject-bounds-height") }),
        z.strictObject({
          kind: z.literal("landmark-span"),
          start: normalizedCalibrationPointSchema,
          end: normalizedCalibrationPointSchema,
        }),
      ]),
      pixelSpan: z.number().positive(),
    })
    .nullable(),
  alt: z.string().min(1),
  credit: z.string().min(1),
  rights: z.enum(rightsStates),
  quality: z.enum(mediaQualities),
  cutoutSource: z.enum(cutoutSources),
  cutoutMethod: z.string().min(1).nullable(),
  /** The master on its photo host (ADR 0021). */
  publicPath: z.string().refine((value) => {
    try {
      const url = new URL(value);
      return (
        (photoHostOrigins as readonly string[]).includes(url.origin) &&
        photoFilePattern.test(url.pathname)
      );
    } catch {
      return false;
    }
  }, "A specimen photo must be a file on a photo host"),
});

const positiveMeasurement = z.number().positive();
const optionalPositiveMeasurement = positiveMeasurement.optional();

const comparisonReferenceMeasurementSchema = z.strictObject({
  skull_length_mm: optionalPositiveMeasurement,
  condylobasal_length_mm: optionalPositiveMeasurement,
  maxillary_tooth_row_length_mm: optionalPositiveMeasurement,
  mandible_length_mm: optionalPositiveMeasurement,
  mandibular_tooth_row_length_mm: optionalPositiveMeasurement,
  mandible_ramus_height_mm: optionalPositiveMeasurement,
  mandible_body_height_mm: optionalPositiveMeasurement,
  skull_width_mm: optionalPositiveMeasurement,
  cranium_width_mm: optionalPositiveMeasurement,
  postorbital_width_mm: optionalPositiveMeasurement,
  interorbital_width_mm: optionalPositiveMeasurement,
  rostrum_width_mm: optionalPositiveMeasurement,
  skull_height_mm: optionalPositiveMeasurement,
  maxillary_canine_length_mm: optionalPositiveMeasurement,
  mandibular_canine_length_mm: optionalPositiveMeasurement,
  skull_mass_g: optionalPositiveMeasurement,
  body_mass_g: optionalPositiveMeasurement,
  bill_length_mm: optionalPositiveMeasurement,
  bill_width_mm: optionalPositiveMeasurement,
  bill_height_mm: optionalPositiveMeasurement,
  cranium_height_mm: optionalPositiveMeasurement,
  orbital_width_mm: optionalPositiveMeasurement,
});

export const comparisonReferenceSourceSchema = z
  .strictObject({
    schema_version: z.literal(3),
    reference_id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    label: z.string().min(1),
    is_default: z.boolean(),
    aliases: z.array(z.string().min(1)),
    note: z.string().min(1),
    measurement_profile: z.enum(["mammal", "bird", "other"]),
    asset: z.strictObject({
      public_path: z.string().startsWith("/media/references/"),
      alt: z.string().min(1),
      orientation: z.enum(["left", "right"]),
      comparison_calibration: comparisonCalibrationSourceSchema,
      credit: z.string().min(1),
      rights: z.literal("all_rights_reserved"),
    }),
    measurements: comparisonReferenceMeasurementSchema,
  })
  .superRefine((source, context) => {
    if (source.asset.comparison_calibration.measurement !== "skull_length_mm") {
      context.addIssue({
        code: "custom",
        path: ["asset", "comparison_calibration", "measurement"],
        message: "Lateral reference calibration must use skull_length_mm",
      });
    }
    const requiredByProfile = {
      mammal: [
        "skull_length_mm",
        "skull_width_mm",
        "skull_height_mm",
        "cranium_width_mm",
        "mandible_length_mm",
        "skull_mass_g",
      ],
      bird: [
        "skull_length_mm",
        "bill_length_mm",
        "bill_width_mm",
        "bill_height_mm",
        "cranium_width_mm",
        "cranium_height_mm",
        "orbital_width_mm",
        "mandible_length_mm",
        "skull_mass_g",
      ],
      other: [
        "skull_length_mm",
        "cranium_width_mm",
        "mandible_length_mm",
        "skull_mass_g",
      ],
    } as const;

    for (const key of requiredByProfile[source.measurement_profile]) {
      if (source.measurements[key] === undefined) {
        context.addIssue({
          code: "custom",
          path: ["measurements", key],
          message: `Measurement is required for ${source.measurement_profile} comparison references`,
        });
      }
    }
  });

export const citationSchema = z.strictObject({
  key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1),
  authors: z.string().min(1),
  year: z.number().int().min(1500).max(2100),
  url: z.url(),
  accessed: z.iso.date(),
});

export const profileFrontmatterSchema = z
  .strictObject({
    taxon_id: z.string(),
    review_status: z.enum(["draft", "reviewed"]),
    last_reviewed: z.iso.date(),
    summary: z.string().min(1),
    citations: z.array(citationSchema),
  })
  .superRefine((profile, context) => {
    if (
      profile.review_status === "reviewed" &&
      profile.citations.length === 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["citations"],
        message: "A reviewed profile requires at least one citation",
      });
    }
  });

const taxonomySnapshotMatchShape = {
  usage_key: z.number().int().positive(),
  scientific_name: z.string(),
  canonical_name: z.string(),
  rank: z.string(),
  status: z.string(),
  confidence: z.number().min(0).max(100),
  match_type: z.string(),
  kingdom: z.string(),
  phylum: z.string(),
  class: z.string(),
  order: z.string(),
  family: z.string(),
  genus: z.string(),
  species: z.string(),
};

const taxonomySnapshotReviewSchema = z.strictObject({
  state: z.enum(["pending", "accepted", "rejected"]),
  reviewed_on: z.union([z.iso.date(), z.literal("")]),
  notes: z.string(),
});

/**
 * A version-2 snapshot's `match`: the v1 fields plus a synonym's accepted
 * usage and the IUCN category. Submissions carry the same shape.
 */
export const taxonomySnapshotV2MatchSchema = z.strictObject({
  ...taxonomySnapshotMatchShape,
  accepted_usage_key: z.number().int().positive().nullable(),
  accepted_canonical_name: z.string().nullable(),
  iucn_category: z.string().nullable(),
});

/** Version 1: GBIF's v1 Species Match API, which GBIF now documents as deprecated. */
const taxonomySnapshotV1Schema = z.strictObject({
  schema_version: z.literal(1),
  snapshot_id: z.string(),
  provider: z.literal("GBIF Species Match API"),
  endpoint: z.url(),
  queried_on: z.iso.date(),
  query: z.strictObject({
    taxon_id: z.string(),
    scientific_name: z.string(),
  }),
  match: z.strictObject(taxonomySnapshotMatchShape),
  review: taxonomySnapshotReviewSchema,
});

/**
 * Version 2: GBIF's `/v2/species/match`, queried with rank, kingdom and class
 * hints. It also records the accepted usage of a synonym and the IUCN Red List
 * category, which the submission review uses to flag threatened species.
 */
const taxonomySnapshotV2Schema = z.strictObject({
  schema_version: z.literal(2),
  snapshot_id: z.string(),
  provider: z.literal("GBIF Species Match API v2"),
  endpoint: z.literal("https://api.gbif.org/v2/species/match"),
  queried_on: z.iso.date(),
  query: z.strictObject({
    taxon_id: z.string(),
    scientific_name: z.string(),
    taxon_rank: z.string(),
    kingdom: z.literal("Animalia"),
    class: z.string().optional(),
  }),
  match: taxonomySnapshotV2MatchSchema,
  review: taxonomySnapshotReviewSchema,
});

export const taxonomySnapshotSchema = z.discriminatedUnion("schema_version", [
  taxonomySnapshotV1Schema,
  taxonomySnapshotV2Schema,
]);

function measurementStatusSchema() {
  return z.enum(["measured", "approximate", "not_recorded", "not_applicable"]);
}

function datePrecisionSchema() {
  return z.enum(["year", "month", "day", "unknown"]);
}

function observationStatusSchema() {
  return z.enum(["yes", "no", "not_recorded"]);
}

export type RawTaxon = z.infer<typeof rawTaxonSchema>;
export type RawSpecimen = z.infer<typeof rawSpecimenSchema>;
export type MediaSource = z.infer<typeof mediaSourceSchema>;
export type ComparisonReferenceSource = z.infer<
  typeof comparisonReferenceSourceSchema
>;
export type TaxonomySnapshot = z.infer<typeof taxonomySnapshotSchema>;
