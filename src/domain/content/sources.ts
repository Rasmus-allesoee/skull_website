import { z } from "zod";

import type { RawSpecimen, RawTaxon } from "./schemas";
import { specimenHeaders, taxonHeaders } from "./schemas";
import type { MeasurementKey, MeasurementProfile } from "./types";
import {
  isMeasurementApplicable,
  publicationStatuses,
  resolveMeasurementProfile,
} from "./types";
import {
  submissionIdPattern,
  acquisitionSources,
  coordinateGeneralizations,
  identificationConfidences,
  identificationQualifiers,
  identifiers,
  recordSources,
  rightsStates,
  taxonRanks,
} from "./vocabulary";

/**
 * Per-record canonical sources (schema version 8, ADR 0017).
 *
 * Each taxon and specimen lives in its own JSON file. A file states only what
 * is recorded: an omitted field compiles to its documented missing value
 * (`not_recorded`, `unknown`, `not_applicable`, `false`, an empty list or
 * null), and a file never states such a default explicitly. The adapters below
 * convert a source record to and from the flat canonical field map that the
 * compiler, the fixtures and the spreadsheet export share.
 */
export const recordSchemaVersion = 8;

const text = z
  .string()
  .min(1, "Omit the field instead of writing an empty string")
  .refine(
    (value) => value === value.trim(),
    "Text must not start or end with whitespace",
  );

const listItem = text.refine(
  (value) => !value.includes(";"),
  "List items must not contain a semicolon",
);

function list<T extends z.ZodType<string>>(item: T) {
  return z
    .array(item)
    .min(1, "Omit the field instead of writing an empty list")
    .refine(
      (items) => new Set(items).size === items.length,
      "List items must be unique",
    );
}

const isoDate = text.refine(
  (value) => /^\d{4}-\d{2}-\d{2}$/.test(value),
  "Use an ISO date, YYYY-MM-DD",
);

const partialDate = text.refine(
  (value) => /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value),
  "Use YYYY, YYYY-MM or YYYY-MM-DD; the format states the precision",
);

const recordedMeasurement = z.strictObject({
  value: z.number(),
  status: z.enum(["measured", "approximate"]),
});

/** Canonical measurement field names, in table order, mapped to compiled keys. */
export const measurementFields = {
  skull_length_mm: "skullLength",
  condylobasal_length_mm: "condylobasalLength",
  skull_width_mm: "skullWidth",
  skull_height_mm: "skullHeight",
  cranium_width_mm: "craniumWidth",
  cranium_height_mm: "craniumHeight",
  rostrum_width_mm: "rostrumWidth",
  interorbital_width_mm: "interorbitalWidth",
  postorbital_width_mm: "postorbitalWidth",
  orbital_width_mm: "orbitalWidth",
  bill_length_mm: "billLength",
  bill_width_mm: "billWidth",
  bill_height_mm: "billHeight",
  mandible_length_mm: "mandibleLength",
  maxillary_tooth_row_length_mm: "maxillaryToothRowLength",
  mandibular_tooth_row_length_mm: "mandibularToothRowLength",
  mandible_ramus_height_mm: "mandibleRamusHeight",
  mandible_body_height_mm: "mandibleBodyHeight",
  maxillary_canine_length_mm: "maxillaryCanineLength",
  mandibular_canine_length_mm: "mandibularCanineLength",
  skull_mass_g: "skullMass",
  body_mass_g: "bodyMass",
} as const satisfies Record<string, MeasurementKey>;

export type MeasurementField = keyof typeof measurementFields;
const measurementFieldNames = Object.keys(
  measurementFields,
) as MeasurementField[];

const measurementsSchema = z
  .strictObject(
    Object.fromEntries(
      measurementFieldNames.map((field) => [
        field,
        recordedMeasurement.optional(),
      ]),
    ) as Record<MeasurementField, z.ZodOptional<typeof recordedMeasurement>>,
  )
  .refine(
    (value) => Object.keys(value).length > 0,
    "Omit measurements instead of writing an empty object",
  );

