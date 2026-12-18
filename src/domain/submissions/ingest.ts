import { crosswalkSpeciesName } from "@/domain/content/compiler";
import type { MediaSource, TaxonomySnapshot } from "@/domain/content/schemas";
import {
  mediaSourceSchema,
  taxonomySnapshotSchema,
} from "@/domain/content/schemas";
import {
  formatCanonicalJson,
  recordSchemaVersion,
  serializeSpecimenSource,
  serializeTaxonSource,
  specimenSourceSchema,
  taxonSourceSchema,
} from "@/domain/content/sources";
import type {
  MeasurementField,
  SpecimenSource,
  TaxonSource,
} from "@/domain/content/sources";
import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";
import { generalizedUncertaintyM } from "@/domain/content/vocabulary";
import type { TaxonRank } from "@/domain/content/vocabulary";
import { formatScientificIdentification } from "@/domain/content/display";
import { pointPrecisionChoices } from "@/domain/vocabulary/choices";
import { collectionCommonName } from "@/domain/taxonomy/common-names";
import { gbifMatchEndpoint } from "@/domain/taxonomy/gbif";

import type { CountryBorders } from "./borders";
import { correctionBase } from "./correctionBase";
import { factChanges } from "./corrections";
import { generalizePoint } from "./coordinates";
import type { RulesConfig } from "./config";
import {
  collectionTaxaFromSources,
  isThreatened,
  resolveIdentification,
} from "./identification";
import type { ResolvedIdentification } from "./identification";
import { nextStableId, slugify } from "./ids";
import type { ReferenceRanges } from "./plausibility";
import { evaluateSubmission } from "./rules/registry";
import type { Evaluation } from "./rules/registry";
import type { Finding, PublishedPhotoFingerprints } from "./rules/types";
import { proposalSchema } from "./schema";
import type {
  DurationUnit,
  PhotoAnswer,
  Proposal,
  SubmissionAnswers,
  TaxonChoice,
} from "./schema";

/**
 * Pure ingest (submission plan sections 3.1, 4.5 and 8.3): an approved
 * proposal becomes canonical files — the specimen, its media declaration and,
 * for a new taxon, the taxon and its taxonomy snapshot. Package mode and the
 * hosted ingest workflow both call this function, so they produce
 * byte-identical output.
 *
 * Ingest re-runs every rule and refuses a proposal with a blocking finding.
 * It never writes a value the person did not give, apart from the system
 * fields listed in plan section 4.5.
 */

export interface IngestContext {
  /** The ingest date, ISO `YYYY-MM-DD`. */
  today: string;
  config: RulesConfig;
  taxa: readonly TaxonSource[];
  specimens: readonly SpecimenSource[];
  media?: readonly MediaSource[];
  /** IDs held by open ingest branches, so concurrent ingests never collide. */
  reservedIds?: readonly string[];
  ranges?: ReferenceRanges;
  publishedPhotos?: PublishedPhotoFingerprints;
  borders?: CountryBorders;
}

export interface IngestFile {
  /** Repository-relative path, such as `content/specimens/SPEC-0019.json`. */
  path: string;
  contents: string;
  /** Compare before replacing and restore on failed validation. */
  previous?: string;
}

export interface IngestPhoto {
  view: CanonicalView;
  /** The photo's path in the package or storage. */
  file: string;
  sha256: string;
  /** The canonical media name, `{specimen}__{view}`, without extension. */
  target: string;
}

export interface IngestResult {
  specimenId: string;
  taxonId: string;
  newTaxon: boolean;
  /** Sorted by path. */
  files: IngestFile[];
  photos: IngestPhoto[];
  evaluation: Evaluation;
}

export class IngestError extends Error {
  constructor(
    message: string,
    readonly findings: readonly Finding[] = [],
  ) {
    super(message);
    this.name = "IngestError";
  }
}

const classSlugs: Record<string, string> = {
  Mammalia: "mammals",
  Aves: "birds",
};

