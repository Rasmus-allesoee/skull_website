import { describe, expect, it } from "vitest";

import { classifyTaxonomyMatch } from "@/domain/content/compiler";
import { taxonomySnapshotSchema } from "@/domain/content/schemas";

import {
  gbifMatchResponseSchema,
  gbifMatchUrl,
  gbifRankFor,
  mapGbifMatch,
} from "./gbif";

// Trimmed responses recorded from https://api.gbif.org/v2/species/match on
// 2026-12-01; only the fields the adapter reads are kept.
const animalia = { key: "1", name: "Animalia", rank: "KINGDOM" };
const chordata = { key: "44", name: "Chordata", rank: "PHYLUM" };

const alcaTorda = {
  usage: {
    key: "8277073",
    name: "Alca torda Linnaeus, 1758",
    canonicalName: "Alca torda",
    rank: "SPECIES",
    status: "ACCEPTED",
  },
  classification: [
    animalia,
    chordata,
    { key: "212", name: "Aves", rank: "CLASS" },
    { key: "7192402", name: "Charadriiformes", rank: "ORDER" },
    { key: "2985", name: "Alcidae", rank: "FAMILY" },
    { key: "2481308", name: "Alca", rank: "GENUS" },
    { key: "8277073", name: "Alca torda", rank: "SPECIES" },
  ],
  diagnostics: { matchType: "EXACT", confidence: 99 },
  additionalStatus: [{ datasetAlias: "IUCN", statusCode: "LC" }],
  synonym: false,
};

const felisLynx = {
  usage: {
    key: "7746899",
    name: "Felis lynx Linnaeus, 1758",
    canonicalName: "Felis lynx",
    rank: "SPECIES",
    status: "SYNONYM",
  },
  acceptedUsage: { key: "2435240", canonicalName: "Lynx lynx" },
  classification: [
    animalia,
    chordata,
    { key: "359", name: "Mammalia", rank: "CLASS" },
    { key: "732", name: "Carnivora", rank: "ORDER" },
    { key: "9703", name: "Felidae", rank: "FAMILY" },
    { key: "2435239", name: "Lynx", rank: "GENUS" },
    { key: "2435240", name: "Lynx lynx", rank: "SPECIES" },
  ],
  diagnostics: { matchType: "EXACT", confidence: 98 },
  additionalStatus: [{ datasetAlias: "IUCN", statusCode: "NE" }],
  synonym: true,
};

const laridae = {
  usage: {
    key: "9316",
    name: "Laridae",
    canonicalName: "Laridae",
    rank: "FAMILY",
    status: "ACCEPTED",
  },
  classification: [
    animalia,
    chordata,
    { key: "212", name: "Aves", rank: "CLASS" },
    { key: "7192402", name: "Charadriiformes", rank: "ORDER" },
    { key: "9316", name: "Laridae", rank: "FAMILY" },
  ],
  diagnostics: { matchType: "EXACT", confidence: 98 },
  synonym: false,
};

const noMatch = { diagnostics: { matchType: "NONE" }, synonym: false };

describe("GBIF species match v2 adapter", () => {
  it("queries with rank, kingdom and class hints", () => {
    const url = gbifMatchUrl({
      scientificName: "Larus",
      taxonRank: gbifRankFor("genus"),
      kingdom: "Animalia",
      className: "Aves",
    });
    expect(url.origin + url.pathname).toBe(
      "https://api.gbif.org/v2/species/match",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      scientificName: "Larus",
      taxonRank: "GENUS",
      kingdom: "Animalia",
      class: "Aves",
    });
  });

  it("maps an exact species match with its IUCN category", () => {
    const match = mapGbifMatch(gbifMatchResponseSchema.parse(alcaTorda));
    expect(match).toEqual({
      usage_key: 8277073,
      scientific_name: "Alca torda Linnaeus, 1758",
      canonical_name: "Alca torda",
      rank: "SPECIES",
      status: "ACCEPTED",
      confidence: 99,
      match_type: "EXACT",
      kingdom: "Animalia",
      phylum: "Chordata",
      class: "Aves",
      order: "Charadriiformes",
      family: "Alcidae",
      genus: "Alca",
      species: "Alca torda",
      accepted_usage_key: null,
      accepted_canonical_name: null,
      iucn_category: "LC",
    });
    expect(classifyTaxonomyMatch(match)).toBe("exact_accepted");
  });

  it("keeps a synonym's accepted usage and needs review", () => {
    const match = mapGbifMatch(gbifMatchResponseSchema.parse(felisLynx));
    expect(match).toEqual(
      expect.objectContaining({
        canonical_name: "Felis lynx",
        status: "SYNONYM",
        accepted_usage_key: 2435240,
        accepted_canonical_name: "Lynx lynx",
        genus: "Lynx",
      }),
    );
    expect(classifyTaxonomyMatch(match)).toBe("requires_review");
  });

  it("maps a family match with empty genus and species", () => {
    const match = mapGbifMatch(gbifMatchResponseSchema.parse(laridae));
    expect(match).toEqual(
      expect.objectContaining({
        rank: "FAMILY",
        family: "Laridae",
        genus: "",
        species: "",
        iucn_category: null,
      }),
    );
  });

  it("refuses to map an empty result", () => {
    expect(() => mapGbifMatch(gbifMatchResponseSchema.parse(noMatch))).toThrow(
      /no match \(match type NONE\)/,
    );
  });

  it("validates a version-2 snapshot alongside version-1 snapshots", () => {
    const snapshot = {
      schema_version: 2,
      snapshot_id: "GBIF-2026-12-01-TAX-9100",
      provider: "GBIF Species Match API v2",
      endpoint: "https://api.gbif.org/v2/species/match",
      queried_on: "2026-12-01",
      query: {
        taxon_id: "TAX-9100",
        scientific_name: "Laridae",
        taxon_rank: "FAMILY",
        kingdom: "Animalia",
        class: "Aves",
      },
      match: mapGbifMatch(gbifMatchResponseSchema.parse(laridae)),
      review: { state: "pending", reviewed_on: "", notes: "" },
    };
    expect(taxonomySnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(
      taxonomySnapshotSchema.safeParse({
        ...snapshot,
        endpoint: "https://api.gbif.org/v1/species/match",
      }).success,
    ).toBe(false);
  });
});