export const defleshingMethods = [
  "maceration",
  "dermestid_beetles",
  "burial",
  "simmering",
  "manual",
  "natural",
  "other",
] as const;
export const degreasingAgents = [
  "dish_soap",
  "ammonia",
  "acetone",
  "other",
  "none",
] as const;
export const whiteningMethods = ["hydrogen_peroxide", "other", "none"] as const;

const preparationKeys = [
  "defleshing_method",
  "defleshing_duration_days",
  "degreasing_agents",
  "degreasing_duration_days",
  "whitening_method",
  "hydrogen_peroxide_percent",
  "whitening_duration_hours",
  "preparation_notes",
] as const;

const preparationSchema = z
  .strictObject({
    defleshing_method: list(z.enum(defleshingMethods)).optional(),
    defleshing_duration_days: recordedMeasurement.optional(),
    degreasing_agents: list(z.enum(degreasingAgents)).optional(),
    degreasing_duration_days: recordedMeasurement.optional(),
    whitening_method: list(z.enum(whiteningMethods)).optional(),
    hydrogen_peroxide_percent: recordedMeasurement.optional(),
    whitening_duration_hours: recordedMeasurement.optional(),
    preparation_notes: text.optional(),
  })
  .superRefine((preparation, context) => {
    if (Object.keys(preparation).length === 0) {
      context.addIssue({
        code: "custom",
        message: "Omit preparation instead of writing an empty object",
      });
    }
    for (const [methods, duration, label] of [
      [
        preparation.degreasing_agents,
        preparation.degreasing_duration_days,
        "degreasing",
      ],
      [
        preparation.whitening_method,
        preparation.whitening_duration_hours,
        "whitening",
      ],
    ] as const) {
      if (methods?.includes("none") && methods.length > 1) {
        context.addIssue({
          code: "custom",
          path: [
            label === "degreasing" ? "degreasing_agents" : "whitening_method",
          ],
          message: "'none' cannot be combined with another method",
        });
      }
      if (isNone(methods) && duration) {
        context.addIssue({
          code: "custom",
          path: [
            label === "degreasing"
              ? "degreasing_duration_days"
              : "whitening_duration_hours",
          ],
          message: `A ${label} duration conflicts with method 'none'`,
        });
      }
    }
    if (
      preparation.hydrogen_peroxide_percent &&
      preparation.whitening_method &&
      !preparation.whitening_method.includes("hydrogen_peroxide")
    ) {
      context.addIssue({
        code: "custom",
        path: ["hydrogen_peroxide_percent"],
        message:
          "A hydrogen peroxide percentage needs hydrogen_peroxide in whitening_method",
      });
    }
  });

function excluding<const T extends readonly string[], const D extends string>(
  values: T,
  missing: D,
) {
  return values.filter((value) => value !== missing) as Exclude<T[number], D>[];
}

export const taxonSourceSchema = z.strictObject({
  schema_version: z.literal(recordSchemaVersion),
  taxon_id: text,
  slug: text,
  scientific_name: text,
  taxon_rank: z.enum(taxonRanks),
  identification_qualifier: z.enum(identificationQualifiers),
  taxonomic_status: z.enum(["accepted", "synonym", "unresolved"]).optional(),
  english_name: text.optional(),
  danish_name: text.optional(),
  aliases: list(listItem).optional(),
  class_name: text,
  class_slug: text,
  order_name: text.optional(),
  order_slug: text.optional(),
  family_name: text.optional(),
  family_slug: text.optional(),
  genus_name: text.optional(),
  genus_slug: text.optional(),
  gbif_taxon_key: z.number().optional(),
  col_taxon_id: text.optional(),
  taxonomy_checked_on: isoDate.optional(),
  taxonomy_snapshot_id: text.optional(),
  default_specimen_id: text,
  previous_slugs: list(listItem).optional(),
  publication_status: z.enum(publicationStatuses),
  published_on: isoDate.optional(),
  updated_on: isoDate.optional(),
});

