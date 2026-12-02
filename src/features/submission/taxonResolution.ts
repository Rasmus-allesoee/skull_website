import type { TaxonChoice } from "@/domain/submissions/schema";
import {
  gbifMatchResponseSchema,
  gbifMatchUrl,
  gbifRankFor,
  mapGbifMatch,
} from "@/domain/taxonomy/gbif";
import type { PickerRank } from "@/domain/taxonomy/inaturalist";

/**
 * Resolves a name chosen in the taxon picker through GBIF's
 * `/v2/species/match`, the taxonomic authority (submission plan section
 * 4.3). A synonym is matched again under its accepted name, so the choice
 * always holds the accepted taxon's own match, and the name the person
 * chose is kept as `entered_name` for rule IDENT-SYNONYM.
 */

export type FetchJson = (url: URL, signal?: AbortSignal) => Promise<unknown>;

export const fetchJson: FetchJson = async (url, signal) => {
  const response = await fetch(url, {
    signal: signal ?? null,
    headers: { Accept: "application/json" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (response.status === 429) {
    throw new LookupError(
      "The name service is busy. Wait a few seconds and try again.",
    );
  }
  if (!response.ok) {
    throw new LookupError(
      `The name service answered with an error (${response.status}). Try again later.`,
    );
  }
  return response.json();
};

export class LookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LookupError";
  }
}

export interface NameToResolve {
  scientificName: string;
  rank: PickerRank;
  className: "Mammalia" | "Aves";
  englishName?: string | null;
  danishName?: string | null;
}

const isSynonym = (status: string) => status.includes("SYNONYM");

export async function resolveWithGbif(
  name: NameToResolve,
  today: string,
  fetcher: FetchJson = fetchJson,
  signal?: AbortSignal,
): Promise<Extract<TaxonChoice, { kind: "gbif" }>> {
  const query = (scientificName: string) => ({
    scientific_name: scientificName,
    taxon_rank: gbifRankFor(name.rank),
    kingdom: "Animalia" as const,
    class: name.className,
  });
  const lookup = async (scientificName: string) => {
    const url = gbifMatchUrl({
      scientificName,
      taxonRank: gbifRankFor(name.rank),
      kingdom: "Animalia",
      className: name.className,
    });
    const parsed = gbifMatchResponseSchema.safeParse(
      await fetcher(url, signal),
    );
    if (!parsed.success) {
      throw new LookupError(
        "GBIF answered in an unexpected format. Try again later, or use “I can't find it”.",
      );
    }
    try {
      return mapGbifMatch(parsed.data);
    } catch {
      throw new LookupError(
        `GBIF does not know “${scientificName}”. Check the spelling, or use “I can't find it”.`,
      );
    }
  };

  const first = await lookup(name.scientificName);
  const names = {
    ...(name.englishName ? { english_name: name.englishName } : {}),
    ...(name.danishName ? { danish_name: name.danishName } : {}),
  };
  if (isSynonym(first.status) && first.accepted_canonical_name) {
    const accepted = await lookup(first.accepted_canonical_name);
    return {
      kind: "gbif",
      queried_on: today,
      query: query(first.accepted_canonical_name),
      match: accepted,
      entered_name: name.scientificName,
      ...names,
    };
  }
  return {
    kind: "gbif",
    queried_on: today,
    query: query(name.scientificName),
    match: first,
    ...names,
  };
}

/**
 * Broader names for "Not sure of the species?": the genus and the family of
 * a resolved choice, as names the picker can resolve in turn.
 */
export function broaderNames(
  choice: Extract<TaxonChoice, { kind: "gbif" }>,
): NameToResolve[] {
  const className = choice.match.class === "Aves" ? "Aves" : "Mammalia";
  const rank = choice.match.rank;
  const names: NameToResolve[] = [];
  if ((rank === "SPECIES" || rank === "SUBSPECIES") && choice.match.genus) {
    names.push({
      scientificName: choice.match.genus,
      rank: "genus",
      className,
    });
  }
  if (rank !== "FAMILY" && choice.match.family) {
    names.push({
      scientificName: choice.match.family,
      rank: "family",
      className,
    });
  }
  return names;
}