export function ingestProposal(
  input: Proposal,
  context: IngestContext,
): IngestResult {
  const proposal = proposalSchema.parse(input);
  const { review } = proposal;
  const answers: SubmissionAnswers = review.taxon
    ? {
        ...proposal.answers,
        identification: {
          ...proposal.answers.identification,
          taxon: review.taxon,
        },
      }
    : proposal.answers;

  const target = answers.correction;
  const original = target
    ? context.specimens.find(
        (s) =>
          s.specimen_id === target.specimen_id &&
          s.publication_status === "published",
      )
    : undefined;
  const base = original ? correctionBase(original) : undefined;
  if (
    target &&
    context.specimens.some(
      (s) =>
        s.submission_id === proposal.submission_id ||
        s.correction_ids?.includes(proposal.submission_id),
    )
  )
    throw new IngestError("This submission ID has already been published.");
  const taxa = collectionTaxaFromSources(context.taxa, context.specimens);
  const evaluation = evaluateSubmission(
    {
      answers,
      // Contact details were checked at intake and never reach a proposal.
      mode: "package",
      termsVersion: proposal.terms_version,
    },
    {
      correctionBases: base ? { [base.specimen_id]: base } : undefined,
      config: context.config,
      today: context.today,
      taxa,
      ranges: context.ranges,
      publishedPhotos: context.publishedPhotos,
      borders: context.borders,
    },
    proposal.acknowledgements,
  );
  if (evaluation.blocking.length > 0) {
    throw new IngestError(
      `${proposal.submission_id} has ${evaluation.blocking.length} blocking problem(s): ${evaluation.blocking
        .map((finding) =>
          `${finding.rule} ${finding.field ?? ""} ${finding.message}`.trim(),
        )
        .join("; ")}`,
      evaluation.blocking,
    );
  }

  const choice = answers.identification?.taxon;
  const identification = resolveIdentification(choice, taxa);
  if (
    !choice ||
    !identification ||
    !identification.profile ||
    !identification.rank
  ) {
    throw new IngestError(
      `${proposal.submission_id} has no usable identification.`,
    );
  }
  if (choice.kind === "unmatched") {
    throw new IngestError(
      `${proposal.submission_id}: "${choice.scientific_name}" was not found. Resolve it by setting review.taxon to a collection taxon or a GBIF match.`,
    );
  }
  // A threatened species' community location is published at about 10 km
  // (P7), judged from the Red List category GBIF gave the server, never the
  // browser's (`src/server/submissions/gbifCheck.ts`).
  const community =
    (original?.record_source ?? review.record_source) === "community";
  const point = answers.location?.point;
  if (community && point && review.iucn_category === undefined) {
    throw new IngestError(
      `${proposal.submission_id}: the species' IUCN Red List category has not been checked with GBIF, so its community location cannot be published yet. Publication checks it; in package mode, ingest checks it.`,
    );
  }
  const generalize =
    community &&
    point !== undefined &&
    isThreatened(review.iucn_category ?? null);

  const usedIds = [
    ...context.taxa.map((taxon) => taxon.taxon_id),
    ...context.specimens.map((specimen) => specimen.specimen_id),
    ...(context.reservedIds ?? []),
  ];
  const specimenId = original?.specimen_id ?? nextStableId("SPEC", usedIds);
  const files: IngestFile[] = [];

  let taxon: Pick<
    TaxonSource,
    "taxon_id" | "scientific_name" | "identification_qualifier" | "english_name"
  > & { taxon_rank: TaxonRank };
  let newTaxon = false;
  if (identification.existing) {
    const existing = context.taxa.find(
      (entry) => entry.taxon_id === identification.existing!.taxonId,
    )!;
    if (
      existing.publication_status === "archived" &&
      context.specimens.some((s) =>
        s.previous_taxon_ids?.includes(existing.taxon_id),
      )
    ) {
      files.push(
        taxonEdit(existing, {
          ...existing,
          publication_status: "published",
          default_specimen_id: specimenId,
          updated_on: context.today,
        }),
      );
    } else if (existing.publication_status !== "published") {
      throw new IngestError(
        `${proposal.submission_id}: ${existing.taxon_id} (${existing.scientific_name}) is not published, so a published specimen cannot link to it.`,
      );
    }
    taxon = existing;
  } else {
    if (choice.kind !== "gbif") {
      throw new IngestError(
        `${proposal.submission_id} has no usable identification.`,
      );
    }
    const taxonId = nextStableId("TAX", usedIds);
    const created = buildTaxon(
      choice,
      identification,
      taxonId,
      specimenId,
      proposal,
      context,
    );
    files.push(
      {
        path: `content/taxa/${taxonId}.json`,
        contents: serializeTaxonSource(created),
      },
      {
        path: `content/taxonomy/snapshots/${created.taxonomy_snapshot_id}.json`,
        contents: `${JSON.stringify(buildSnapshot(choice, taxonId, proposal, context), null, 2)}\n`,
      },
    );
    taxon = created;
    newTaxon = true;
  }

  if (original && base) {
    const moved = taxon.taxon_id !== original.taxon_id;
    const previous = context.taxa.find((t) => t.taxon_id === original.taxon_id);
    if (!previous || previous.publication_status !== "published")
      throw new IngestError(
        "The original identification is no longer published.",
      );
    if (moved && previous.class_name !== identification.className)
      throw new IngestError(
        "A change of animal class requires a separate review of measurement and photo calibration.",
      );
    if (moved && previous.default_specimen_id === specimenId) {
      const next = context.specimens
        .filter(
          (s) =>
            s.specimen_id !== specimenId &&
            s.taxon_id === previous.taxon_id &&
            s.publication_status === "published",
        )
        .map((s) => s.specimen_id)
        .sort()[0];
      files.push(
        taxonEdit(previous, {
          ...previous,
          updated_on: context.today,
          ...(next
            ? { default_specimen_id: next }
            : { publication_status: "archived" as const }),
        }),
      );
    }
    const label = moved
      ? (review.replacement_label ?? original.specimen_id_raw)
      : original.specimen_id_raw;
    if (
      label &&
      context.specimens.some(
        (s) =>
          s.taxon_id === taxon.taxon_id &&
          s.specimen_id !== specimenId &&
          s.specimen_id_raw === label,
      )
    )
      throw new IngestError(
        "The destination already uses this local label. Set review.replacement_label before approving.",
      );
    const changes = factChanges(base.answers, answers);
    const changed = (section: string) =>
      changes.some(
        (c) => c.field === section || c.field.startsWith(section + "."),
      );
    const updated = buildSpecimen(
      { ...answers, credit: { name: original.owner_credit } },
      proposal,
      specimenId,
      taxon,
      identification,
      context,
      generalize,
    );
    // Copy only editable facts. Reconstructing the whole record would lose
    // legacy precision, credits, references and the original rights grant.
    const next = { ...original };
    const copy = (...fields: (keyof SpecimenSource)[]) => {
      for (const field of fields) {
        if (updated[field] === undefined) delete next[field];
        else Object.assign(next, { [field]: updated[field] });
      }
    };
    if (moved) {
      copy("taxon_id", "species_name");
      if (label) next.specimen_id_raw = label;
      next.previous_taxon_ids = [
        ...(original.previous_taxon_ids ?? []).filter(
          (id) => id !== taxon.taxon_id,
        ),
        original.taxon_id,
      ];
    }
    if (moved || changed("identification.confidence") || review.confidence) {
      copy("identification_confidence", "identified_by");
    }
    if (changed("biology")) {
      copy(
        "condition",
        "condition_description",
        "age_class",
        "age_detail",
        "pathology_status",
        "pathology_description",
        "trauma_status",
        "trauma_description",
        "missing_teeth_count",
        "skeleton_completeness",
      );
      if (changed("biology.sex")) copy("sex");
    }
    if (changed("preparation")) copy("preparation");
    if (changed("measurements")) copy("measurements");
    if (changed("location"))
      copy(
        "location_label",
        "country_code",
        "acquisition_source",
        "acquisition_date",
        "collection_history",
      );
    if (
      changed("location.point") ||
      (generalize && !original.coordinate_generalization)
    )
      copy(
        "latitude",
        "longitude",
        "coordinate_precision",
        "coordinate_uncertainty_m",
        "coordinate_generalization",
      );
    if (serializeSpecimenSource(next) === serializeSpecimenSource(original))
      throw new IngestError(
        "The proposed answers do not change the published record.",
      );
    next.correction_ids = [
      ...(original.correction_ids ?? []),
      proposal.submission_id,
    ];
    files.push({
      path: `content/specimens/${specimenId}.json`,
      contents: serializeSpecimenSource(specimenSourceSchema.parse(next)),
      previous: serializeSpecimenSource(original),
    });
    const media = context.media?.find((m) => m.specimen_id === specimenId);
    if (!media)
      throw new IngestError(
        "The current media declaration is required for a correction.",
      );
    const assets = media.assets.map((asset) => {
      const result = { ...asset };
      const field = asset.comparison_calibration?.measurement;
      if (field && !next.measurements?.[field])
        delete result.comparison_calibration;
      if (moved) result.alt = photoAlt(asset.view, altName(taxon), specimenId);
      return result;
    });
    const updatedMedia = mediaSourceSchema.parse({ ...media, assets });
    if (formatCanonicalJson(media) !== formatCanonicalJson(updatedMedia))
      files.push({
        path: `content/media/${specimenId}.json`,
        contents: formatCanonicalJson(updatedMedia),
        previous: formatCanonicalJson(media),
      });
    return {
      specimenId,
      taxonId: taxon.taxon_id,
      newTaxon,
      files: files.sort((a, b) => a.path.localeCompare(b.path)),
      photos: [],
      evaluation,
    };
  }

  const specimen = buildSpecimen(
    answers,
    proposal,
    specimenId,
    taxon,
    identification,
    context,
    generalize,
  );
  files.push({
    path: `content/specimens/${specimenId}.json`,
    contents: serializeSpecimenSource(specimen),
  });

  const media = buildMediaDeclaration(
    answers,
    proposal,
    specimen,
    taxon,
    identification,
  );
  files.push({
    path: `content/media/${specimenId}.json`,
    contents: formatCanonicalJson(media),
  });

  const photos: IngestPhoto[] = canonicalViews.flatMap((view) => {
    const photo = answers.photos?.[view];
    return photo
      ? [
          {
            view,
            file: photo.file,
            sha256: photo.sha256,
            target: `${specimenId}__${view}`,
          },
        ]
      : [];
  });

  return {
    specimenId,
    taxonId: taxon.taxon_id,
    newTaxon,
    files: files.sort((left, right) => left.path.localeCompare(right.path)),
    photos,
    evaluation,
  };
}

