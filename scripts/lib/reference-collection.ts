import type { CompiledCollection } from "../../src/domain/content/types";

/**
 * The tests' frozen collection: the records that existed when the tests' exact
 * counts, search results and layouts were written (16 taxa and 19 specimens,
 * 2026-12-10). The golden ingest cases keep their own, older baseline
 * (`goldenBaseline` in `tests/fixtures/submissions/repository.ts`).
 *
 * Publication adds records on its own (submission plan section 8.3), and its
 * pull request merges itself once CI passes, so no test may change when the
 * live collection grows:
 *
 * - unit tests get it from every loader (`src/test/setup.ts`);
 * - browser tests run against a build of it
 *   (`SKULL_TEST_COLLECTION=reference pnpm build`).
 *
 * `pnpm validate:content`, `pnpm validate:media` and the ordinary build still
 * check every live record. Records are never deleted, so the reference stays
 * reproducible from the repository.
 *
 * Move these IDs only together with the expectations that depend on them.
 */
export const referenceCollection = {
  lastTaxonId: "TAX-0016",
  lastSpecimenId: "SPEC-0019",
} as const;

/** IDs are zero-padded, so they compare as text. */
export function isReferenceTaxon(taxonId: string): boolean {
  return taxonId <= referenceCollection.lastTaxonId;
}

export function isReferenceSpecimen(specimenId: string): boolean {
  return specimenId <= referenceCollection.lastSpecimenId;
}

/** Keeps only the reference records, so later publications are invisible. */
export function toReferenceCollection(
  collection: CompiledCollection,
): CompiledCollection {
  return {
    ...collection,
    taxa: collection.taxa.filter((taxon) => isReferenceTaxon(taxon.taxonId)),
    specimens: collection.specimens.filter((specimen) =>
      isReferenceSpecimen(specimen.specimenId),
    ),
    media: collection.media.filter((asset) =>
      isReferenceSpecimen(asset.specimenId),
    ),
    profiles: collection.profiles.filter((profile) =>
      isReferenceTaxon(profile.taxonId),
    ),
  };
}

/** Whether a compiled collection holds nothing beyond the reference. */
export function isReferenceOnly(collection: CompiledCollection): boolean {
  return (
    collection.taxa.every((taxon) => isReferenceTaxon(taxon.taxonId)) &&
    collection.specimens.every((specimen) =>
      isReferenceSpecimen(specimen.specimenId),
    )
  );
}
