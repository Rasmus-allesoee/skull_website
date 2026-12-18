import type { ParsedRow } from "./csv";
import type {
  MediaSource,
  RawSpecimen,
  RawTaxon,
  TaxonomySnapshot,
} from "./schemas";
import type {
  CompiledCollection,
  ComparisonReferenceRecord,
  Diagnostic,
  Measurement,
  MeasurementKey,
  MeasurementStatus,
  MeasurementUnit,
  MediaAsset,
  PartialDate,
  SpecimenRecord,
  TaxonProfile,
  TaxonRecord,
} from "./types";
import {
  canonicalViews,
  isMeasurementApplicable,
  measurementDefinitions,
  resolveMeasurementProfile,
  ValidationError,
} from "./types";
import { generalizedUncertaintyM, submissionIdPattern } from "./vocabulary";

export interface CompilationInput {
  taxa: ParsedRow<RawTaxon>[];
  specimens: ParsedRow<RawSpecimen>[];
  profiles: TaxonProfile[];
  media: MediaAsset[];
  mediaSources: MediaSource[];
  comparisonReferences: ComparisonReferenceRecord[];
  taxonomySnapshots: TaxonomySnapshot[];
}

export interface CompilationResult {
  collection: CompiledCollection;
  warnings: Diagnostic[];
}

const taxonIdPattern = /^TAX-\d{4,}$/;
const specimenIdPattern = /^SPEC-\d{4,}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const taxonSourceDirectory = "content/taxa";
const specimenSourceDirectory = "content/specimens";