function taxonEdit(original: TaxonSource, next: TaxonSource): IngestFile {
  return {
    path: `content/taxa/${original.taxon_id}.json`,
    previous: serializeTaxonSource(original),
    contents: serializeTaxonSource(taxonSourceSchema.parse(next)),
  };
}

function buildTaxon(
  choice: Extract<TaxonChoice, { kind: "gbif" }>,
  identification: ResolvedIdentification,
  taxonId: string,
  specimenId: string,
  proposal: Proposal,
  context: IngestContext,
): TaxonSource {
  const { match } = choice;
  const rank = identification.rank!;
  if (match.status !== "ACCEPTED" && match.status !== "DOUBTFUL") {
    throw new IngestError(
      `${proposal.submission_id}: GBIF status ${match.status} for ${match.canonical_name}; a new taxon needs the accepted name.`,
    );
  }

  const lineage = resolveLineage(identification, proposal, context);
  // A reviewer's spelling wins; a contributor's name follows the
  // collection's sentence case.
  const englishName =
    proposal.review.new_taxon?.english_name ??
    collectionCommonName(choice.english_name) ??
    undefined;
  const danishName =
    proposal.review.new_taxon?.danish_name ??
    collectionCommonName(choice.danish_name) ??
    undefined;
  const slug = taxonSlug(
    rank,
    lineage,
    englishName,
    match.canonical_name,
    proposal,
    context,
  );
  const snapshotId = `GBIF-${choice.queried_on}-${taxonId}`;

  return taxonSourceSchema.parse(
    withoutUndefined({
      schema_version: recordSchemaVersion,
      taxon_id: taxonId,
      slug,
      scientific_name: match.canonical_name,
      taxon_rank: rank,
      identification_qualifier:
        rank === "genus" ? "sp" : rank === "family" ? "indet" : "confirmed",
      taxonomic_status: match.status === "ACCEPTED" ? "accepted" : "unresolved",
      english_name: clean(englishName),
      danish_name: clean(danishName),
      class_name: lineage.class.name,
      class_slug: lineage.class.slug,
      order_name: lineage.order?.name,
      order_slug: lineage.order?.slug,
      family_name: lineage.family?.name,
      family_slug: lineage.family?.slug,
      genus_name: rank === "family" ? undefined : lineage.genus?.name,
      genus_slug: rank === "family" ? undefined : lineage.genus?.slug,
      gbif_taxon_key: match.usage_key,
      taxonomy_checked_on: choice.queried_on,
      taxonomy_snapshot_id: snapshotId,
      default_specimen_id: specimenId,
      publication_status: "published",
      published_on: context.today,
      updated_on: context.today,
    }),
  );
}