export const specimenSourceSchema = z.strictObject({
  schema_version: z.literal(recordSchemaVersion),
  specimen_id: text,
  taxon_id: text,
  species_name: text,
  specimen_id_raw: text.optional(),
  record_source: z.enum(recordSources),
  submission_id: text.optional(),
  previous_taxon_ids: list(z.string().regex(/^TAX-\d{4,}$/)).optional(),
  correction_ids: list(z.string().regex(submissionIdPattern)).optional(),
  publication_status: z.enum(publicationStatuses),
  is_type_or_reference_specimen: z.literal(true).optional(),
  identification_confidence: z
    .enum(excluding(identificationConfidences, "unassessed"))
    .optional(),
  identified_by: z.enum(identifiers),
  condition: z
    .enum(["excellent", "good", "fair", "poor", "fragmentary"])
    .optional(),
  condition_description: text.optional(),
  sex: z.enum(["female", "male", "intersex", "unknown"]).optional(),
  age_class: z
    .enum([
      "neonate",
      "juvenile",
      "subadult",
      "young_adult",
      "adult",
      "old_adult",
      "indeterminate",
    ])
    .optional(),
  age_detail: text.optional(),
  pathology_status: z.enum(["yes", "no"]).optional(),
  pathology_description: text.optional(),
  trauma_status: z.enum(["yes", "no"]).optional(),
  trauma_description: text.optional(),
  missing_teeth_count: z.number().optional(),
  skeleton_completeness: z.enum(["full", "partial", "none"]).optional(),
  acquisition_source: z
    .enum(excluding(acquisitionSources, "unknown"))
    .optional(),
  acquisition_date: partialDate.optional(),
  location_label: text.optional(),
  country_code: text.optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  coordinate_precision: z.enum(["exact", "approximate"]).optional(),
  coordinate_uncertainty_m: z.number().optional(),
  coordinate_generalization: z.enum(coordinateGeneralizations).optional(),
  collector_credit: text.optional(),
  contributor_credit: text.optional(),
  owner_credit: text,
  collection_history: text.optional(),
  preparation: preparationSchema.optional(),
  photographed_on: partialDate.optional(),
  uploaded_on: isoDate.optional(),
  measurements: measurementsSchema.optional(),
  specimen_credit: text,
  data_rights: z.enum(rightsStates),
  media_credit: text,
  media_rights: z.enum(rightsStates),
  public_notes: text.optional(),
  source_references: list(listItem).optional(),
});

export type TaxonSource = z.infer<typeof taxonSourceSchema>;
export type SpecimenSource = z.infer<typeof specimenSourceSchema>;
type PreparationSource = NonNullable<SpecimenSource["preparation"]>;
type MeasurementSource = z.infer<typeof recordedMeasurement>;

/** The measurement profile that decides which omitted measurements are not applicable. */
export function profileForTaxonSource(
  taxon: Pick<TaxonSource, "class_slug" | "class_name"> | undefined,
): MeasurementProfile | null {
  return taxon
    ? resolveMeasurementProfile(taxon.class_slug, taxon.class_name)
    : null;
}

export function taxonSourceToRaw(source: TaxonSource): RawTaxon {
  return {
    taxon_id: source.taxon_id,
    slug: source.slug,
    scientific_name: source.scientific_name,
    taxon_rank: source.taxon_rank,
    identification_qualifier: source.identification_qualifier,
    taxonomic_status: source.taxonomic_status ?? "not_checked",
    english_name: source.english_name ?? "",
    danish_name: source.danish_name ?? "",
    aliases: joinList(source.aliases),
    class_name: source.class_name,
    class_slug: source.class_slug,
    order_name: source.order_name ?? "",
    order_slug: source.order_slug ?? "",
    family_name: source.family_name ?? "",
    family_slug: source.family_slug ?? "",
    genus_name: source.genus_name ?? "",
    genus_slug: source.genus_slug ?? "",
    gbif_taxon_key: numberCell(source.gbif_taxon_key),
    col_taxon_id: source.col_taxon_id ?? "",
    taxonomy_checked_on: source.taxonomy_checked_on ?? "",
    taxonomy_snapshot_id: source.taxonomy_snapshot_id ?? "",
    default_specimen_id: source.default_specimen_id,
    previous_slugs: joinList(source.previous_slugs),
    publication_status: source.publication_status,
    published_on: source.published_on ?? "",
    updated_on: source.updated_on ?? "",
  };
}

