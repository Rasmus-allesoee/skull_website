import { describe, expect, it } from "vitest";

import type { ModelCatalogCardRecord } from "./CatalogCards";
import { clearedFeatureFilters } from "./catalogFacets";
import {
  defaultModelCatalogState,
  matchesModelQuery,
  modelMatchesFilters,
  modelSearchText,
  parseModelCatalogState,
  serializeModelCatalogState,
  sortModelCards,
} from "./modelCatalogState";

function card(
  modelId: string,
  english: string,
  scientificName: string,
  length: number | null | "pending",
): ModelCatalogCardRecord {
  return {
    model: { modelId },
    taxon: {
      scientificName,
      names: { english, danish: null, aliases: [] },
      hierarchy: { className: "Mammalia", orderName: null, familyName: null },
    },
    specimen:
      length === "pending"
        ? null
        : {
            specimenId: `SPEC-${modelId.slice(-4)}`,
            sex: "male",
            recordSource: "collection",
            ageClass: "adult",
            condition: "good",
            acquisitionDate: { value: null, precision: "unknown" },
            preparation: { defleshing: { method: ["maceration"] } },
            measurements: {
              skullLength:
                length === null
                  ? { status: "not_recorded", value: null, unit: "mm" }
                  : { status: "measured", value: length, unit: "mm" },
              skullMass: { status: "not_recorded", value: null, unit: "g" },
            },
          },
  } as unknown as ModelCatalogCardRecord;
}

const fox = card("MODEL-0001", "Red fox", "Vulpes vulpes", 164);
const badger = card("MODEL-0002", "European badger", "Meles meles", "pending");
const hare = card("MODEL-0003", "European hare", "Lepus europaeus", 98);
const marten = card("MODEL-0004", "Beech marten", "Martes foina", null);

describe("3D catalog state", () => {
  it("restores a curator source filter with other facets", () => {
    const state = parseModelCatalogState("?source=curator&sex=male");
    expect(state.source).toEqual(["curator"]);
    expect(serializeModelCatalogState(state)).toContain("source=curator");
  });
  it("shares the Species catalog parameters and omits the name-sort default", () => {
    const state = parseModelCatalogState(
      "?q=Fox&sex=male&lengthMin=100&sort=skull-length&direction=descending",
    );
    expect(state).toEqual({
      ...defaultModelCatalogState,
      query: "Fox",
      sex: ["male"],
      lengthMin: 100,
      sort: "skull-length",
      direction: "descending",
    });
    expect(serializeModelCatalogState(state)).toBe(
      "q=Fox&sex=male&lengthMin=100&sort=skull-length&direction=descending",
    );
    expect(parseModelCatalogState("?sort=browse").sort).toBe("common-name");
    expect(serializeModelCatalogState(defaultModelCatalogState)).toBe("");
  });

  it("round trips card size and taxonomy without changing sort or search", () => {
    const query = "size=small&scope=family%3Acanidae";
    expect(
      serializeModelCatalogState(parseModelCatalogState("?" + query)),
    ).toBe(query);
  });
  it("matches every query word and hides pending scans only while filters are active", () => {
    expect(matchesModelQuery(modelSearchText(fox), "red VULPES")).toBe(true);
    expect(matchesModelQuery(modelSearchText(fox), "red badger")).toBe(false);
    expect(matchesModelQuery(modelSearchText(badger), "model-0002")).toBe(true);
    expect(modelMatchesFilters(badger, clearedFeatureFilters)).toBe(true);
    expect(
      modelMatchesFilters(badger, { ...clearedFeatureFilters, sex: ["male"] }),
    ).toBe(false);
    expect(
      modelMatchesFilters(fox, { ...clearedFeatureFilters, sex: ["male"] }),
    ).toBe(true);
  });

  it("reverses name sorts but keeps unrecorded measurements last", () => {
    const names = (cards: ModelCatalogCardRecord[]) =>
      cards.map(({ taxon }) => taxon.names.english);
    const cards = [fox, badger, hare, marten];
    expect(names(sortModelCards(cards, "common-name", "ascending"))).toEqual([
      "Beech marten",
      "European badger",
      "European hare",
      "Red fox",
    ]);
    expect(
      names(sortModelCards(cards, "scientific-name", "descending")),
    ).toEqual(["Red fox", "European badger", "Beech marten", "European hare"]);
    expect(names(sortModelCards(cards, "skull-length", "ascending"))).toEqual([
      "European hare",
      "Red fox",
      "Beech marten",
      "European badger",
    ]);
    expect(names(sortModelCards(cards, "skull-length", "descending"))).toEqual([
      "Red fox",
      "European hare",
      "Beech marten",
      "European badger",
    ]);
  });
});