interface RankName {
  name: string;
  slug: string;
}

/**
 * Class, order, family and genus with their slugs. A rank name the collection
 * already uses keeps its slug and must keep its parent; GBIF placing it
 * elsewhere is a conflict for the curator, never a silent re-parenting.
 */
function resolveLineage(
  identification: ResolvedIdentification,
  proposal: Proposal,
  context: IngestContext,
): {
  class: RankName;
  order: RankName | null;
  family: RankName | null;
  genus: RankName | null;
} {
  const className = identification.className!;
  const ranks = [
    ["order", identification.orderName, "class"],
    ["family", identification.familyName, "order"],
    ["genus", identification.genusName, "family"],
  ] as const;
  const existingClass = context.taxa.find(
    (taxon) => taxon.class_name === className,
  );
  const lineage = {
    class: {
      name: className,
      slug:
        existingClass?.class_slug ??
        classSlugs[className] ??
        slugify(className),
    },
    order: null as RankName | null,
    family: null as RankName | null,
    genus: null as RankName | null,
  };
  const parentName: Record<string, string | null> = { class: className };

  for (const [rank, name] of ranks) {
    if (!name || (rank === "genus" && identification.rank === "family"))
      continue;
    const existing = context.taxa.find(
      (taxon) => taxon[`${rank}_name`] === name,
    );
    if (existing) {
      const parentRank =
        rank === "order" ? "class" : rank === "family" ? "order" : "family";
      const existingParent = existing[`${parentRank}_name`] ?? null;
      const proposedParent = parentName[parentRank] ?? null;
      if (existingParent !== proposedParent) {
        throw new IngestError(
          `${proposal.submission_id}: GBIF places ${rank} ${name} in ${proposedParent ?? "no " + parentRank}, but the collection has it in ${existingParent ?? "no " + parentRank}. Resolve the classification before ingest.`,
        );
      }
    }
    lineage[rank] = { name, slug: existing?.[`${rank}_slug`] ?? slugify(name) };
    parentName[rank] = name;
  }
  return lineage;
}