/**
 * Converts a specimen source to the flat field map. `profile` is the linked
 * taxon's measurement profile; `null` (an unknown taxon) leaves every omitted
 * measurement `not_recorded` so the compiler reports only the missing link.
 */
export function specimenSourceToRaw(
  source: SpecimenSource,
  profile: MeasurementProfile | null,
): RawSpecimen {
  const preparation = source.preparation ?? {};
  const raw: Record<string, string> = {
    specimen_id: source.specimen_id,
    taxon_id: source.taxon_id,
    species_name: source.species_name,
    specimen_id_raw: source.specimen_id_raw ?? "",
    record_source: source.record_source,
    submission_id: source.submission_id ?? "",
    previous_taxon_ids: joinList(source.previous_taxon_ids),
    correction_ids: joinList(source.correction_ids),
    publication_status: source.publication_status,
    is_type_or_reference_specimen: source.is_type_or_reference_specimen
      ? "true"
      : "false",
    identification_confidence: source.identification_confidence ?? "unassessed",
    identified_by: source.identified_by,
    condition: source.condition ?? "not_recorded",
    condition_description: source.condition_description ?? "",
    sex: source.sex ?? "not_recorded",
    age_class: source.age_class ?? "not_recorded",
    age_detail: source.age_detail ?? "",
    pathology_status: source.pathology_status ?? "not_recorded",
    pathology_description: source.pathology_description ?? "",
    trauma_status: source.trauma_status ?? "not_recorded",
    trauma_description: source.trauma_description ?? "",
    missing_teeth_count: numberCell(source.missing_teeth_count),
    skeleton_completeness: source.skeleton_completeness ?? "not_recorded",
    acquisition_source: source.acquisition_source ?? "unknown",
    acquisition_date: source.acquisition_date ?? "",
    acquisition_date_precision: datePrecision(source.acquisition_date),
    location_label: source.location_label ?? "",
    country_code: source.country_code ?? "",
    latitude: numberCell(source.latitude),
    longitude: numberCell(source.longitude),
    coordinate_precision: source.coordinate_precision ?? "unknown",
    coordinate_uncertainty_m: numberCell(source.coordinate_uncertainty_m),
    coordinate_generalization: source.coordinate_generalization ?? "",
    collector_credit: source.collector_credit ?? "",
    contributor_credit: source.contributor_credit ?? "",
    owner_credit: source.owner_credit,
    collection_history: source.collection_history ?? "",
    defleshing_method: joinList(preparation.defleshing_method, "not_recorded"),
    degreasing_agents: joinList(preparation.degreasing_agents, "not_recorded"),
    whitening_method: joinList(preparation.whitening_method, "not_recorded"),
    preparation_notes: preparation.preparation_notes ?? "",
    photographed_on: source.photographed_on ?? "",
    photographed_on_precision: datePrecision(source.photographed_on),
    uploaded_on: source.uploaded_on ?? "",
    specimen_credit: source.specimen_credit,
    data_rights: source.data_rights,
    media_credit: source.media_credit,
    media_rights: source.media_rights,
    public_notes: source.public_notes ?? "",
    source_references: joinList(source.source_references),
  };

  const preparationDefaults = preparationDurationDefaults(preparation);
  for (const [field, missingStatus] of Object.entries(preparationDefaults)) {
    setMeasurement(
      raw,
      field,
      preparation[field as keyof typeof preparationDefaults],
      missingStatus,
    );
  }

  for (const field of measurementFieldNames) {
    const missingStatus =
      profile !== null &&
      !isMeasurementApplicable(measurementFields[field], profile)
        ? "not_applicable"
        : "not_recorded";
    setMeasurement(raw, field, source.measurements?.[field], missingStatus);
  }

  return Object.fromEntries(
    specimenHeaders.map((header) => [header, raw[header] ?? ""]),
  ) as RawSpecimen;
}