export function compileCollection(input: CompilationInput): CompilationResult {
  const diagnostics: Diagnostic[] = [];
  const warnings: Diagnostic[] = [];
  const taxa = input.taxa.map((row) => transformTaxon(row, diagnostics));
  const specimens = input.specimens.map((row) =>
    transformSpecimen(row, diagnostics),
  );
  const taxonSources = new Map(
    input.taxa.map((row) => [row.data.taxon_id, row.source]),
  );
  const specimenSources = new Map(
    input.specimens.map((row) => [row.data.specimen_id, row.source]),
  );

  validateHierarchyConsistency(taxa, taxonSources, diagnostics);

  validateUniqueValues(
    taxa,
    (taxon) => taxon.taxonId,
    taxonSourceDirectory,
    "taxon_id",
    diagnostics,
  );
  validateUniqueValues(
    input.comparisonReferences,
    (reference) => reference.referenceId,
    ".generated/comparison-reference-manifest.json",
    "reference_id",
    diagnostics,
  );
  validateUniqueValues(
    taxa,
    (taxon) => taxon.slug,
    taxonSourceDirectory,
    "slug",
    diagnostics,
  );
  validateUniqueValues(
    specimens,
    (specimen) => specimen.specimenId,
    specimenSourceDirectory,
    "specimen_id",
    diagnostics,
  );
  validateUniqueValues(
    input.specimens.filter((row) => row.data.specimen_id_raw !== ""),
    (row) => `${row.data.species_name}#${row.data.specimen_id_raw}`,
    specimenSourceDirectory,
    "species_name + specimen_id_raw",
    diagnostics,
  );
  validateUniqueValues(
    input.specimens.filter((row) => row.data.submission_id !== ""),
    (row) => row.data.submission_id,
    specimenSourceDirectory,
    "submission_id",
    diagnostics,
  );

  const taxaById = new Map(taxa.map((taxon) => [taxon.taxonId, taxon]));
  const specimensById = new Map(
    specimens.map((specimen) => [specimen.specimenId, specimen]),
  );
  const mediaSourcesBySpecimen = new Map(
    input.mediaSources.map((source) => [source.specimen_id, source]),
  );
  const snapshotsById = new Map(
    input.taxonomySnapshots.map((snapshot) => [snapshot.snapshot_id, snapshot]),
  );

  for (const taxon of taxa) {
    const source = taxonSources.get(taxon.taxonId) ?? taxonSourceDirectory;
    const defaultSpecimen = specimensById.get(taxon.defaultSpecimenId);

    if (taxon.publicationStatus === "published") {
      if (!defaultSpecimen) {
        diagnostics.push({
          source,
          key: taxon.taxonId,
          field: "default_specimen_id",
          value: taxon.defaultSpecimenId,
          rule: "Published taxon default specimen does not exist",
          suggestion:
            "Link one existing published specimen from the same taxon.",
        });
      } else if (
        defaultSpecimen.taxonId !== taxon.taxonId ||
        defaultSpecimen.publicationStatus !== "published"
      ) {
        diagnostics.push({
          source,
          key: taxon.taxonId,
          field: "default_specimen_id",
          value: taxon.defaultSpecimenId,
          rule: "Published taxon default must be a published specimen linked back to the same taxon",
          suggestion:
            "Correct the taxon link or select a valid published default.",
        });
      }

      if (!taxon.taxonomySnapshotId) {
        diagnostics.push({
          source,
          key: taxon.taxonId,
          field: "taxonomy_snapshot_id",
          rule: "Published taxon has no reviewed taxonomy snapshot",
          suggestion: "Run taxonomy:refresh and accept the reviewed snapshot.",
        });
      } else {
        validateTaxonomySnapshot(
          taxon,
          snapshotsById.get(taxon.taxonomySnapshotId),
          diagnostics,
        );
      }
    }
  }

  const usedSubmissions = new Set(specimens.map((s) => s.submissionId));
  for (const specimen of specimens) {
    const source =
      specimenSources.get(specimen.specimenId) ?? specimenSourceDirectory;
    const seen = new Set([specimen.taxonId]);
    for (const id of specimen.previousTaxonIds ?? []) {
      const previous = taxaById.get(id);
      if (
        !previous ||
        !["published", "archived"].includes(previous.publicationStatus) ||
        seen.has(id)
      ) {
        diagnostics.push({
          source,
          key: specimen.specimenId,
          field: "previous_taxon_ids",
          value: id,
          rule: "Invalid former specimen taxon",
          suggestion:
            "Use each former published or archived taxon once and omit the current taxon.",
        });
      }
      seen.add(id);
    }
    for (const id of specimen.correctionIds ?? []) {
      if (!submissionIdPattern.test(id) || usedSubmissions.has(id))
        diagnostics.push({
          source,
          key: specimen.specimenId,
          field: "correction_ids",
          value: id,
          rule: "Invalid or reused correction ID",
          suggestion:
            "Use a distinct reviewed submission ID for each correction.",
        });
      usedSubmissions.add(id);
    }
    const taxon = taxaById.get(specimen.taxonId);
    if (!taxon) {
      diagnostics.push({
        source,
        key: specimen.specimenId,
        field: "taxon_id",
        value: specimen.taxonId,
        rule: "Specimen links to a missing taxon",
        suggestion: "Use an existing stable taxon ID.",
      });
      continue;
    }

    const sourceRow = input.specimens.find(
      (row) => row.data.specimen_id === specimen.specimenId,
    );
    if (sourceRow) {
      const expectedSpeciesName = crosswalkSpeciesName(
        taxon.scientificName,
        taxon.identificationQualifier,
      );
      if (sourceRow.data.species_name !== expectedSpeciesName) {
        diagnostics.push({
          source,
          key: specimen.specimenId,
          field: "species_name",
          value: sourceRow.data.species_name,
          rule: "Review species name must match the linked canonical taxon identity",
          suggestion: `Use ${expectedSpeciesName}.`,
        });
      }
    }

    if (
      specimen.publicationStatus === "published" &&
      taxon.publicationStatus !== "published"
    ) {
      diagnostics.push({
        source,
        key: specimen.specimenId,
        field: "publication_status",
        rule: "Published specimen links to an unpublished taxon",
        suggestion:
          "Publish the reviewed taxon or keep the specimen in review.",
      });
    }

    validateMeasurementApplicability(specimen, taxon, source, diagnostics);

    const assets = input.media.filter(
      (asset) => asset.specimenId === specimen.specimenId,
    );
    const mediaSource = mediaSourcesBySpecimen.get(specimen.specimenId);
    if (specimen.publicationStatus === "published") {
      const lateralAsset = assets.find((asset) => asset.view === "lateral");
      if (!lateralAsset) {
        diagnostics.push({
          source,
          key: specimen.specimenId,
          field: "media",
          rule: "Published specimen is missing the required lateral asset",
          suggestion: "Process a canonical lateral PNG into a public WebP.",
        });
      } else if (!lateralAsset.comparisonCalibration) {
        diagnostics.push({
          source: `content/media/${specimen.specimenId}.json`,
          key: specimen.specimenId,
          field: "assets.lateral.comparison_calibration",
          rule: "Published lateral media requires reviewed comparison calibration",
          suggestion:
            "Declare the reviewed maximum-skull-length span for the lateral asset.",
        });
      }
      if (!mediaSource) {
        diagnostics.push({
          source: `content/media/${specimen.specimenId}.json`,
          key: specimen.specimenId,
          rule: "Published specimen is missing curated media metadata",
          suggestion: "Add alt text for every canonical asset.",
        });
      }
    }

    for (const asset of assets) {
      validateComparisonCalibration(asset, specimen, taxon, diagnostics);
    }

    const missingViews = canonicalViews.filter(
      (view) => !assets.some((asset) => asset.view === view),
    );
    if (missingViews.length > 0 && assets.length > 0) {
      warnings.push({
        source,
        key: specimen.specimenId,
        field: "media",
        value: missingViews,
        rule: "Optional canonical views are missing",
        suggestion:
          "Add them when available; the exhibit will show an incomplete state.",
      });
    }
  }

  const currentSlugs = new Set(taxa.map((taxon) => taxon.slug));
  const previousSlugs = new Set<string>();
  for (const taxon of taxa) {
    for (const previousSlug of taxon.previousSlugs) {
      if (currentSlugs.has(previousSlug) || previousSlugs.has(previousSlug)) {
        diagnostics.push({
          source: taxonSources.get(taxon.taxonId) ?? taxonSourceDirectory,
          key: taxon.taxonId,
          field: "previous_slugs",
          value: previousSlug,
          rule: "Previous slug collides with a current or previous slug",
          suggestion: "Use a unique explicit redirect alias.",
        });
      }
      previousSlugs.add(previousSlug);
    }
  }

  for (const profile of input.profiles) {
    if (!taxaById.has(profile.taxonId)) {
      diagnostics.push({
        source: `content/profiles/${profile.taxonId}.mdx`,
        key: profile.taxonId,
        rule: "Profile links to a missing taxon",
        suggestion:
          "Correct the stable taxon ID or remove the orphaned profile.",
      });
    }
  }

  for (const asset of input.media) {
    if (!specimensById.has(asset.specimenId)) {
      diagnostics.push({
        source: asset.publicPath,
        key: asset.specimenId,
        rule: "Media asset links to a missing specimen",
        suggestion:
          "Correct the immutable specimen ID and reprocess the asset.",
      });
    }
  }
  validateUniqueValues(
    input.media,
    (asset) => `${asset.specimenId}:${asset.view}`,
    ".generated/media-manifest.json",
    "specimen_id + view",
    diagnostics,
  );

  if (diagnostics.length > 0) {
    throw new ValidationError("Collection compilation failed", diagnostics);
  }

  return {
    collection: {
      schemaVersion: 8,
      taxa: taxa.sort((a, b) => a.taxonId.localeCompare(b.taxonId)),
      specimens: specimens.sort((a, b) =>
        a.specimenId.localeCompare(b.specimenId),
      ),
      media: [...input.media].sort(
        (a, b) =>
          a.specimenId.localeCompare(b.specimenId) ||
          canonicalViews.indexOf(a.view) - canonicalViews.indexOf(b.view),
      ),
      comparisonReferences: [...input.comparisonReferences].sort((a, b) =>
        a.referenceId.localeCompare(b.referenceId),
      ),
      profiles: [...input.profiles].sort((a, b) =>
        a.taxonId.localeCompare(b.taxonId),
      ),
    },
    warnings,
  };
}

