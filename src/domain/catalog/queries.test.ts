import { beforeAll, describe, expect, it } from "vitest";

import { currentPhotoHostOrigin } from "@/config/photos";
import { getCollection } from "@/data/collection";
import { scientificIdentificationParts } from "@/domain/content/display";
import type {
  CompiledCollection,
  MediaAsset,
  SpecimenRecord,
  TaxonRecord,
} from "@/domain/content/types";

import { buildMapProjection } from "@/domain/map/projection";
import { buildCatalogSearchArtifact } from "@/domain/search/documents";

import type { CatalogTaxonomyBranch } from "./queries";
import {
  getCatalogModel,
  getSpecimenCardRecords,
  getTaxonLineage,
  getTaxonSuggestions,
  getTaxonomyLanding,
  resolvePublishedTaxonSlug,
  specimenRoutes,
} from "./queries";

let baseline: CompiledCollection;

beforeAll(() => {
  baseline = getCollection();
});

describe("catalog queries", () => {
  it("builds deterministic taxonomy landings and real counts", () => {
    const catalog = getCatalogModel(baseline);
    expect(catalog.taxonCount).toBe(16);
    expect(catalog.specimenCount).toBe(19);
    expect(catalog.rankCounts).toEqual({
      species: 14,
      genusLevelRecords: 2,
      familyLevelRecords: 0,
      classes: 2,
      orders: 7,
      families: 12,
      genera: 16,
    });
    expect(catalog.taxonomyTree).toHaveLength(2);

    const classLanding = getTaxonomyLanding(baseline, "class", "mammals")!;
    expect(classLanding.children.map((node) => node.slug)).toEqual([
      "carnivora",
      "cetacea",
      "lagomorpha",
      "soricomorpha",
    ]);
    expect(
      classLanding.descendantGroups.family?.some(
        (node) => node.slug === "canidae",
      ),
    ).toBe(true);
    expect(
      classLanding.taxa.find((card) => card.taxon.taxonId === "TAX-0001")
        ?.defaultSpecimen.specimenId,
    ).toBe("SPEC-0001");
  });

  it("keeps drafts out and counts multiple published specimens", () => {
    const collection = cloneCollection();
    collection.specimens.push(
      specimenFromBaseline("SPEC-9998", "TAX-0001", "published"),
      specimenFromBaseline("SPEC-9999", "TAX-0001", "draft"),
    );
    collection.media.push(mediaFromBaseline("SPEC-9998"));

    const catalog = getCatalogModel(collection);
    expect(catalog.specimenCount).toBe(20);
    expect(
      catalog.taxa.find((card) => card.taxon.taxonId === "TAX-0001")
        ?.specimenCount,
    ).toBe(2);
    const specimenIds = getSpecimenCardRecords(collection).map(
      (card) => card.specimen.specimenId,
    );
    expect(specimenIds).toContain("SPEC-9998");
    expect(specimenIds).not.toContain("SPEC-9999");
  });

  it("routes only historical pairs directly to the current specimen, including archived aliases", () => {
    const collection = cloneCollection();
    const [current, former, earlier, other] = collection.taxa;
    const specimen = collection.specimens.find(
      (s) => s.taxonId === current!.taxonId,
    )!;
    former!.publicationStatus = "archived";
    former!.previousSlugs = ["before-renaming"];
    current!.previousSlugs = ["current-alias"];
    specimen.previousTaxonIds = [earlier!.taxonId, former!.taxonId];
    const routes = specimenRoutes(collection).filter(
      (route) => route.specimenId === specimen.specimenId,
    );
    expect(routes.filter((r) => r.redirect).map((r) => r.taxonSlug)).toEqual([
      "current-alias",
      earlier!.slug,
      former!.slug,
      "before-renaming",
    ]);
    expect(
      routes.every((r) => r.taxon === current && r.taxonSlug !== other!.slug),
    ).toBe(true);
    expect(resolvePublishedTaxonSlug(collection, former!.slug)).toBeNull();
    specimen.publicationStatus = "archived";
    expect(
      specimenRoutes(collection).some(
        (route) => route.specimenId === specimen.specimenId,
      ),
    ).toBe(false);
  });

  it("resolves previous slugs without changing stable identity", () => {
    const collection = cloneCollection();
    collection.taxa[0] = {
      ...collection.taxa[0]!,
      previousSlugs: ["old-raccoon-dog"],
    };

    expect(resolvePublishedTaxonSlug(collection, "raccoon-dog")).toEqual(
      expect.objectContaining({ redirect: false }),
    );
    expect(resolvePublishedTaxonSlug(collection, "old-raccoon-dog")).toEqual(
      expect.objectContaining({
        redirect: true,
        taxon: expect.objectContaining({ taxonId: "TAX-0001" }),
      }),
    );
  });

  it("keeps related groups stable, bounded, deduplicated, and current-free", () => {
    const collection = cloneCollection();
    for (let index = 2; index <= 9; index += 1) {
      const stableIndex = 1000 + index;
      const taxonId = `TAX-${String(stableIndex).padStart(4, "0")}`;
      const specimenId = `SPEC-${String(stableIndex).padStart(4, "0")}`;
      collection.taxa.push(
        taxonFromBaseline(taxonId, specimenId, {
          slug: `test-taxon-${stableIndex}`,
          familyName: index <= 5 ? "Canidae" : "Felidae",
          familySlug: index <= 5 ? "canidae" : "felidae",
        }),
      );
      collection.specimens.push(specimenFromBaseline(specimenId, taxonId));
      collection.media.push(mediaFromBaseline(specimenId));
    }

    const first = getTaxonSuggestions(collection, "TAX-0001");
    const second = getTaxonSuggestions(collection, "TAX-0001");
    const sameFamilyIds = first.sameFamily.map((card) => card.taxon.taxonId);
    const collectionWideIds = first.collectionWide.map(
      (card) => card.taxon.taxonId,
    );

    expect(first).toEqual(second);
    expect(first.sameFamily).toHaveLength(3);
    expect(first.collectionWide).toHaveLength(3);
    expect([...sameFamilyIds, ...collectionWideIds]).not.toContain("TAX-0001");
    expect(new Set([...sameFamilyIds, ...collectionWideIds]).size).toBe(6);
  });
});

