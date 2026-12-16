import { describe, expect, it } from "vitest";

import { readCompiledCollection } from "@/data/collectionSource";
import { getCatalogModel } from "@/domain/catalog/queries";
import { buildMapProjection } from "@/domain/map/projection";
import { buildCatalogSearchArtifact } from "@/domain/search/documents";

import { placeOptions, searchPlaces } from "./places";
import { defaultMapState } from "./mapState";
import { filterMapRecords } from "./mapFiltering";

const collection = readCompiledCollection();

describe("map filtering", () => {
  it("scopes identically named places by recorded country without inferring one", () => {
    const fixture = structuredClone(collection);
    const [first, second, third] = fixture.specimens;
    for (const record of [first!, second!, third!])
      record.location.label = "Øen";
    first!.location.countryCode = "DK";
    second!.location.countryCode = "SE";
    third!.location.countryCode = null;
    const catalog = getCatalogModel(fixture);
    const options = placeOptions(catalog.specimens);
    expect(searchPlaces(options, "oen")).toHaveLength(3);
    const filtered = filterMapRecords(
      catalog,
      buildMapProjection(fixture),
      { ...defaultMapState, country: "DK", locality: "Øen" },
      null,
    );
    expect(filtered.records.map((record) => record.specimenId)).toEqual([
      first!.specimenId,
    ]);
  });
  it("resolves a higher-rank search to physical specimens", () => {
    const searchDocuments = buildCatalogSearchArtifact(
      collection,
    ).documents.filter((document) => document.id === "rank:order:carnivora");
    const filtered = filterMapRecords(
      getCatalogModel(collection),
      buildMapProjection(collection),
      { ...defaultMapState, query: "Carnivora" },
      searchDocuments,
    );
    expect(filtered.records).toHaveLength(10);
    expect(
      new Set(filtered.records.map((record) => record.specimenId)).size,
    ).toBe(10);
  });

  it("keeps a matching unknown-coordinate record in the not-mapped group", () => {
    const fixture = structuredClone(collection);
    const specimen = fixture.specimens[0]!;
    specimen.location = {
      ...specimen.location,
      latitude: null,
      longitude: null,
      precision: "unknown",
      uncertaintyM: null,
    };
    const filtered = filterMapRecords(
      getCatalogModel(fixture),
      buildMapProjection(fixture),
      defaultMapState,
      null,
    );
    expect(filtered.notMapped.map((record) => record.specimenId)).toContain(
      specimen.specimenId,
    );
  });
});