function validateComparisonCalibration(
  asset: MediaAsset,
  specimen: SpecimenRecord,
  taxon: TaxonRecord,
  diagnostics: Diagnostic[],
) {
  const calibration = asset.comparisonCalibration;
  if (!calibration) return;

  const profile = resolveMeasurementProfile(
    taxon.hierarchy.classSlug,
    taxon.hierarchy.className,
  );
  const expectedMeasurement =
    asset.view === "lateral" ||
    asset.view === "dorsal" ||
    asset.view === "ventral"
      ? "skullLength"
      : asset.view === "frontal"
        ? profile === "mammal"
          ? "skullWidth"
          : "craniumWidth"
        : asset.view === "mandible-dorsal"
          ? "mandibleLength"
          : null;
  const source = `content/media/${specimen.specimenId}.json`;

  if (expectedMeasurement === null) {
    diagnostics.push({
      source,
      key: specimen.specimenId,
      field: `assets.${asset.view}.comparison_calibration`,
      rule: "This documentary view is not eligible for comparison calibration",
      suggestion: "Remove the calibration and keep the asset gallery-only.",
    });
    return;
  }

  if (calibration.measurementKey !== expectedMeasurement) {
    diagnostics.push({
      source,
      key: specimen.specimenId,
      field: `assets.${asset.view}.comparison_calibration.measurement`,
      value: calibration.measurementKey,
      rule: `Comparison calibration must use ${expectedMeasurement} for ${asset.view}`,
      suggestion: "Use the view-specific reviewed measurement basis.",
    });
  }

  if (
    asset.view === "mandible-dorsal" &&
    calibration.span.kind !== "landmark-span"
  ) {
    diagnostics.push({
      source,
      key: specimen.specimenId,
      field: `assets.${asset.view}.comparison_calibration.span`,
      value: calibration.span.kind,
      rule: "Mandible comparison calibration requires a diagonal landmark span",
      suggestion:
        "Declare normalized endpoints from the anterior symphysis to one posterior condyle.",
    });
  }

  const measurement = specimen.measurements[calibration.measurementKey];
  if (
    (measurement.status !== "measured" &&
      measurement.status !== "approximate") ||
    measurement.value === null ||
    measurement.value <= 0
  ) {
    diagnostics.push({
      source,
      key: specimen.specimenId,
      field: `measurements.${calibration.measurementKey}`,
      value: measurement.status,
      rule: "Comparison calibration requires a positive recorded measurement",
      suggestion:
        "Record the reviewed measurement or remove this view's comparison calibration.",
    });
  }
}

export function transformTaxon(
  row: ParsedRow<RawTaxon>,
  diagnostics: Diagnostic[],
): TaxonRecord {
  const raw = row.data;
  validatePattern(raw.taxon_id, taxonIdPattern, row, "taxon_id", diagnostics);
  validatePattern(raw.slug, slugPattern, row, "slug", diagnostics);
  validatePattern(raw.class_slug, slugPattern, row, "class_slug", diagnostics);
  const familyLevel = raw.taxon_rank === "family";
  if (!familyLevel || raw.genus_slug) {
    validatePattern(
      raw.genus_slug,
      slugPattern,
      row,
      "genus_slug",
      diagnostics,
    );
  }
  validatePairedFields(
    raw.order_name,
    raw.order_slug,
    row,
    "order",
    diagnostics,
  );
  validatePairedFields(
    raw.family_name,
    raw.family_slug,
    row,
    "family",
    diagnostics,
  );
  if (raw.order_slug) {
    validatePattern(
      raw.order_slug,
      slugPattern,
      row,
      "order_slug",
      diagnostics,
    );
  }
  if (raw.family_slug) {
    validatePattern(
      raw.family_slug,
      slugPattern,
      row,
      "family_slug",
      diagnostics,
    );
  }

  for (const field of [
    "taxon_id",
    "slug",
    "scientific_name",
    "class_name",
    "class_slug",
    "default_specimen_id",
  ] as const) {
    requireValue(raw[field], row, field, diagnostics);
  }
  if (familyLevel) {
    validateFamilyLevelTaxon(raw, row, diagnostics);
  } else {
    requireValue(raw.genus_name, row, "genus_name", diagnostics);
    requireValue(raw.genus_slug, row, "genus_slug", diagnostics);
  }
  validatePattern(
    raw.default_specimen_id,
    specimenIdPattern,
    row,
    "default_specimen_id",
    diagnostics,
  );

  if (raw.identification_qualifier === "indet" && !familyLevel) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.taxon_id,
      field: "identification_qualifier",
      value: raw.identification_qualifier,
      rule: "Only family-level exhibit taxa use the 'indet' qualifier",
      suggestion:
        "Use taxon_rank family, or a genus- or species-level qualifier.",
    });
  }

  if (raw.taxon_rank === "genus" && raw.identification_qualifier !== "sp") {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.taxon_id,
      field: "identification_qualifier",
      value: raw.identification_qualifier,
      rule: "Genus-level exhibit taxa must use the 'sp' qualifier",
      suggestion: "Use sp or provide a supported species-level identification.",
    });
  }

  if (raw.taxonomic_status !== "not_checked") {
    requireIsoDate(
      raw.taxonomy_checked_on,
      row,
      "taxonomy_checked_on",
      diagnostics,
    );
    requireValue(
      raw.taxonomy_snapshot_id,
      row,
      "taxonomy_snapshot_id",
      diagnostics,
    );
  }

  const gbifTaxonKey = parseOptionalNumber(
    raw.gbif_taxon_key,
    row,
    "gbif_taxon_key",
    diagnostics,
    { integer: true, positive: true },
  );
  const publishedOn = parseOptionalIsoDate(
    raw.published_on,
    row,
    "published_on",
    diagnostics,
  );
  const updatedOn = parseOptionalIsoDate(
    raw.updated_on,
    row,
    "updated_on",
    diagnostics,
  );
  validatePublicText(raw.english_name, row, "english_name", diagnostics);
  validatePublicText(raw.danish_name, row, "danish_name", diagnostics);

  return {
    taxonId: raw.taxon_id,
    slug: raw.slug,
    scientificName: raw.scientific_name,
    rank: raw.taxon_rank,
    identificationQualifier: raw.identification_qualifier,
    taxonomicStatus: raw.taxonomic_status,
    names: {
      english: nullable(raw.english_name),
      danish: nullable(raw.danish_name),
      aliases: parseList(raw.aliases),
    },
    hierarchy: {
      className: raw.class_name,
      classSlug: raw.class_slug,
      orderName: nullable(raw.order_name),
      orderSlug: nullable(raw.order_slug),
      familyName: nullable(raw.family_name),
      familySlug: nullable(raw.family_slug),
      genusName: nullable(raw.genus_name),
      genusSlug: nullable(raw.genus_slug),
    },
    externalIds: {
      gbifTaxonKey,
      catalogueOfLifeTaxonId: nullable(raw.col_taxon_id),
    },
    taxonomyCheckedOn: nullable(raw.taxonomy_checked_on),
    taxonomySnapshotId: nullable(raw.taxonomy_snapshot_id),
    defaultSpecimenId: raw.default_specimen_id,
    previousSlugs: parseList(raw.previous_slugs),
    publicationStatus: raw.publication_status,
    publishedOn,
    updatedOn,
  };
}