function taxonSlug(
  rank: TaxonRank,
  lineage: ReturnType<typeof resolveLineage>,
  englishName: string | undefined,
  scientificName: string,
  proposal: Proposal,
  context: IngestContext,
): string {
  const taken = new Set(
    context.taxa.flatMap((taxon) => [
      taxon.slug,
      ...(taxon.previous_slugs ?? []),
    ]),
  );
  const candidates =
    rank === "family"
      ? [`${lineage.family!.slug}-indet`]
      : rank === "genus"
        ? [`${lineage.genus!.slug}-sp`]
        : [
            proposal.review.new_taxon?.slug,
            englishName ? slugify(englishName) : undefined,
            slugify(scientificName),
          ].filter((slug): slug is string => Boolean(slug));
  const slug = candidates.find((candidate) => !taken.has(candidate));
  if (!slug) {
    throw new IngestError(
      `${proposal.submission_id}: every slug candidate (${candidates.join(", ")}) is already used. Set review.new_taxon.slug.`,
    );
  }
  if (
    proposal.review.new_taxon?.slug &&
    slug !== proposal.review.new_taxon.slug
  ) {
    throw new IngestError(
      `${proposal.submission_id}: the reviewed slug ${proposal.review.new_taxon.slug} is already used${rank === "species" || rank === "subspecies" ? "" : ", and genus- and family-level slugs are fixed"}.`,
    );
  }
  return slug;
}

