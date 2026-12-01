import { z } from "zod";

/**
 * Adapter for GBIF's Species Match API v2 (`/v2/species/match`), which
 * replaces the v1 endpoint GBIF documents as deprecated. It is pure: callers
 * fetch, and this module builds the query and maps the response into the
 * versioned snapshot `match` shape that the content compiler reviews.
 */
export const gbifMatchEndpoint = "https://api.gbif.org/v2/species/match";

export interface GbifMatchQuery {
  scientificName: string;
  /** GBIF rank of the local taxon, e.g. `SPECIES`, `GENUS` or `FAMILY`. */
  taxonRank: string;
  kingdom: "Animalia";
  /** Class hint, e.g. `Aves`, to disambiguate homonyms across groups. */
  className?: string;
}

const rankedNameSchema = z.object({
  key: z.coerce.string(),
  name: z.string(),
  rank: z.string(),
});

export const gbifMatchResponseSchema = z.object({
  usage: z
    .object({
      key: z.coerce.number().int().positive(),
      name: z.string(),
      canonicalName: z.string(),
      rank: z.string(),
      status: z.string(),
    })
    .optional(),
  acceptedUsage: z
    .object({
      key: z.coerce.number().int().positive(),
      canonicalName: z.string(),
    })
    .optional(),
  classification: z.array(rankedNameSchema).optional().default([]),
  diagnostics: z.object({
    matchType: z.string(),
    confidence: z.number().optional(),
  }),
  additionalStatus: z
    .array(
      z.object({
        datasetAlias: z.string().optional(),
        statusCode: z.string().optional(),
      }),
    )
    .optional()
    .default([]),
});

export type GbifMatchResponse = z.infer<typeof gbifMatchResponseSchema>;

/** The `match` block of a version-2 taxonomy snapshot. */
export interface GbifSnapshotMatch {
  usage_key: number;
  scientific_name: string;
  canonical_name: string;
  rank: string;
  status: string;
  confidence: number;
  match_type: string;
  kingdom: string;
  phylum: string;
  class: string;
  order: string;
  family: string;
  genus: string;
  species: string;
  accepted_usage_key: number | null;
  accepted_canonical_name: string | null;
  /** IUCN Red List category code, such as `LC` or `EN`, when GBIF has one. */
  iucn_category: string | null;
}

/** Maps a local taxon rank to the GBIF rank used as a match hint. */
export function gbifRankFor(
  rank: "subspecies" | "species" | "genus" | "family",
) {
  return rank.toUpperCase();
}

export function gbifMatchUrl(query: GbifMatchQuery): URL {
  const url = new URL(gbifMatchEndpoint);
  url.searchParams.set("scientificName", query.scientificName);
  url.searchParams.set("taxonRank", query.taxonRank);
  url.searchParams.set("kingdom", query.kingdom);
  if (query.className) url.searchParams.set("class", query.className);
  return url;
}

/**
 * Maps a parsed v2 response. Throws when GBIF found no usable match, so a
 * pending snapshot is never written for an empty result. For a synonym, the
 * classification is the accepted taxon's, as GBIF returns it.
 */
export function mapGbifMatch(response: GbifMatchResponse): GbifSnapshotMatch {
  const { usage, diagnostics } = response;
  if (!usage || diagnostics.matchType === "NONE") {
    throw new Error(
      `GBIF found no match (match type ${diagnostics.matchType}). Check the spelling or rank, or record the taxon as not_checked.`,
    );
  }
  const rankName = (rank: string) =>
    response.classification.find((entry) => entry.rank === rank)?.name ?? "";

  return {
    usage_key: usage.key,
    scientific_name: usage.name,
    canonical_name: usage.canonicalName,
    rank: usage.rank,
    status: usage.status,
    confidence: diagnostics.confidence ?? 0,
    match_type: diagnostics.matchType,
    kingdom: rankName("KINGDOM"),
    phylum: rankName("PHYLUM"),
    class: rankName("CLASS"),
    order: rankName("ORDER"),
    family: rankName("FAMILY"),
    genus: rankName("GENUS"),
    species: rankName("SPECIES"),
    accepted_usage_key: response.acceptedUsage?.key ?? null,
    accepted_canonical_name: response.acceptedUsage?.canonicalName ?? null,
    iucn_category:
      response.additionalStatus.find((entry) => entry.datasetAlias === "IUCN")
        ?.statusCode ?? null,
  };
}