export function transformSpecimen(
  row: ParsedRow<RawSpecimen>,
  diagnostics: Diagnostic[],
): SpecimenRecord {
  const raw = row.data;
  validatePattern(
    raw.specimen_id,
    specimenIdPattern,
    row,
    "specimen_id",
    diagnostics,
  );
  validatePattern(raw.taxon_id, taxonIdPattern, row, "taxon_id", diagnostics);

  for (const field of [
    "specimen_id",
    "taxon_id",
    "species_name",
    "owner_credit",
    "specimen_credit",
    "media_credit",
  ] as const) {
    requireValue(raw[field], row, field, diagnostics);
  }
  validateRecordSource(raw, row, diagnostics);

  for (const field of [
    "condition_description",
    "age_detail",
    "pathology_description",
    "trauma_description",
    "location_label",
    "collector_credit",
    "contributor_credit",
    "owner_credit",
    "collection_history",
    "preparation_notes",
    "specimen_credit",
    "media_credit",
    "public_notes",
  ] as const) {
    validatePublicText(raw[field], row, field, diagnostics);
  }

  validateObservation(
    raw.pathology_status,
    raw.pathology_description,
    row,
    "pathology",
    diagnostics,
  );
  validateObservation(
    raw.trauma_status,
    raw.trauma_description,
    row,
    "trauma",
    diagnostics,
  );

  const latitude = parseOptionalNumber(
    raw.latitude,
    row,
    "latitude",
    diagnostics,
  );
  const longitude = parseOptionalNumber(
    raw.longitude,
    row,
    "longitude",
    diagnostics,
  );
  const uncertaintyM = parseOptionalNumber(
    raw.coordinate_uncertainty_m,
    row,
    "coordinate_uncertainty_m",
    diagnostics,
    { nonNegative: true },
  );
  validateCoordinates(raw, latitude, longitude, uncertaintyM, row, diagnostics);

  if (raw.country_code && !/^[A-Z]{2}$/.test(raw.country_code)) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field: "country_code",
      value: raw.country_code,
      rule: "Country code must be blank or ISO 3166-1 alpha-2 uppercase",
      suggestion: "Use a two-letter code such as DK.",
    });
  }

  const acquisitionDate = parsePartialDate(
    raw.acquisition_date,
    raw.acquisition_date_precision,
    row,
    "acquisition_date",
    diagnostics,
  );
  const photographedOn = parsePartialDate(
    raw.photographed_on,
    raw.photographed_on_precision,
    row,
    "photographed_on",
    diagnostics,
  );
  const uploadedOn = parseOptionalIsoDate(
    raw.uploaded_on,
    row,
    "uploaded_on",
    diagnostics,
  );

  const measurements: Record<MeasurementKey, Measurement> = {
    bodyMass: parseMeasurement(
      raw.body_mass_g,
      raw.body_mass_g_status,
      "g",
      row,
      "body_mass_g",
      diagnostics,
    ),
    skullLength: parseMeasurement(
      raw.skull_length_mm,
      raw.skull_length_mm_status,
      "mm",
      row,
      "skull_length_mm",
      diagnostics,
    ),
    condylobasalLength: parseMeasurement(
      raw.condylobasal_length_mm,
      raw.condylobasal_length_mm_status,
      "mm",
      row,
      "condylobasal_length_mm",
      diagnostics,
    ),
    skullWidth: parseMeasurement(
      raw.skull_width_mm,
      raw.skull_width_mm_status,
      "mm",
      row,
      "skull_width_mm",
      diagnostics,
    ),
    skullHeight: parseMeasurement(
      raw.skull_height_mm,
      raw.skull_height_mm_status,
      "mm",
      row,
      "skull_height_mm",
      diagnostics,
    ),
    skullMass: parseMeasurement(
      raw.skull_mass_g,
      raw.skull_mass_g_status,
      "g",
      row,
      "skull_mass_g",
      diagnostics,
    ),
    craniumWidth: parseMeasurement(
      raw.cranium_width_mm,
      raw.cranium_width_mm_status,
      "mm",
      row,
      "cranium_width_mm",
      diagnostics,
    ),
    craniumHeight: parseMeasurement(
      raw.cranium_height_mm,
      raw.cranium_height_mm_status,
      "mm",
      row,
      "cranium_height_mm",
      diagnostics,
    ),
    rostrumWidth: parseMeasurement(
      raw.rostrum_width_mm,
      raw.rostrum_width_mm_status,
      "mm",
      row,
      "rostrum_width_mm",
      diagnostics,
    ),
    interorbitalWidth: parseMeasurement(
      raw.interorbital_width_mm,
      raw.interorbital_width_mm_status,
      "mm",
      row,
      "interorbital_width_mm",
      diagnostics,
    ),
    postorbitalWidth: parseMeasurement(
      raw.postorbital_width_mm,
      raw.postorbital_width_mm_status,
      "mm",
      row,
      "postorbital_width_mm",
      diagnostics,
    ),
    orbitalWidth: parseMeasurement(
      raw.orbital_width_mm,
      raw.orbital_width_mm_status,
      "mm",
      row,
      "orbital_width_mm",
      diagnostics,
    ),
    billLength: parseMeasurement(
      raw.bill_length_mm,
      raw.bill_length_mm_status,
      "mm",
      row,
      "bill_length_mm",
      diagnostics,
    ),
    billWidth: parseMeasurement(
      raw.bill_width_mm,
      raw.bill_width_mm_status,
      "mm",
      row,
      "bill_width_mm",
      diagnostics,
    ),
    billHeight: parseMeasurement(
      raw.bill_height_mm,
      raw.bill_height_mm_status,
      "mm",
      row,
      "bill_height_mm",
      diagnostics,
    ),
    mandibleLength: parseMeasurement(
      raw.mandible_length_mm,
      raw.mandible_length_mm_status,
      "mm",
      row,
      "mandible_length_mm",
      diagnostics,
    ),
    maxillaryToothRowLength: parseMeasurement(
      raw.maxillary_tooth_row_length_mm,
      raw.maxillary_tooth_row_length_mm_status,
      "mm",
      row,
      "maxillary_tooth_row_length_mm",
      diagnostics,
    ),
    mandibularToothRowLength: parseMeasurement(
      raw.mandibular_tooth_row_length_mm,
      raw.mandibular_tooth_row_length_mm_status,
      "mm",
      row,
      "mandibular_tooth_row_length_mm",
      diagnostics,
    ),
    mandibleRamusHeight: parseMeasurement(
      raw.mandible_ramus_height_mm,
      raw.mandible_ramus_height_mm_status,
      "mm",
      row,
      "mandible_ramus_height_mm",
      diagnostics,
    ),
    mandibleBodyHeight: parseMeasurement(
      raw.mandible_body_height_mm,
      raw.mandible_body_height_mm_status,
      "mm",
      row,
      "mandible_body_height_mm",
      diagnostics,
    ),
    maxillaryCanineLength: parseMeasurement(
      raw.maxillary_canine_length_mm,
      raw.maxillary_canine_length_mm_status,
      "mm",
      row,
      "maxillary_canine_length_mm",
      diagnostics,
    ),
    mandibularCanineLength: parseMeasurement(
      raw.mandibular_canine_length_mm,
      raw.mandibular_canine_length_mm_status,
      "mm",
      row,
      "mandibular_canine_length_mm",
      diagnostics,
    ),
  };

  const defleshingMethods = parseControlledList(
    raw.defleshing_method,
    [
      "maceration",
      "dermestid_beetles",
      "burial",
      "simmering",
      "manual",
      "natural",
      "other",
      "not_recorded",
    ],
    row,
    "defleshing_method",
    diagnostics,
  );
  const degreasingAgents = parseControlledList(
    raw.degreasing_agents,
    ["dish_soap", "ammonia", "acetone", "other", "none", "not_recorded"],
    row,
    "degreasing_agents",
    diagnostics,
  );
  const whiteningMethods = parseControlledList(
    raw.whitening_method,
    ["hydrogen_peroxide", "none", "other", "not_recorded"],
    row,
    "whitening_method",
    diagnostics,
  );

  return {
    specimenId: raw.specimen_id,
    taxonId: raw.taxon_id,
    recordSource: raw.record_source,
    submissionId: nullable(raw.submission_id),
    ...(raw.previous_taxon_ids && {
      previousTaxonIds: parseList(raw.previous_taxon_ids),
    }),
    ...(raw.correction_ids && { correctionIds: parseList(raw.correction_ids) }),
    publicationStatus: raw.publication_status,
    isTypeOrReferenceSpecimen: raw.is_type_or_reference_specimen === "true",
    identification: {
      confidence: raw.identification_confidence,
      identifiedBy: raw.identified_by,
    },
    condition: raw.condition,
    conditionDescription: nullable(raw.condition_description),
    sex: raw.sex,
    ageClass: raw.age_class,
    ageDetail: nullable(raw.age_detail),
    pathology: {
      status: raw.pathology_status,
      description: nullable(raw.pathology_description),
    },
    trauma: {
      status: raw.trauma_status,
      description: nullable(raw.trauma_description),
    },
    missingTeethCount: parseOptionalNumber(
      raw.missing_teeth_count,
      row,
      "missing_teeth_count",
      diagnostics,
      { integer: true, nonNegative: true },
    ),
    skeletonCompleteness: raw.skeleton_completeness,
    acquisitionSource: raw.acquisition_source,
    acquisitionDate,
    location: {
      label: nullable(raw.location_label),
      countryCode: nullable(raw.country_code),
      latitude,
      longitude,
      precision: raw.coordinate_precision,
      uncertaintyM,
      generalization: raw.coordinate_generalization || null,
    },
    collectorCredit: nullable(raw.collector_credit),
    contributorCredit: nullable(raw.contributor_credit),
    ownerCredit: raw.owner_credit,
    collectionHistory: nullable(raw.collection_history),
    preparation: {
      defleshing: {
        method: defleshingMethods,
        duration: parseMeasurement(
          raw.defleshing_duration_days,
          raw.defleshing_duration_days_status,
          "days",
          row,
          "defleshing_duration_days",
          diagnostics,
        ),
      },
      degreasing: {
        method: degreasingAgents,
        duration: parseMeasurement(
          raw.degreasing_duration_days,
          raw.degreasing_duration_days_status,
          "days",
          row,
          "degreasing_duration_days",
          diagnostics,
        ),
      },
      whitening: {
        method: whiteningMethods,
        duration: parseMeasurement(
          raw.whitening_duration_hours,
          raw.whitening_duration_hours_status,
          "hours",
          row,
          "whitening_duration_hours",
          diagnostics,
        ),
        hydrogenPeroxidePercent: parseMeasurement(
          raw.hydrogen_peroxide_percent,
          raw.hydrogen_peroxide_percent_status,
          "percent",
          row,
          "hydrogen_peroxide_percent",
          diagnostics,
        ),
      },
      notes: nullable(raw.preparation_notes),
    },
    photographedOn,
    uploadedOn,
    measurements,
    rights: {
      specimenCredit: raw.specimen_credit,
      dataRights: raw.data_rights,
      mediaCredit: raw.media_credit,
      mediaRights: raw.media_rights,
    },
    publicNotes: nullable(raw.public_notes),
    sourceReferences: parseList(raw.source_references),
  };
}