function buildSnapshot(
  choice: Extract<TaxonChoice, { kind: "gbif" }>,
  taxonId: string,
  proposal: Proposal,
  context: IngestContext,
): TaxonomySnapshot {
  const { match } = choice;
  return taxonomySnapshotSchema.parse({
    schema_version: 2,
    snapshot_id: `GBIF-${choice.queried_on}-${taxonId}`,
    provider: "GBIF Species Match API v2",
    endpoint: gbifMatchEndpoint,
    queried_on: choice.queried_on,
    query: {
      taxon_id: taxonId,
      scientific_name: choice.query.scientific_name,
      taxon_rank: choice.query.taxon_rank,
      kingdom: choice.query.kingdom,
      ...(choice.query.class ? { class: choice.query.class } : {}),
    },
    match,
    review: {
      state: "accepted",
      reviewed_on: context.today,
      notes: `Accepted with the review of submission ${proposal.submission_id}: GBIF ${match.match_type} ${match.rank} match at confidence ${match.confidence}${choice.entered_name && choice.entered_name !== match.canonical_name ? `, entered as ${choice.entered_name}` : ""}.`,
    },
  });
}

function buildSpecimen(
  answers: SubmissionAnswers,
  proposal: Proposal,
  specimenId: string,
  taxon: Pick<
    TaxonSource,
    "taxon_id" | "scientific_name" | "identification_qualifier"
  >,
  identification: ResolvedIdentification,
  context: IngestContext,
  /** Publish the point generalized to about 10 km (P7). */
  generalize: boolean,
): SpecimenSource {
  const { review } = proposal;
  const community = review.record_source === "community";
  const credit = clean(answers.credit?.name)!;
  const photographer = clean(answers.credit?.photographer?.name);
  const rights = community ? "contributor_licence_v1" : "all_rights_reserved";
  const biology = answers.biology ?? {};
  const location = answers.location ?? {};
  const point = location.point;
  const precision = point
    ? pointPrecisionChoices.find((choice) => choice.value === point.precision)!
    : null;
  const shown = point && generalize ? generalizePoint(point) : point;

  const measurements = Object.fromEntries(
    Object.entries(answers.measurements?.values ?? {})
      .filter(([, answer]) => answer !== undefined)
      .map(([field, answer]) => [
        field,
        {
          value: answer!.value,
          status: answer!.method === "calipers" ? "measured" : "approximate",
        },
      ]),
  ) as Partial<
    Record<
      MeasurementField,
      { value: number; status: "measured" | "approximate" }
    >
  >;

  return specimenSourceSchema.parse(
    withoutUndefined({
      schema_version: recordSchemaVersion,
      specimen_id: specimenId,
      taxon_id: taxon.taxon_id,
      species_name: crosswalkSpeciesName(
        taxon.scientific_name,
        taxon.identification_qualifier,
      ),
      specimen_id_raw: clean(answers.credit?.own_label),
      record_source: review.record_source,
      submission_id: proposal.submission_id,
      publication_status: "published",
      is_type_or_reference_specimen: review.reference_specimen,
      identification_confidence:
        review.confidence ?? answers.identification?.confidence,
      identified_by:
        community && !review.identified_by_curator ? "contributor" : "curator",
      condition: biology.condition,
      condition_description: clean(biology.condition_description),
      sex: biology.sex,
      age_class: biology.age_class,
      age_detail: clean(biology.age_detail),
      pathology_status: observationStatus(biology.pathology?.status),
      pathology_description: clean(biology.pathology?.description),
      trauma_status: observationStatus(biology.trauma?.status),
      trauma_description: clean(biology.trauma?.description),
      missing_teeth_count:
        identification.profile === "mammal"
          ? biology.missing_teeth_count
          : undefined,
      skeleton_completeness: biology.skeleton,
      acquisition_source:
        location.acquisition_source === "unknown"
          ? undefined
          : location.acquisition_source,
      acquisition_date: location.date_found,
      location_label: clean(location.place_name),
      country_code:
        location.country && location.country !== "unknown"
          ? location.country
          : undefined,
      latitude: shown ? roundCoordinate(shown.latitude) : undefined,
      longitude: shown ? roundCoordinate(shown.longitude) : undefined,
      coordinate_precision: generalize ? "approximate" : precision?.precision,
      coordinate_uncertainty_m: generalize
        ? Math.max(precision?.uncertaintyM ?? 0, generalizedUncertaintyM)
        : (precision?.uncertaintyM ?? undefined),
      coordinate_generalization: generalize ? "threatened_species" : undefined,
      collector_credit: clean(location.found_by),
      contributor_credit: community ? credit : undefined,
      owner_credit: credit,
      collection_history: clean(location.story),
      preparation: buildPreparation(answers),
      photographed_on: answers.credit?.photographed_on,
      uploaded_on: context.today,
      measurements:
        Object.keys(measurements).length > 0 ? measurements : undefined,
      specimen_credit: credit,
      data_rights: rights,
      media_credit: photographer ?? credit,
      media_rights: rights,
    }),
  );
}