describe("family-level identifications", () => {
  it("attach to their family in the tree, list, search and map", () => {
    const collection = cloneCollection();
    const larus = collection.taxa.find(
      (taxon) => taxon.hierarchy.familySlug === "laridae",
    )!;
    const familyTaxon: TaxonRecord = {
      ...structuredClone(larus),
      taxonId: "TAX-9100",
      slug: "laridae-indet",
      rank: "family",
      identificationQualifier: "indet",
      scientificName: "Laridae",
      names: { english: "Gull or tern", danish: null, aliases: [] },
      hierarchy: { ...larus.hierarchy, genusName: null, genusSlug: null },
      defaultSpecimenId: "SPEC-9100",
      previousSlugs: [],
    };
    collection.taxa.push(familyTaxon);
    collection.specimens.push(specimenFromBaseline("SPEC-9100", "TAX-9100"));
    collection.media.push(mediaFromBaseline("SPEC-9100"));

    const catalog = getCatalogModel(collection);
    expect(catalog.rankCounts).toEqual(
      expect.objectContaining({
        species: 14,
        genusLevelRecords: 2,
        familyLevelRecords: 1,
        families: 12,
        genera: 16,
      }),
    );
    expect(getTaxonLineage(familyTaxon).map(({ rank }) => rank)).toEqual([
      "class",
      "order",
      "family",
    ]);

    const familyNode = catalog.taxonomyNodes.find(
      (node) => node.rank === "family" && node.slug === "laridae",
    )!;
    expect(familyNode.taxonIds).toEqual(
      expect.arrayContaining([larus.taxonId, "TAX-9100"]),
    );
    expect(
      catalog.taxonomyNodes.some(
        (node) => node.rank === "genus" && node.taxonIds.includes("TAX-9100"),
      ),
    ).toBe(false);

    // The drawer and the no-JavaScript list share this tree: the family lists
    // the family-level taxon itself, while Larus sp. stays under its genus.
    const familyBranch = findBranch(
      catalog.taxonomyBrowserTree,
      "family",
      "laridae",
    )!;
    expect(familyBranch.taxa.map((card) => card.taxon.taxonId)).toEqual([
      "TAX-9100",
    ]);
    const genusTaxa = familyBranch.children.flatMap((child) =>
      child.taxa.map((card) => card.taxon.taxonId),
    );
    expect(genusTaxa).toContain(larus.taxonId);
    expect(genusTaxa).not.toContain("TAX-9100");
    expect(
      catalog.taxa.find((card) => card.taxon.taxonId === "TAX-9100")?.href,
    ).toBe("/species/laridae-indet");
    expect(
      getTaxonomyLanding(collection, "family", "laridae")?.taxa.map(
        (card) => card.taxon.taxonId,
      ),
    ).toEqual(expect.arrayContaining([larus.taxonId, "TAX-9100"]));

    const search = buildCatalogSearchArtifact(collection);
    const byId = new Map(
      search.documents.map((document) => [document.id, document]),
    );
    expect(byId.get("taxon:TAX-9100")?.scientificName).toBe(
      "Laridae, genus undetermined",
    );
    expect(byId.get("specimen:SPEC-9100")?.scientificName).toBe(
      "Laridae, genus undetermined",
    );
    expect(byId.get("rank:family:laridae")?.taxonIds).toContain("TAX-9100");

    const mapRecord = buildMapProjection(collection).records.find(
      (record) => record.specimenId === "SPEC-9100",
    )!;
    expect(mapRecord).toEqual(
      expect.objectContaining({
        scientificName: "Laridae, genus undetermined",
        familyName: "Laridae",
        genusName: null,
      }),
    );

    expect(scientificIdentificationParts(familyTaxon)).toEqual({
      name: "Laridae",
      italic: false,
      qualifier: ", genus undetermined",
    });
    expect(scientificIdentificationParts(larus)).toEqual({
      name: larus.scientificName,
      italic: true,
      qualifier: " sp.",
    });
  });
});