/**
 * A family-level exhibit taxon is an identification to family only, written
 * "Laridae, genus undetermined" (plan section 7.3). It has no genus, names the
 * family as its scientific name, and uses the reserved slug `{family}-indet`,
 * so each family has at most one such taxon.
 */
function validateFamilyLevelTaxon(
  raw: RawTaxon,
  row: ParsedRow<RawTaxon>,
  diagnostics: Diagnostic[],
) {
  const issue = (
    field: string,
    value: unknown,
    rule: string,
    suggestion: string,
  ) =>
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.taxon_id,
      field,
      value,
      rule,
      suggestion,
    });

  if (raw.identification_qualifier !== "indet") {
    issue(
      "identification_qualifier",
      raw.identification_qualifier,
      "Family-level exhibit taxa must use the 'indet' qualifier",
      "Use indet, or record the genus and a genus-level taxon.",
    );
  }
  if (raw.genus_name || raw.genus_slug) {
    issue(
      "genus_name/genus_slug",
      { name: raw.genus_name, slug: raw.genus_slug },
      "A family-level taxon has no genus",
      "Remove the genus fields, or use taxon_rank genus with qualifier sp.",
    );
  }
  if (!raw.family_name || !raw.family_slug) {
    issue(
      "family_name/family_slug",
      { name: raw.family_name, slug: raw.family_slug },
      "A family-level taxon requires its family name and slug",
      "Record the reviewed family.",
    );
    return;
  }
  if (raw.scientific_name !== raw.family_name) {
    issue(
      "scientific_name",
      raw.scientific_name,
      "A family-level taxon's scientific name must equal its family name",
      `Use ${raw.family_name}.`,
    );
  }
  if (raw.slug !== `${raw.family_slug}-indet`) {
    issue(
      "slug",
      raw.slug,
      "A family-level taxon uses the slug {family_slug}-indet",
      `Use ${raw.family_slug}-indet.`,
    );
  }
}

