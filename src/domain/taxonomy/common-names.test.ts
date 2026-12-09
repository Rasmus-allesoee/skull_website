import { describe, expect, it } from "vitest";

import { collectionCommonName } from "./common-names";

describe("collection common names", () => {
  it("converts title-case names to the collection's sentence case", () => {
    expect(collectionCommonName("Harbour Porpoise")).toBe("Harbour porpoise");
    expect(collectionCommonName("Lesser Black-backed Gull")).toBe(
      "Lesser black-backed gull",
    );
    expect(collectionCommonName("Eurasian Eagle-Owl")).toBe(
      "Eurasian eagle-owl",
    );
    expect(collectionCommonName("Red-Necked Grebe")).toBe("Red-necked grebe");
  });

  it("keeps possessives, abbreviations and place adjectives capitalized", () => {
    expect(collectionCommonName("Daubenton's Bat")).toBe("Daubenton's bat");
    expect(collectionCommonName("Nathusius' Pipistrelle")).toBe(
      "Nathusius' pipistrelle",
    );
    expect(collectionCommonName("Lesser Egyptian Jerboa")).toBe(
      "Lesser Egyptian jerboa",
    );
    expect(collectionCommonName("Atlantic White-sided Dolphin")).toBe(
      "Atlantic white-sided dolphin",
    );
    expect(collectionCommonName("Mute Swan")).toBe("Mute swan");
  });

  it("leaves sentence-case names as written, apart from the first letter", () => {
    expect(collectionCommonName("European badger")).toBe("European badger");
    expect(collectionCommonName("marsvin")).toBe("Marsvin");
    expect(collectionCommonName("Rød ræv")).toBe("Rød ræv");
    expect(collectionCommonName("Razorbill")).toBe("Razorbill");
  });

  it("collapses spacing and treats empty names as missing", () => {
    expect(collectionCommonName("  Harbour   Seal ")).toBe("Harbour seal");
    expect(collectionCommonName("   ")).toBeNull();
    expect(collectionCommonName(null)).toBeNull();
    expect(collectionCommonName(undefined)).toBeNull();
  });
});
