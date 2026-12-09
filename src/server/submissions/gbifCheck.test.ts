// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { TaxonSource } from "@/domain/content/sources";
import type { GbifSnapshotMatch } from "@/domain/taxonomy/gbif";

import {
  collectionFoxAnswers,
  communityLynxAnswers,
  lynxMatch,
  proposal,
} from "../../../tests/fixtures/submissions/answers";
import { checkTaxonWithGbif, GbifCheckError } from "./gbifCheck";

/** GBIF's v2 answer that maps back to `match`. */
function gbifAnswer(match: GbifSnapshotMatch) {
  const ranked = (rank: string, name: string) =>
    name ? [{ key: "1", name, rank }] : [];
  return {
    usage: {
      key: match.usage_key,
      name: match.scientific_name,
      canonicalName: match.canonical_name,
      rank: match.rank,
      status: match.status,
    },
    ...(match.accepted_usage_key && {
      acceptedUsage: {
        key: match.accepted_usage_key,
        canonicalName: match.accepted_canonical_name,
      },
    }),
    classification: [
      ...ranked("KINGDOM", match.kingdom),
      ...ranked("PHYLUM", match.phylum),
      ...ranked("CLASS", match.class),
      ...ranked("ORDER", match.order),
      ...ranked("FAMILY", match.family),
      ...ranked("GENUS", match.genus),
      ...ranked("SPECIES", match.species),
    ],
    diagnostics: { matchType: match.match_type, confidence: match.confidence },
    additionalStatus: match.iucn_category
      ? [{ datasetAlias: "IUCN", statusCode: match.iucn_category }]
      : [],
  };
}

/** A fake GBIF that answers every query with `body`, recording the URLs. */
function fakeGbif(body: unknown, status = 200) {
  const urls: URL[] = [];
  const fetchImpl = (async (input: URL | RequestInfo) => {
    urls.push(new URL(String(input)));
    return Response.json(body, { status });
  }) as typeof fetch;
  return { fetchImpl, urls };
}

const fox = {
  taxon_id: "TAX-0015",
  scientific_name: "Vulpes vulpes",
  taxon_rank: "species",
  class_name: "Mammalia",
  gbif_taxon_key: 5219243,
} as TaxonSource;

const options = { today: "2026-12-09" };

describe("the server's GBIF check (P7)", () => {
  it("keeps a matching GBIF choice and records its Red List category", async () => {
    const gbif = fakeGbif(gbifAnswer(lynxMatch.match));
    const input = proposal(communityLynxAnswers(), {
      iucn_category: undefined,
    });
    const { proposal: checked, notes } = await checkTaxonWithGbif(input, [], {
      ...options,
      fetchImpl: gbif.fetchImpl,
    });
    expect(notes).toEqual([]);
    expect(checked.review.taxon).toBeUndefined();
    expect(checked.review.iucn_category).toBe("LC");
    expect(gbif.urls[0]!.searchParams.get("scientificName")).toBe("Lynx lynx");
  });

  it("replaces a browser's match with GBIF's own answer", async () => {
    const answers = communityLynxAnswers();
    // A forged or stale match: wrong category and family.
    answers.identification!.taxon = {
      ...lynxMatch,
      match: { ...lynxMatch.match, iucn_category: "LC", family: "Canidae" },
    };
    const gbif = fakeGbif(
      gbifAnswer({ ...lynxMatch.match, iucn_category: "EN" }),
    );
    const { proposal: checked, notes } = await checkTaxonWithGbif(
      proposal(answers, { iucn_category: undefined }),
      [],
      { ...options, fetchImpl: gbif.fetchImpl },
    );
    expect(checked.review.iucn_category).toBe("EN");
    expect(checked.review.taxon).toMatchObject({
      kind: "gbif",
      queried_on: "2026-12-09",
      match: { family: "Felidae", iucn_category: "EN" },
    });
    expect(notes[0]).toMatch(/uses GBIF's own answer/);
  });

  it("looks up a collection taxon by its own name", async () => {
    const gbif = fakeGbif(
      gbifAnswer({
        ...lynxMatch.match,
        usage_key: 5219243,
        scientific_name: "Vulpes vulpes (Linnaeus, 1758)",
        canonical_name: "Vulpes vulpes",
        family: "Canidae",
        genus: "Vulpes",
        species: "Vulpes vulpes",
        iucn_category: "LC",
      }),
    );
    const { proposal: checked, notes } = await checkTaxonWithGbif(
      proposal(collectionFoxAnswers(), { iucn_category: undefined }),
      [fox],
      { ...options, fetchImpl: gbif.fetchImpl },
    );
    expect(checked.review.iucn_category).toBe("LC");
    expect(notes).toEqual([]);
    expect(gbif.urls[0]!.searchParams.get("taxonRank")).toBe("SPECIES");
    expect(gbif.urls[0]!.searchParams.get("class")).toBe("Mammalia");
  });

  it("notes a collection taxon GBIF now matches elsewhere", async () => {
    const gbif = fakeGbif(
      gbifAnswer({ ...lynxMatch.match, usage_key: 1, iucn_category: null }),
    );
    const { proposal: checked, notes } = await checkTaxonWithGbif(
      proposal(collectionFoxAnswers()),
      [fox],
      { ...options, fetchImpl: gbif.fetchImpl },
    );
    expect(checked.review.iucn_category).toBeNull();
    expect(notes[0]).toMatch(/Check the Red List status by hand/);
  });

  it("fails rather than guess when GBIF cannot answer", async () => {
    const down = fakeGbif({}, 503);
    await expect(
      checkTaxonWithGbif(proposal(communityLynxAnswers()), [], {
        ...options,
        fetchImpl: down.fetchImpl,
      }),
    ).rejects.toThrow(GbifCheckError);
    const none = fakeGbif({ diagnostics: { matchType: "NONE" } });
    await expect(
      checkTaxonWithGbif(proposal(communityLynxAnswers()), [], {
        ...options,
        fetchImpl: none.fetchImpl,
      }),
    ).rejects.toThrow(/no longer matches/);
  });
});