/** Days in an average Gregorian month. */
const daysPerMonth = 365.25 / 12;
const hoursPer = { hours: 1, days: 24 } as const;
const daysPer = { days: 1, weeks: 7, months: daysPerMonth } as const;

/**
 * A cleaning time in the record's unit: days for defleshing and degreasing,
 * hours for whitening. Weeks and days convert exactly. Months vary in
 * length, so a time given in months becomes whole days at the average
 * month and is always recorded as approximate.
 */
export function durationInUnit(
  duration: {
    value: number;
    unit: DurationUnit;
    approximate?: boolean | undefined;
  },
  unit: "days" | "hours",
): { value: number; status: "measured" | "approximate" } {
  const factor =
    unit === "hours"
      ? hoursPer[duration.unit as keyof typeof hoursPer]
      : daysPer[duration.unit as keyof typeof daysPer];
  if (factor === undefined) {
    throw new IngestError(
      `A cleaning time in ${duration.unit} cannot be recorded in ${unit}.`,
    );
  }
  const months = duration.unit === "months";
  const value = duration.value * factor;
  return {
    value: months
      ? Math.max(1, Math.round(value))
      : Math.round(value * 100) / 100,
    status: months || duration.approximate ? "approximate" : "measured",
  };
}

function buildPreparation(
  answers: SubmissionAnswers,
): SpecimenSource["preparation"] {
  const preparation = answers.preparation;
  if (!preparation || preparation.already_cleaned) return undefined;
  const amount = (
    value: { value: number; approximate?: boolean | undefined } | undefined,
  ) =>
    value
      ? {
          value: value.value,
          status: value.approximate ? "approximate" : "measured",
        }
      : undefined;
  const duration = (
    value:
      | { value: number; unit: DurationUnit; approximate?: boolean | undefined }
      | undefined,
    unit: "days" | "hours",
  ) => (value ? durationInUnit(value, unit) : undefined);
  const list = <T extends string>(values: readonly T[] | undefined) =>
    values && values.length > 0 ? [...new Set(values)] : undefined;
  const result = withoutUndefined({
    defleshing_method: list(preparation.defleshing),
    defleshing_duration_days: duration(preparation.defleshing_duration, "days"),
    degreasing_agents: list(preparation.degreasing),
    degreasing_duration_days: duration(preparation.degreasing_duration, "days"),
    whitening_method: list(preparation.whitening),
    hydrogen_peroxide_percent: amount(preparation.hydrogen_peroxide_percent),
    whitening_duration_hours: duration(preparation.whitening_duration, "hours"),
    preparation_notes: clean(preparation.notes),
  });
  return Object.keys(result).length > 0
    ? (result as SpecimenSource["preparation"])
    : undefined;
}

