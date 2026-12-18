import { describe, expect, it } from "vitest";

import {
  catalogGroupHref,
  catalogStateIsActive,
  defaultCatalogState,
  parseCatalogState,
  serializeCatalogState,
} from "./catalogState";

describe("catalog URL state", () => {
  it("restores only known sources", () => {
    expect(
      serializeCatalogState(
        parseCatalogState("?source=community,unknown&sex=male"),
      ),
    ).toBe("source=community&sex=male");
    expect(parseCatalogState("?source=curator").source).toEqual(["curator"]);
  });
  it("starts with common names and preserves explicit family sections and rank links", () => {
    expect(parseCatalogState("").sort).toBe("common-name");
    expect(serializeCatalogState(parseCatalogState("?sort=browse"))).toBe(
      "sort=browse",
    );
    expect(catalogGroupHref({ rank: "class", slug: "birds" })).toBe(
      "/species?class=birds",
    );
    expect(catalogGroupHref({ rank: "family", slug: "canidae" })).toBe(
      "/species?scope=family%3Acanidae",
    );
  });
  it("keeps card size and photograph angle independent of filter state", () => {
    const display = parseCatalogState(
      "?mode=specimens&size=small&view=mandible-dorsal",
    );
    expect(serializeCatalogState(display)).toBe(
      "mode=specimens&size=small&view=mandible-dorsal",
    );
    expect(catalogStateIsActive(display)).toBe(false);
    expect(parseCatalogState("?size=giant&view=unknown")).toEqual(
      defaultCatalogState,
    );
  });
  it("restores model availability with other filters and omits inactive defaults", () => {
    const state = parseCatalogState("?mode=specimens&models=1&sex=male");
    expect(state.modelsOnly).toBe(true);
    expect(serializeCatalogState(state)).toBe(
      "mode=specimens&models=1&sex=male",
    );
    expect(parseCatalogState("?models=yes").modelsOnly).toBe(false);
    expect(serializeCatalogState(defaultCatalogState)).toBe("");
  });
  it("round-trips meaningful catalog state deterministically", () => {
    const state = parseCatalogState(
      "?massMax=900&mode=specimens&q=M%C3%A5rhund&condition=good,fair&scope=family:canidae&sort=skull-length&direction=descending",
    );
    expect(state).toEqual({
      ...defaultCatalogState,
      query: "Mårhund",
      mode: "specimens",
      scope: { rank: "family", slug: "canidae" },
      condition: ["fair", "good"],
      massMax: 900,
      sort: "skull-length",
      direction: "descending",
    });
    expect(serializeCatalogState(state)).toBe(
      "q=M%C3%A5rhund&mode=specimens&scope=family%3Acanidae&condition=fair%2Cgood&massMax=900&sort=skull-length&direction=descending",
    );
  });

  it("rejects malformed values while retaining numeric sorting in species mode", () => {
    expect(
      parseCatalogState(
        "?mode=unknown&scope=family:bad:slug&lengthMin=-2&sort=skull-mass&direction=sideways",
      ),
    ).toEqual({
      ...defaultCatalogState,
      sort: "skull-mass",
    });
  });
});