/** Inverse of {@link taxonSourceToRaw}; used by migrations and the ingest writer. */
export function rawTaxonToSource(raw: RawTaxon): TaxonSource {
  return taxonSourceSchema.parse(
    compact({
      schema_version: recordSchemaVersion,
      taxon_id: raw.taxon_id,
      slug: raw.slug,
      scientific_name: raw.scientific_name,
      taxon_rank: raw.taxon_rank,
      identification_qualifier: raw.identification_qualifier,
      taxonomic_status:
        raw.taxonomic_status === "not_checked"
          ? undefined
          : raw.taxonomic_status,
      english_name: raw.english_name,
      danish_name: raw.danish_name,
      aliases: splitList(raw.aliases),
      class_name: raw.class_name,
      class_slug: raw.class_slug,
      order_name: raw.order_name,
      order_slug: raw.order_slug,
      family_name: raw.family_name,
      family_slug: raw.family_slug,
      genus_name: raw.genus_name,
      genus_slug: raw.genus_slug,
      gbif_taxon_key: numberValue(raw.gbif_taxon_key),
      col_taxon_id: raw.col_taxon_id,
      taxonomy_checked_on: raw.taxonomy_checked_on,
      taxonomy_snapshot_id: raw.taxonomy_snapshot_id,
      default_specimen_id: raw.default_specimen_id,
      previous_slugs: splitList(raw.previous_slugs),
      publication_status: raw.publication_status,
      published_on: raw.published_on,
      updated_on: raw.updated_on,
    }),
  );
}

/** Inverse of {@link specimenSourceToRaw}. Throws when a value has no source form. */
export function rawSpecimenToSource(
  raw: RawSpecimen,
  profile: MeasurementProfile | null,
): SpecimenSource {
  const measurements: Partial<Record<MeasurementField, MeasurementSource>> = {};
  for (const field of measurementFieldNames) {
    const value = recordedValue(raw, field);
    if (value) measurements[field] = value;
  }
  const preparation = compact({
    defleshing_method: splitList(raw.defleshing_method, "not_recorded"),
    defleshing_duration_days: recordedValue(raw, "defleshing_duration_days"),
    degreasing_agents: splitList(raw.degreasing_agents, "not_recorded"),
    degreasing_duration_days: recordedValue(raw, "degreasing_duration_days"),
    whitening_method: splitList(raw.whitening_method, "not_recorded"),
    hydrogen_peroxide_percent: recordedValue(raw, "hydrogen_peroxide_percent"),
    whitening_duration_hours: recordedValue(raw, "whitening_duration_hours"),
    preparation_notes: raw.preparation_notes,
  });

  const source = specimenSourceSchema.parse(
    compact({
      schema_version: recordSchemaVersion,
      specimen_id: raw.specimen_id,
      taxon_id: raw.taxon_id,
      species_name: raw.species_name,
      specimen_id_raw: raw.specimen_id_raw,
      record_source: raw.record_source,
      submission_id: raw.submission_id,
      previous_taxon_ids: splitList(raw.previous_taxon_ids),
      correction_ids: splitList(raw.correction_ids),
      publication_status: raw.publication_status,
      is_type_or_reference_specimen:
        raw.is_type_or_reference_specimen === "true" ? true : undefined,
      identification_confidence: notDefault(
        raw.identification_confidence,
        "unassessed",
      ),
      identified_by: raw.identified_by,
      condition: notDefault(raw.condition, "not_recorded"),
      condition_description: raw.condition_description,
      sex: notDefault(raw.sex, "not_recorded"),
      age_class: notDefault(raw.age_class, "not_recorded"),
      age_detail: raw.age_detail,
      pathology_status: notDefault(raw.pathology_status, "not_recorded"),
      pathology_description: raw.pathology_description,
      trauma_status: notDefault(raw.trauma_status, "not_recorded"),
      trauma_description: raw.trauma_description,
      missing_teeth_count: numberValue(raw.missing_teeth_count),
      skeleton_completeness: notDefault(
        raw.skeleton_completeness,
        "not_recorded",
      ),
      acquisition_source: notDefault(raw.acquisition_source, "unknown"),
      acquisition_date: raw.acquisition_date,
      location_label: raw.location_label,
      country_code: raw.country_code,
      latitude: numberValue(raw.latitude),
      longitude: numberValue(raw.longitude),
      coordinate_precision: notDefault(raw.coordinate_precision, "unknown"),
      coordinate_uncertainty_m: numberValue(raw.coordinate_uncertainty_m),
      coordinate_generalization: raw.coordinate_generalization,
      collector_credit: raw.collector_credit,
      contributor_credit: raw.contributor_credit,
      owner_credit: raw.owner_credit,
      collection_history: raw.collection_history,
      preparation:
        Object.keys(preparation).length > 0 ? preparation : undefined,
      photographed_on: raw.photographed_on,
      uploaded_on: raw.uploaded_on,
      measurements:
        Object.keys(measurements).length > 0 ? measurements : undefined,
      specimen_credit: raw.specimen_credit,
      data_rights: raw.data_rights,
      media_credit: raw.media_credit,
      media_rights: raw.media_rights,
      public_notes: raw.public_notes,
      source_references: splitList(raw.source_references),
    }),
  );

  const roundTrip = specimenSourceToRaw(source, profile);
  const lost = specimenHeaders.filter(
    (field) => !sameCell(roundTrip[field], raw[field]),
  );
  if (lost.length > 0) {
    throw new Error(
      `${raw.specimen_id} has values without a source form: ${lost
        .map((field) => `${field}=${JSON.stringify(raw[field])}`)
        .join(", ")}`,
    );
  }
  return source;
}

