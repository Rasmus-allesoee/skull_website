import { describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";
import {
  isReferenceSpecimen,
  isReferenceTaxon,
} from "../../../scripts/lib/reference-collection";

import {
  loadSpecimenSources,
  loadTaxonSources,
} from "../../../tests/fixtures/submissions/repository";
import {
  collectionTaxaFromCollection,
  collectionTaxaFromSources,
} from "./identification";

describe("collection taxa", () => {
  it("are the same from the compiled collection (browser) and from source files (ingest)", () => {
    // getCollection() is the reference collection in unit tests.
    const fromSources = collectionTaxaFromSources(
      loadTaxonSources().filter((taxon) => isReferenceTaxon(taxon.taxon_id)),
      loadSpecimenSources().filter((specimen) =>
        isReferenceSpecimen(specimen.specimen_id),
      ),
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
