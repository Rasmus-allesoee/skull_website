import type { TaxonSource } from "@/domain/content/sources";
import { proposalSchema } from "@/domain/submissions/schema";
import type { Proposal, TaxonChoice } from "@/domain/submissions/schema";
import {
  gbifMatchResponseSchema,
  gbifMatchUrl,
  gbifRankFor,
  mapGbifMatch,
} from "@/domain/taxonomy/gbif";
import type { GbifMatchQuery, GbifSnapshotMatch } from "@/domain/taxonomy/gbif";

/**
 * Checks a proposal's identification with GBIF from the server side (plan
 * section 10.1, P7). The browser sends its own GBIF match, so nothing in it
 * is trusted:
 *
 * - a GBIF choice is matched again with the same query, and GBIF's answer
 *   replaces the browser's when they differ (it becomes `review.taxon`, so
 *   a new taxon and its snapshot are built from what GBIF said);
 * - a collection taxon is matched by its own name, rank and class;
 * - either way, GBIF's IUCN Red List category becomes `review.iucn_category`,
 *   from which ingest generalizes a threatened community location.
 *
 * Processing runs it for the review report; publication runs it again, so a
 * taxon the curator changed in review is checked too.
 */

export interface TaxonCheck {
  proposal: Proposal;
  /** What the curator should know, for the review report. */
  notes: string[];
}

/** GBIF could not answer, or no longer matches the chosen name. */
export class GbifCheckError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GbifCheckError";
  }
}

const ranks = ["subspecies", "species", "genus", "family"] as const;

export async function checkTaxonWithGbif(
  proposal: Proposal,
  taxa: readonly TaxonSource[],
  options: { today: string; fetchImpl?: typeof fetch },
): Promise<TaxonCheck> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const choice: TaxonChoice | undefined =
    proposal.review.taxon ?? proposal.answers.identification?.taxon;
  if (!choice || choice.kind === "unmatched") {
    // Ingest refuses an unmatched name until the curator resolves it.
    return { proposal, notes: [] };
  }

  const notes: string[] = [];
  let review: Proposal["review"] = { ...proposal.review };
  if (choice.kind === "collection") {
    const taxon = taxa.find((entry) => entry.taxon_id === choice.taxon_id);
    const rank = ranks.find((entry) => entry === taxon?.taxon_rank);
    if (!taxon || !rank) return { proposal, notes };
    const match = await matchOrNull(fetchImpl, {
      scientificName: taxon.scientific_name,
      taxonRank: gbifRankFor(rank),
      kingdom: "Animalia",
      className: taxon.class_name,
    });
    if (!match) {
      notes.push(
        `GBIF found no match for ${taxon.scientific_name}, so its Red List status is unknown. Check it by hand if the species may be threatened.`,
      );
    } else if (
      taxon.gbif_taxon_key !== undefined &&
      match.usage_key !== taxon.gbif_taxon_key &&
      match.accepted_usage_key !== taxon.gbif_taxon_key
    ) {
      notes.push(
        `GBIF now matches ${taxon.scientific_name} to ${match.canonical_name} (${match.usage_key}), not to the collection's GBIF taxon ${taxon.gbif_taxon_key}. Check the Red List status by hand.`,
      );
    }
    review = { ...review, iucn_category: match?.iucn_category ?? null };
  } else {
    const match = await matchOrNull(fetchImpl, {
      scientificName: choice.query.scientific_name,
      taxonRank: choice.query.taxon_rank,
      kingdom: choice.query.kingdom,
      className: choice.query.class,
    });
    if (!match) {
      throw new GbifCheckError(
        `GBIF no longer matches "${choice.query.scientific_name}". Set review.taxon to a collection taxon or another GBIF match.`,
      );
    }
    if (!sameMatch(match, choice.match)) {
      notes.push(
        match.usage_key === choice.match.usage_key
          ? `GBIF's answer for ${match.canonical_name} differs in detail from the one the form sent; the proposal uses GBIF's own answer.`
          : `GBIF matches "${choice.query.scientific_name}" to ${match.canonical_name} (${match.usage_key}), but the form sent ${choice.match.canonical_name} (${choice.match.usage_key}); the proposal uses GBIF's own answer.`,
      );
      review = {
        ...review,
        taxon: { ...choice, queried_on: options.today, match },
      };
    }
    review = { ...review, iucn_category: match.iucn_category };
  }
  return { proposal: proposalSchema.parse({ ...proposal, review }), notes };
}

function sameMatch(
  fresh: GbifSnapshotMatch,
  sent: Extract<TaxonChoice, { kind: "gbif" }>["match"],
) {
  return (Object.keys(fresh) as (keyof GbifSnapshotMatch)[]).every(
    (key) => fresh[key] === sent[key],
  );
}

/** GBIF's match, null when GBIF found none; throws when GBIF cannot answer. */
async function matchOrNull(
  fetchImpl: typeof fetch,
  query: GbifMatchQuery,
): Promise<GbifSnapshotMatch | null> {
  let response: Response;
  try {
    response = await fetchImpl(gbifMatchUrl(query), {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new GbifCheckError(
      `GBIF could not be reached: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!response.ok) {
    throw new GbifCheckError(
      `GBIF answered ${response.status} ${response.statusText}.`,
    );
  }
  const parsed = gbifMatchResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new GbifCheckError("GBIF's answer could not be read.");
  }
  try {
    return mapGbifMatch(parsed.data);
  } catch {
    return null;
  }
}