function findBranch(
  branches: CatalogTaxonomyBranch[],
  rank: string,
  slug: string,
): CatalogTaxonomyBranch | null {
  for (const branch of branches) {
    if (branch.node.rank === rank && branch.node.slug === slug) return branch;
    const nested = findBranch(branch.children, rank, slug);
    if (nested) return nested;
  }
  return null;
}

function cloneCollection(): CompiledCollection {
  return structuredClone(baseline);
}

function specimenFromBaseline(
  specimenId: string,
  taxonId: string,
  publicationStatus: SpecimenRecord["publicationStatus"] = "published",
): SpecimenRecord {
  return {
    ...structuredClone(baseline.specimens[0]!),
    specimenId,
    taxonId,
    publicationStatus,
  };
}

function taxonFromBaseline(
  taxonId: string,
  defaultSpecimenId: string,
  options: {
    slug: string;
    familyName: string;
    familySlug: string;
  },
): TaxonRecord {
  const source = structuredClone(baseline.taxa[0]!);
  return {
    ...source,
    taxonId,
    slug: options.slug,
    scientificName: `Testus ${options.slug}`,
    names: { english: `Test taxon ${taxonId}`, danish: null, aliases: [] },
    hierarchy: {
      ...source.hierarchy,
      familyName: options.familyName,
      familySlug: options.familySlug,
      genusName: `Testus${taxonId}`,
      genusSlug: `testus-${taxonId.toLocaleLowerCase("en")}`,
    },
    defaultSpecimenId,
    previousSlugs: [],
  };
}

function mediaFromBaseline(specimenId: string): MediaAsset {
  return {
    ...structuredClone(
      baseline.media.find((asset) => asset.view === "lateral")!,
    ),
    specimenId,
    publicPath: `${currentPhotoHostOrigin}/specimens/${specimenId}/lateral-000000000000/3200.webp`,
  };
}