/**
 * Schema 8 provenance rules. Community records carry their submission ID, a
 * public contributor credit and the contributor licence; collection records
 * keep all rights reserved (plan sections 7.2 and 7.4).
 */
function validateRecordSource(
  raw: RawSpecimen,
  row: ParsedRow<RawSpecimen>,
  diagnostics: Diagnostic[],
) {
  const issue = (
    field: string,
    value: unknown,
    rule: string,
    suggestion: string,
  ) =>
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field,
      value,
      rule,
      suggestion,
    });

  if (raw.submission_id && !submissionIdPattern.test(raw.submission_id)) {
    issue(
      "submission_id",
      raw.submission_id,
      "Submission ID must be SUB- followed by ten Crockford base-32 characters",
      "Copy the ID from the review pull request unchanged.",
    );
  }

  if (raw.record_source === "community") {
    if (!raw.submission_id) {
      issue(
        "submission_id",
        raw.submission_id,
        "A community record requires its submission ID",
        "Record the SUB- identifier of the reviewed submission.",
      );
    }
    if (!raw.contributor_credit) {
      issue(
        "contributor_credit",
        raw.contributor_credit,
        "A community record requires a public contributor credit",
        "Use the credit name the contributor chose.",
      );
    }
    for (const field of ["data_rights", "media_rights"] as const) {
      if (raw[field] !== "contributor_licence_v1") {
        issue(
          field,
          raw[field],
          "A community record must use the contributor licence",
          "Use contributor_licence_v1, the terms the contributor accepted.",
        );
      }
    }
  } else {
    if (raw.contributor_credit) {
      issue(
        "contributor_credit",
        raw.contributor_credit,
        "A collection record has no contributor credit",
        "Credit the collection through owner, specimen and media credits.",
      );
    }
    for (const field of ["data_rights", "media_rights"] as const) {
      if (raw[field] !== "all_rights_reserved") {
        issue(
          field,
          raw[field],
          "A collection record keeps all rights reserved",
          "Use all_rights_reserved for the curator's own specimens.",
        );
      }
    }
  }
}

function validateMeasurementApplicability(
  specimen: SpecimenRecord,
  taxon: TaxonRecord,
  source: string,
  diagnostics: Diagnostic[],
) {
  const profile = resolveMeasurementProfile(
    taxon.hierarchy.classSlug,
    taxon.hierarchy.className,
  );
  for (const key of Object.keys(measurementDefinitions) as MeasurementKey[]) {
    const measurement = specimen.measurements[key];
    const applicable = isMeasurementApplicable(key, profile);
    if (applicable && measurement.status === "not_applicable") {
      diagnostics.push({
        source,
        key: specimen.specimenId,
        field: key,
        value: measurement.status,
        rule: `Measurement is applicable to the ${profile} profile`,
        suggestion:
          "Use measured, approximate, or not_recorded for an applicable field.",
      });
    }
    if (!applicable && measurement.status !== "not_applicable") {
      diagnostics.push({
        source,
        key: specimen.specimenId,
        field: key,
        value: measurement.status,
        rule: `Measurement is not applicable to the ${profile} profile`,
        suggestion:
          "Clear the numeric value and use the explicit not_applicable status.",
      });
    }
  }
}

function validateHierarchyConsistency(
  taxa: TaxonRecord[],
  taxonSources: Map<string, string>,
  diagnostics: Diagnostic[],
) {
  const bySlug = new Map<string, { name: string; parent: string | null }>();
  const byName = new Map<string, string>();
  for (const taxon of taxa) {
    const lineage = [
      ["class", taxon.hierarchy.className, taxon.hierarchy.classSlug],
      ["order", taxon.hierarchy.orderName, taxon.hierarchy.orderSlug],
      ["family", taxon.hierarchy.familyName, taxon.hierarchy.familySlug],
      ["genus", taxon.hierarchy.genusName, taxon.hierarchy.genusSlug],
    ] as const;
    let parent: string | null = null;
    for (const [rank, name, slug] of lineage) {
      if (!name || !slug) continue;
      const slugKey = `${rank}:${slug}`;
      const nameKey = `${rank}:${name.toLocaleLowerCase("en")}`;
      const existingBySlug = bySlug.get(slugKey);
      if (
        existingBySlug &&
        (existingBySlug.name !== name || existingBySlug.parent !== parent)
      ) {
        diagnostics.push({
          source: taxonSources.get(taxon.taxonId) ?? taxonSourceDirectory,
          key: taxon.taxonId,
          field: `${rank}_name/${rank}_slug`,
          value: { name, slug },
          rule: "Taxonomy route slug has inconsistent name or parent hierarchy",
          suggestion:
            "Use one reviewed name, slug, and parent path for every repeated rank.",
        });
      } else {
        bySlug.set(slugKey, { name, parent });
      }
      const existingSlug = byName.get(nameKey);
      if (existingSlug && existingSlug !== slug) {
        diagnostics.push({
          source: taxonSources.get(taxon.taxonId) ?? taxonSourceDirectory,
          key: taxon.taxonId,
          field: `${rank}_slug`,
          value: slug,
          rule: "Taxonomy rank name has inconsistent public slugs",
          suggestion: `Use the existing stable slug ${existingSlug}.`,
        });
      } else {
        byName.set(nameKey, slug);
      }
      parent = slugKey;
    }
  }
}

