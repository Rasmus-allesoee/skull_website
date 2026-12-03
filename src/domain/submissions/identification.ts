import type { SpecimenSource, TaxonSource } from "@/domain/content/sources";
import type { CompiledCollection } from "@/domain/content/types";
import type { TaxonRank } from "@/domain/content/vocabulary";

import type { TaxonChoice } from "./schema";

/** What the rules and ingest need to know about a taxon already in the collection. */
export interface CollectionTaxon {
  taxonId: string;
  slug: string;
  scientificName: string;
  rank: TaxonRank;
  className: string;
  classSlug: string;
  orderName: string | null;
  orderSlug: string | null;
  familyName: string | null;
  familySlug: string | null;
  genusName: string | null;
  genusSlug: string | null;
  englishName: string | null;
  gbifTaxonKey: number | null;
  published: boolean;
  /** Published specimens linked to the taxon. */
  specimenCount: number;
}

/** A collection taxon with the names the form's taxon picker searches. */
export interface PickerTaxon extends CollectionTaxon {
  danishName: string | null;
  aliases: string[];
  /** The lateral photograph of the taxon's default specimen, when published. */
  thumbnail: {
    src: string;
    width: number;
    height: number;
    /** The skull's bounding box in the photo, in pixels. */
    subject: { x: number; y: number; width: number; height: number };
  } | null;
}

export type SubmissionProfile = "mammal" | "bird";

/** A taxon choice resolved against the collection; null fields are unknown. */
export interface ResolvedIdentification {
  kind: TaxonChoice["kind"];
  /** Null when GBIF matched a rank the collection does not publish. */
  rank: TaxonRank | null;
  scientificName: string;
  className: string | null;
  orderName: string | null;
  familyName: string | null;
  genusName: string | null;
  /** Mammal or bird profile; null for any other class. */
  profile: SubmissionProfile | null;
  /** The collection taxon this identification links to, if there is one. */
  existing: CollectionTaxon | null;
  iucnCategory: string | null;
}

/** Collection summaries from canonical source records. */
export function collectionTaxaFromSources(
  taxa: readonly TaxonSource[],
  specimens: readonly SpecimenSource[],
): CollectionTaxon[] {
  const counts = new Map<string, number>();
  for (const specimen of specimens) {
    if (specimen.publication_status !== "published") continue;
    counts.set(specimen.taxon_id, (counts.get(specimen.taxon_id) ?? 0) + 1);
  }
  return taxa.map((taxon) => ({
    taxonId: taxon.taxon_id,
    slug: taxon.slug,
    scientificName: taxon.scientific_name,
    rank: taxon.taxon_rank,
    className: taxon.class_name,
    classSlug: taxon.class_slug,
    orderName: taxon.order_name ?? null,
    orderSlug: taxon.order_slug ?? null,
    familyName: taxon.family_name ?? null,
    familySlug: taxon.family_slug ?? null,
    genusName: taxon.genus_name ?? null,
    genusSlug: taxon.genus_slug ?? null,
    englishName: taxon.english_name ?? null,
    gbifTaxonKey: taxon.gbif_taxon_key ?? null,
    published: taxon.publication_status === "published",
    specimenCount: counts.get(taxon.taxon_id) ?? 0,
  }));
}

/**
 * The same summaries from the compiled collection, for the browser form,
 * which has no access to source files. A test keeps the two in agreement.
 */
export function collectionTaxaFromCollection(
  collection: Pick<CompiledCollection, "taxa" | "specimens">,
): CollectionTaxon[] {
  const counts = new Map<string, number>();
  for (const specimen of collection.specimens) {
    if (specimen.publicationStatus !== "published") continue;
    counts.set(specimen.taxonId, (counts.get(specimen.taxonId) ?? 0) + 1);
  }
  return collection.taxa.map((taxon) => ({
    taxonId: taxon.taxonId,
    slug: taxon.slug,
    scientificName: taxon.scientificName,
    rank: taxon.rank,
    className: taxon.hierarchy.className,
    classSlug: taxon.hierarchy.classSlug,
    orderName: taxon.hierarchy.orderName,
    orderSlug: taxon.hierarchy.orderSlug,
    familyName: taxon.hierarchy.familyName,
    familySlug: taxon.hierarchy.familySlug,
    genusName: taxon.hierarchy.genusName,
    genusSlug: taxon.hierarchy.genusSlug,
    englishName: taxon.names.english,
    gbifTaxonKey: taxon.externalIds.gbifTaxonKey,
    published: taxon.publicationStatus === "published",
    specimenCount: counts.get(taxon.taxonId) ?? 0,
  }));
}

const gbifRanks: Record<string, TaxonRank> = {
  SUBSPECIES: "subspecies",
  SPECIES: "species",
  GENUS: "genus",
  FAMILY: "family",
};

export function profileForClass(
  className: string | null,
): SubmissionProfile | null {
  if (className === "Mammalia") return "mammal";
  if (className === "Aves") return "bird";
  return null;
}

export function resolveIdentification(
  choice: TaxonChoice | undefined,
  taxa: readonly CollectionTaxon[],
): ResolvedIdentification | null {
  if (!choice) return null;

  if (choice.kind === "collection") {
    const taxon = taxa.find((entry) => entry.taxonId === choice.taxon_id);
    if (!taxon) return null;
    return {
      kind: "collection",
      rank: taxon.rank,
      scientificName: taxon.scientificName,
      className: taxon.className,
      orderName: taxon.orderName,
      familyName: taxon.familyName,
      genusName: taxon.genusName,
      profile: profileForClass(taxon.className),
      existing: taxon,
      iucnCategory: null,
    };
  }

  if (choice.kind === "gbif") {
    const { match } = choice;
    const rank = gbifRanks[match.rank] ?? null;
    const scientificName = match.canonical_name;
    // A GBIF match for a taxon the collection already has links to it,
    // so a second record for the same animal is never created.
    const existing =
      taxa.find(
        (taxon) =>
          (taxon.gbifTaxonKey !== null &&
            taxon.gbifTaxonKey === match.usage_key) ||
          (taxon.scientificName === scientificName && taxon.rank === rank),
      ) ?? null;
    return {
      kind: "gbif",
      rank,
      scientificName,
      className: match.class || null,
      orderName: match.order || null,
      familyName: match.family || null,
      genusName: match.genus || null,
      profile: profileForClass(match.class || null),
      existing,
      iucnCategory: match.iucn_category,
    };
  }

  const words = choice.scientific_name.trim().split(/\s+/);
  const rank: TaxonRank | null =
    words.length === 1
      ? words[0]!.endsWith("idae")
        ? "family"
        : "genus"
      : words.length === 2
        ? "species"
        : words.length === 3
          ? "subspecies"
          : null;
  return {
    kind: "unmatched",
    rank,
    scientificName: choice.scientific_name.trim(),
    className: choice.class_name,
    orderName: null,
    familyName: choice.family_name.trim(),
    genusName: rank === "family" ? null : (words[0] ?? null),
    profile: profileForClass(choice.class_name),
    existing: null,
    iucnCategory: null,
  };
}

/** IUCN categories that ask for generalized public coordinates (P7). */
export const threatenedCategories = ["VU", "EN", "CR"] as const;

export function isThreatened(category: string | null): boolean {
  return (
    category !== null &&
    (threatenedCategories as readonly string[]).includes(category)
  );
}
