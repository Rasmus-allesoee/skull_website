import { describe, expect, it } from "vitest";

import { taxonChoiceSchema } from "@/domain/submissions/schema";

import { broaderNames, LookupError, resolveWithGbif } from "./taxonResolution";
import type { FetchJson } from "./taxonResolution";

// Shapes as recorded from GBIF /v2/species/match on 2026-12-01 (see
// src/domain/taxonomy/gbif.test.ts), trimmed to what the adapter reads.
const classification = (
  className: string,
  order: string,
  family: string,
  genus?: string,
  species?: string,
) => [
  { key: "1", name: "Animalia", rank: "KINGDOM" },
  { key: "44", name: "Chordata", rank: "PHYLUM" },
  { key: "2", name: className, rank: "CLASS" },
  { key: "3", name: order, rank: "ORDER" },
  { key: "4", name: family, rank: "FAMILY" },
  ...(genus ? [{ key: "5", name: genus, rank: "GENUS" }] : []),
  ...(species ? [{ key: "6", name: species, rank: "SPECIES" }] : []),
];

const responses: Record<string, unknown> = {
  "Felis lynx": {
    usage: {
      key: "7746899",
      name: "Felis lynx Linnaeus, 1758",
      canonicalName: "Felis lynx",
      rank: "SPECIES",
      status: "SYNONYM",
    },
    acceptedUsage: { key: "2435240", canonicalName: "Lynx lynx" },
    classification: classification(
      "Mammalia",
      "Carnivora",
      "Felidae",
      "Lynx",
      "Lynx lynx",
    ),
    diagnostics: { matchType: "EXACT", confidence: 98 },
    additionalStatus: [{ datasetAlias: "IUCN", statusCode: "NE" }],
  },
  "Lynx lynx": {
    usage: {
      key: "2435240",
      name: "Lynx lynx (Linnaeus, 1758)",
      canonicalName: "Lynx lynx",
      rank: "SPECIES",
      status: "ACCEPTED",
    },
    classification: classification(
      "Mammalia",
      "Carnivora",
      "Felidae",
      "Lynx",
      "Lynx lynx",
    ),
    diagnostics: { matchType: "EXACT", confidence: 99 },
    additionalStatus: [{ datasetAlias: "IUCN", statusCode: "LC" }],
  },
  Nonsensus: { diagnostics: { matchType: "NONE" } },
};

const fakeFetch =
  (calls: string[] = []): FetchJson =>
  async (url) => {
    const name = url.searchParams.get("scientificName")!;
    calls.push(
      `${name}|${url.searchParams.get("taxonRank")}|${url.searchParams.get("class")}`,
    );
    return responses[name] ?? { diagnostics: { matchType: "NONE" } };
  };

describe("resolving a picked name with GBIF", () => {
  it("re-matches a synonym under its accepted name and keeps what was chosen", async () => {
    const calls: string[] = [];
    const choice = await resolveWithGbif(
      {
        scientificName: "Felis lynx",
        rank: "species",
        className: "Mammalia",
        englishName: "Eurasian Lynx",
        danishName: "Los",
      },
      "2026-12-02",
      fakeFetch(calls),
    );
    expect(calls).toEqual([
      "Felis lynx|SPECIES|Mammalia",
      "Lynx lynx|SPECIES|Mammalia",
    ]);
    expect(taxonChoiceSchema.parse(choice)).toEqual(choice);
    expect(choice).toEqual(
      expect.objectContaining({
        kind: "gbif",
        queried_on: "2026-12-02",
        query: {
          scientific_name: "Lynx lynx",
          taxon_rank: "SPECIES",
          kingdom: "Animalia",
          class: "Mammalia",
        },
        entered_name: "Felis lynx",
        english_name: "Eurasian Lynx",
        danish_name: "Los",
      }),
    );
    expect(choice.match).toEqual(
      expect.objectContaining({
        usage_key: 2435240,
        status: "ACCEPTED",
        iucn_category: "LC",
      }),
    );
  });

  it("explains an unknown name instead of failing silently", async () => {
    await expect(
      resolveWithGbif(
        { scientificName: "Nonsensus", rank: "genus", className: "Aves" },
        "2026-12-02",
        fakeFetch(),
      ),
    ).rejects.toThrow(LookupError);
    await expect(
      resolveWithGbif(
        { scientificName: "Lynx lynx", rank: "species", className: "Mammalia" },
        "2026-12-02",
        async () => ({ unexpected: true }),
      ),
    ).rejects.toThrow(/unexpected format/);
  });

  it("offers the genus and family as broader choices", async () => {
    const choice = await resolveWithGbif(
      { scientificName: "Lynx lynx", rank: "species", className: "Mammalia" },
      "2026-12-02",
      fakeFetch(),
    );
    expect(choice).not.toHaveProperty("entered_name");
    expect(broaderNames(choice)).toEqual([
      { scientificName: "Lynx", rank: "genus", className: "Mammalia" },
      { scientificName: "Felidae", rank: "family", className: "Mammalia" },
    ]);
  });
});