function validateTaxonomySnapshot(
  taxon: TaxonRecord,
  snapshot: TaxonomySnapshot | undefined,
  diagnostics: Diagnostic[],
) {
  const source = taxon.taxonomySnapshotId
    ? `content/taxonomy/snapshots/${taxon.taxonomySnapshotId}.json`
    : "content/taxonomy/snapshots";
  if (!snapshot) {
    diagnostics.push({
      source,
      key: taxon.taxonId,
      rule: "Referenced taxonomy snapshot does not exist",
      suggestion: "Create the exact snapshot or correct taxonomy_snapshot_id.",
    });
    return;
  }

  const requiresReview =
    classifyTaxonomyMatch(snapshot.match) !== "exact_accepted";
  if (snapshot.review.state !== "accepted") {
    diagnostics.push({
      source,
      key: taxon.taxonId,
      field: "review.state",
      value: snapshot.review.state,
      rule: "Published taxonomy snapshot has not been accepted",
      suggestion:
        "Review the match and record an accepted or rejected decision.",
    });
  }
  if (snapshot.query.taxon_id !== taxon.taxonId) {
    diagnostics.push({
      source,
      key: taxon.taxonId,
      field: "query.taxon_id",
      value: snapshot.query.taxon_id,
      rule: "Taxonomy snapshot belongs to a different local taxon",
      suggestion: "Refresh taxonomy for the correct immutable ID.",
    });
  }
  if (
    snapshot.match.canonical_name !== taxon.scientificName ||
    snapshot.match.class !== taxon.hierarchy.className ||
    snapshot.match.order !== taxon.hierarchy.orderName ||
    snapshot.match.family !== taxon.hierarchy.familyName ||
    snapshot.match.genus !== (taxon.hierarchy.genusName ?? "")
  ) {
    diagnostics.push({
      source,
      key: taxon.taxonId,
      field: "match",
      rule: "Reviewed taxonomy snapshot conflicts with the curated record",
      suggestion:
        "Resolve the hierarchy deliberately; never rewrite it silently.",
    });
  }
  if (requiresReview && !snapshot.review.notes.trim()) {
    diagnostics.push({
      source,
      key: taxon.taxonId,
      field: "review.notes",
      rule: "Non-exact taxonomy outcome needs a documented review rationale",
      suggestion:
        "Record why the fuzzy, synonym, conflict, or rank outcome is accepted.",
    });
  }
}

/**
 * The specimen crosswalk spelling of a taxon (`species_name`): the scientific
 * name, plus ` sp.` for a genus-level and ` indet.` for a family-level taxon.
 */
export function crosswalkSpeciesName(
  scientificName: string,
  qualifier: string,
): string {
  return qualifier === "sp"
    ? `${scientificName} sp.`
    : qualifier === "indet"
      ? `${scientificName} indet.`
      : scientificName;
}

export function classifyTaxonomyMatch(match: {
  match_type: string;
  status: string;
  rank: string;
  confidence: number;
}): "exact_accepted" | "requires_review" {
  return match.match_type === "EXACT" &&
    match.status === "ACCEPTED" &&
    match.rank === "SPECIES" &&
    match.confidence >= 95
    ? "exact_accepted"
    : "requires_review";
}

function parseMeasurement(
  rawValue: string,
  status: MeasurementStatus,
  unit: MeasurementUnit,
  row: ParsedRow<RawSpecimen>,
  field: string,
  diagnostics: Diagnostic[],
): Measurement {
  if (status === "not_recorded" || status === "not_applicable") {
    if (rawValue !== "") {
      diagnostics.push({
        source: row.source,
        row: row.row,
        key: row.data.specimen_id,
        field,
        value: rawValue,
        rule: `${status} measurement must not contain a numeric value`,
        suggestion: "Clear the value or use measured/approximate status.",
      });
    }
    return { status, value: null, unit };
  }

  const value = Number(rawValue);
  if (rawValue === "" || !Number.isFinite(value) || value < 0) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: row.data.specimen_id,
      field,
      value: rawValue,
      rule: `${status} measurement requires a finite non-negative number`,
      suggestion: "Supply a decimal value or use an explicit missing status.",
    });
    return { status, value: 0, unit };
  }

  return { status, value, unit };
}

function parsePartialDate(
  value: string,
  precision: "year" | "month" | "day" | "unknown",
  row: ParsedRow<RawSpecimen>,
  field: string,
  diagnostics: Diagnostic[],
): PartialDate {
  if (precision === "unknown") {
    if (value !== "") {
      diagnostics.push({
        source: row.source,
        row: row.row,
        key: row.data.specimen_id,
        field,
        value,
        rule: "Unknown date precision requires an empty date",
        suggestion: "Clear the date or provide the matching precision.",
      });
    }
    return { value: null, precision };
  }

  const patterns = {
    year: /^\d{4}$/,
    month: /^\d{4}-(0[1-9]|1[0-2])$/,
    day: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
  } as const;
  if (
    !patterns[precision].test(value) ||
    !isRealPartialDate(value, precision)
  ) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: row.data.specimen_id,
      field,
      value,
      rule: `Date does not match real ${precision} precision`,
      suggestion: "Use YYYY, YYYY-MM, YYYY-MM-DD, or blank with unknown.",
    });
  }

  return { value, precision };
}