function photoAlt(view: CanonicalView, name: string, id: string) {
  return view === "mandible-dorsal"
    ? `Dorsal view of the separated mandibles from ${name} skull specimen ${id}.`
    : `${view.charAt(0).toUpperCase()}${view.slice(1)} view of ${name} skull specimen ${id}.`;
}

function buildMediaDeclaration(
  answers: SubmissionAnswers,
  proposal: Proposal,
  specimen: SpecimenSource,
  taxon: Pick<
    TaxonSource,
    "scientific_name" | "identification_qualifier" | "english_name"
  > & { taxon_rank: TaxonRank },
  identification: ResolvedIdentification,
): MediaSource {
  const community = proposal.review.record_source === "community";
  const name = altName(taxon);
  const measured = (field: MeasurementField) =>
    specimen.measurements?.[field] !== undefined;
  const calibration = (view: CanonicalView) => {
    if (view === "lateral" && measured("skull_length_mm")) {
      return {
        measurement: "skull_length_mm",
        span: { kind: "subject-bounds-width" },
      } as const;
    }
    if (
      (view === "dorsal" || view === "ventral") &&
      measured("skull_length_mm")
    ) {
      return {
        measurement: "skull_length_mm",
        span: { kind: "subject-bounds-height" },
      } as const;
    }
    if (view === "frontal") {
      const width =
        identification.profile === "mammal"
          ? "skull_width_mm"
          : "cranium_width_mm";
      return measured(width)
        ? ({
            measurement: width,
            span: { kind: "subject-bounds-width" },
          } as const)
        : undefined;
    }
    // Oblique views are never calibrated; a mandible needs reviewed landmarks.
    return undefined;
  };

  const assets = canonicalViews.flatMap((view) => {
    const photo:
      (PhotoAnswer & { orientation?: "left" | "right" }) | undefined =
      answers.photos?.[view];
    if (!photo) return [];
    const automatic = proposal.review.cutouts?.[view];
    if (!automatic && !photo.has_alpha) {
      throw new IngestError(
        `${proposal.submission_id}: the ${view} photo has no transparent background and no automatic cut-out (review.cutouts).`,
      );
    }
    return [
      withoutUndefined({
        view,
        alt: photoAlt(view, name, specimen.specimen_id),
        orientation: view === "lateral" ? photo.orientation : undefined,
        cutout_source: automatic
          ? "automatic"
          : community
            ? "contributor"
            : "curator",
        cutout_method: automatic,
        quality: proposal.review.non_standard_views?.includes(view)
          ? "non_standard"
          : undefined,
        comparison_calibration: calibration(view),
      }),
    ];
  });

  return mediaSourceSchema.parse({
    schema_version: 4,
    specimen_id: specimen.specimen_id,
    assets,
  });
}

/**
 * The animal's name inside alt text: the English name in running text
 * ("red fox", but "European badger"), or the scientific identification.
 */
export function altName(
  taxon: Pick<
    TaxonSource,
    "scientific_name" | "identification_qualifier" | "english_name"
  > & {
    taxon_rank: TaxonRank;
  },
): string {
  const english = taxon.english_name;
  if (!english) {
    return formatScientificIdentification({
      scientificName: taxon.scientific_name,
      identificationQualifier: taxon.identification_qualifier,
    });
  }
  const [first = ""] = english.split(" ");
  const properAdjective =
    /^[A-Z][a-z]+(?:an|ean|ian|ese|ish)$/.test(first) ||
    ["Arctic", "Antarctic", "Atlantic", "Pacific", "Baltic"].includes(first);
  return properAdjective
    ? english
    : `${english.charAt(0).toLowerCase()}${english.slice(1)}`;
}

function observationStatus(status: "yes" | "no" | "not_assessed" | undefined) {
  return status === "yes" || status === "no" ? status : undefined;
}

/** Trims text, normalizes line endings and drops empty answers. */
function clean(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const text = value.replace(/\r\n?/g, "\n").trim();
  return text === "" ? undefined : text;
}

/**
 * Seven decimals is about 1 cm: map pins produce long floating-point noise,
 * while every coordinate a person types keeps its digits.
 */
function roundCoordinate(value: number) {
  return Math.round(value * 1e7) / 1e7;
}

function withoutUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as T;
}