/** Same check for taxa; returns the source or throws when a value would be lost. */
export function rawTaxonToSourceChecked(raw: RawTaxon): TaxonSource {
  const source = rawTaxonToSource(raw);
  const roundTrip = taxonSourceToRaw(source);
  const lost = taxonHeaders.filter(
    (field) => !sameCell(roundTrip[field], raw[field]),
  );
  if (lost.length > 0) {
    throw new Error(
      `${raw.taxon_id} has values without a source form: ${lost.join(", ")}`,
    );
  }
  return source;
}

const taxonKeyOrder = Object.keys(taxonSourceSchema.shape);
const specimenKeyOrder = Object.keys(specimenSourceSchema.shape);

/** Deterministic, Prettier-stable JSON for a taxon source file. */
export function serializeTaxonSource(source: TaxonSource): string {
  return formatCanonicalJson(orderKeys(source, taxonKeyOrder));
}

/**
 * Prettier-stable JSON with a final newline, for any canonical JSON file
 * whose keys are already in their documented order, such as a media
 * declaration written by submission ingest.
 */
export function formatCanonicalJson(value: unknown): string {
  return `${formatJson(value, 0)}\n`;
}

/** Deterministic, Prettier-stable JSON for a specimen source file. */
export function serializeSpecimenSource(source: SpecimenSource): string {
  const ordered = orderKeys(source, specimenKeyOrder) as Record<
    string,
    unknown
  >;
  if (source.preparation) {
    ordered.preparation = orderKeys(source.preparation, [...preparationKeys]);
  }
  if (source.measurements) {
    ordered.measurements = orderKeys(
      source.measurements,
      measurementFieldNames,
    );
  }
  return formatCanonicalJson(ordered);
}

function preparationDurationDefaults(preparation: PreparationSource) {
  const whitening = preparation.whitening_method;
  return {
    defleshing_duration_days: "not_recorded",
    degreasing_duration_days: isNone(preparation.degreasing_agents)
      ? "not_applicable"
      : "not_recorded",
    hydrogen_peroxide_percent:
      whitening && !whitening.includes("hydrogen_peroxide")
        ? "not_applicable"
        : "not_recorded",
    whitening_duration_hours: isNone(whitening)
      ? "not_applicable"
      : "not_recorded",
  } as const;
}