function isRealPartialDate(value: string, precision: "year" | "month" | "day") {
  if (precision !== "day") return true;
  const [year = 0, month = 0, day = 0] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validateCoordinates(
  raw: RawSpecimen,
  latitude: number | null,
  longitude: number | null,
  uncertaintyM: number | null,
  row: ParsedRow<RawSpecimen>,
  diagnostics: Diagnostic[],
) {
  const hasCoordinates = latitude !== null || longitude !== null;
  if ((latitude === null) !== (longitude === null)) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field: "latitude/longitude",
      rule: "Latitude and longitude must be supplied together",
      suggestion: "Provide both coordinates or clear both.",
    });
  }
  if (latitude !== null && (latitude < -90 || latitude > 90)) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field: "latitude",
      value: latitude,
      rule: "Latitude is outside -90 to 90",
      suggestion: "Correct the WGS84 latitude.",
    });
  }
  if (longitude !== null && (longitude < -180 || longitude > 180)) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field: "longitude",
      value: longitude,
      rule: "Longitude is outside -180 to 180",
      suggestion: "Correct the WGS84 longitude.",
    });
  }
  if (
    raw.coordinate_precision === "unknown" &&
    (hasCoordinates || uncertaintyM)
  ) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field: "coordinate_precision",
      rule: "Unknown coordinate precision cannot publish a point or uncertainty",
      suggestion: "Clear coordinates or choose exact/approximate explicitly.",
    });
  }
  if (raw.coordinate_precision !== "unknown" && !hasCoordinates) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field: "coordinate_precision",
      rule: "Exact or approximate precision requires a coordinate pair",
      suggestion: "Provide reviewed coordinates or use unknown.",
    });
  }
  if (
    raw.coordinate_generalization &&
    (!hasCoordinates ||
      raw.coordinate_precision !== "approximate" ||
      (uncertaintyM ?? 0) < generalizedUncertaintyM)
  ) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      key: raw.specimen_id,
      field: "coordinate_generalization",
      value: raw.coordinate_generalization,
      rule: `A generalized point must be approximate, with an uncertainty radius of at least ${generalizedUncertaintyM} m`,
      suggestion:
        "Keep the generalized point that ingest wrote, or remove the generalization.",
    });
  }
}

function validatePattern<T>(
  value: string,
  pattern: RegExp,
  row: ParsedRow<T>,
  field: string,
  diagnostics: Diagnostic[],
) {
  if (!pattern.test(value)) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field,
      value,
      rule: "Value does not match the stable identifier/slug format",
      suggestion: "Use the documented ASCII ID or lower-case slug format.",
    });
  }
}

function validatePairedFields<T>(
  name: string,
  slug: string,
  row: ParsedRow<T>,
  label: string,
  diagnostics: Diagnostic[],
) {
  if (Boolean(name) !== Boolean(slug)) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field: `${label}_name/${label}_slug`,
      value: { name, slug },
      rule: "Taxonomic rank name and slug must be supplied together",
      suggestion: "Fill both fields or leave both empty.",
    });
  }
}

function requireValue<T>(
  value: string,
  row: ParsedRow<T>,
  field: string,
  diagnostics: Diagnostic[],
) {
  if (!value) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field,
      rule: "Required value is empty",
      suggestion: "Supply the reviewed value before publication.",
    });
  }
}

function requireIsoDate<T>(
  value: string,
  row: ParsedRow<T>,
  field: string,
  diagnostics: Diagnostic[],
) {
  requireValue(value, row, field, diagnostics);
  parseOptionalIsoDate(value, row, field, diagnostics);
}

function parseOptionalIsoDate<T>(
  value: string,
  row: ParsedRow<T>,
  field: string,
  diagnostics: Diagnostic[],
): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isRealPartialDate(value, "day")) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field,
      value,
      rule: "Date must be a real ISO calendar date",
      suggestion: "Use YYYY-MM-DD without inventing missing precision.",
    });
  }
  return value;
}

function parseOptionalNumber<T>(
  value: string,
  row: ParsedRow<T>,
  field: string,
  diagnostics: Diagnostic[],
  options: {
    integer?: boolean;
    positive?: boolean;
    nonNegative?: boolean;
  } = {},
): number | null {
  if (!value) return null;
  const number = Number(value);
  const invalid =
    !Number.isFinite(number) ||
    (options.integer === true && !Number.isInteger(number)) ||
    (options.positive === true && number <= 0) ||
    (options.nonNegative === true && number < 0);
  if (invalid) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field,
      value,
      rule: "Numeric field has an invalid value",
      suggestion: "Use a finite decimal that satisfies the documented range.",
    });
    return null;
  }
  return number;
}

function validateObservation<T>(
  status: "yes" | "no" | "not_recorded",
  description: string,
  row: ParsedRow<T>,
  field: "pathology" | "trauma",
  diagnostics: Diagnostic[],
) {
  if (status === "yes" && description.trim().length === 0) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field: `${field}_description`,
      value: description,
      rule: `A ${field} observation marked yes requires a short public description`,
      suggestion: `Describe the observed ${field} or change ${field}_status to not_recorded.`,
    });
  }

  if (status !== "yes" && description.trim().length > 0) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field: `${field}_description`,
      value: description,
      rule: `A ${field} description conflicts with status ${status}`,
      suggestion: `Clear the description or change ${field}_status to yes.`,
    });
  }
}

function validatePublicText<T>(
  value: string,
  row: ParsedRow<T>,
  field: string,
  diagnostics: Diagnostic[],
) {
  if (
    /^[=+@]/.test(value) ||
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)
  ) {
    diagnostics.push({
      source: row.source,
      row: row.row,
      field,
      value,
      rule: "Public text contains a formula prefix or forbidden control character",
      suggestion: "Replace it with reviewed plain public text.",
    });
  }
}

function parseControlledList<T>(
  value: string,
  allowed: readonly string[],
  row: ParsedRow<T>,
  field: string,
  diagnostics: Diagnostic[],
): string[] {
  const items = parseList(value);
  for (const item of items) {
    if (!allowed.includes(item)) {
      diagnostics.push({
        source: row.source,
        row: row.row,
        field,
        value: item,
        rule: "List contains an unknown controlled value",
        suggestion: `Use one of: ${allowed.join(", ")}.`,
      });
    }
  }
  return items;
}

function validateUniqueValues<T>(
  records: T[],
  getValue: (record: T) => string,
  source: string,
  field: string,
  diagnostics: Diagnostic[],
) {
  const seen = new Set<string>();
  for (const record of records) {
    const value = getValue(record);
    if (seen.has(value)) {
      diagnostics.push({
        source,
        field,
        value,
        rule: "Value must be unique",
        suggestion:
          "Assign a distinct stable value; never reuse an existing ID.",
      });
    }
    seen.add(value);
  }
}

function parseList(value: string): string[] {
  return value
    ? value
        .split(";")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function nullable(value: string): string | null {
  return value || null;
}
