import { describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";
import { referenceSources } from "../../../scripts/lib/reference-collection";
import {
  collectionTaxaFromCollection,
  collectionTaxaFromSources,
} from "./identification";

describe("collection taxa", () => {
  it("are the same from the compiled collection (browser) and from source files (ingest)", () => {
    // getCollection() is the reference collection in unit tests.
    const fromSources = collectionTaxaFromSources(
      referenceSources().taxa,
      referenceSources().specimens,
    );
    const fromCollection = collectionTaxaFromCollection(getCollection());
    const byId = <T extends { taxonId: string }>(list: T[]) =>
      [...list].sort((left, right) =>
        left.taxonId.localeCompare(right.taxonId),
      );
    expect(byId(fromCollection)).toEqual(byId(fromSources));
    expect(fromCollection.length).toBeGreaterThan(0);
  });
});