function isNone(methods: readonly string[] | undefined) {
  return methods?.length === 1 && methods[0] === "none";
}

function setMeasurement(
  raw: Record<string, string>,
  field: string,
  value: MeasurementSource | undefined,
  missingStatus: "not_recorded" | "not_applicable",
) {
  raw[field] = value ? String(value.value) : "";
  raw[`${field}_status`] = value ? value.status : missingStatus;
}

function recordedValue(
  raw: RawSpecimen,
  field: string,
): MeasurementSource | undefined {
  const record = raw as unknown as Record<string, string>;
  const status = record[`${field}_status`];
  if (status !== "measured" && status !== "approximate") return undefined;
  return { value: Number(record[field]), status };
}

function datePrecision(value: string | undefined) {
  if (!value) return "unknown";
  if (/^\d{4}$/.test(value)) return "year";
  if (/^\d{4}-\d{2}$/.test(value)) return "month";
  return "day";
}

function joinList(items: readonly string[] | undefined, missing = "") {
  return items ? items.join(";") : missing;
}

function splitList(value: string, missing?: string): string[] | undefined {
  if (!value || value === missing) return undefined;
  return value
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);
}

function numberCell(value: number | undefined) {
  return value === undefined ? "" : String(value);
}

function numberValue(value: string) {
  return value === "" ? undefined : Number(value);
}

function notDefault<T extends string, D extends string>(
  value: T,
  missing: D,
): Exclude<T, D> | undefined {
  return (value as string) === missing ? undefined : (value as Exclude<T, D>);
}

function sameCell(left: string, right: string) {
  if (left === right) return true;
  return left !== "" && right !== "" && Number(left) === Number(right);
}

/** Drops undefined and empty-string values, so omitted fields stay omitted. */
function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, entry]) => entry !== undefined && entry !== "",
    ),
  ) as T;
}

function orderKeys(value: object, order: readonly string[]) {
  const record = value as Record<string, unknown>;
  const ordered: Record<string, unknown> = {};
  for (const key of order) {
    if (record[key] !== undefined) ordered[key] = record[key];
  }
  for (const key of Object.keys(record)) {
    if (!(key in ordered)) {
      throw new Error(`Unexpected source key ${key}`);
    }
  }
  return ordered;
}

const printWidth = 80;

/**
 * Formats JSON the way Prettier does for these record shapes: objects always
 * expanded, arrays of primitives on one line when they fit within 80 columns.
 */
function formatJson(value: unknown, indent: number, prefix = 0): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const inline = `[${value.map((item) => JSON.stringify(item)).join(", ")}]`;
    const primitive = value.every(
      (item) => item === null || typeof item !== "object",
    );
    // `prefix` covers the indentation, key and a possible trailing comma.
    if (primitive && prefix + inline.length <= printWidth) return inline;
    const inner = " ".repeat(indent + 2);
    return `[\n${value
      .map((item) => `${inner}${formatJson(item, indent + 2, indent + 3)}`)
      .join(",\n")}\n${" ".repeat(indent)}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    // Objects of primitives, such as `{ "value": 119, "status": "measured" }`,
    // stay on one line when they fit; Prettier preserves that choice.
    if (
      entries.every(([, entry]) => entry === null || typeof entry !== "object")
    ) {
      const inline = `{ ${entries
        .map(
          ([key, entry]) => `${JSON.stringify(key)}: ${JSON.stringify(entry)}`,
        )
        .join(", ")} }`;
      if (prefix + inline.length <= printWidth) return inline;
    }
    const inner = " ".repeat(indent + 2);
    return `{\n${entries
      .map(([key, entry], index) => {
        const label = `${inner}${JSON.stringify(key)}: `;
        const trailing = index < entries.length - 1 ? 1 : 0;
        return `${label}${formatJson(entry, indent + 2, label.length + trailing)}`;
      })
      .join(",\n")}\n${" ".repeat(indent)}}`;
  }
  return JSON.stringify(value);
}
