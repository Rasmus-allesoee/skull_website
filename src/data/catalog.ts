import { getCollection } from "@/data/collection";
import { getModels } from "@/data/models";
import { turntableMedia, type ModelCardMedia } from "@/domain/models/model";
import type { CanonicalView, MediaAsset } from "@/domain/content/types";
import type {
  SpecimenCardRecord,
  TaxonCardRecord,
} from "@/domain/catalog/queries";

import {
  getCatalogModel,
  getSpecimenCardRecords,
  getTaxonSuggestions,
  getTaxonomyLanding,
  getTaxonomyNodes,
  taxonomyHref,
  type TaxonomyRank,
} from "@/domain/catalog/queries";

function specimenModels() {
  return new Map<string, ModelCardMedia>(
    getModels().flatMap(({ specimenId, modelId, href, poster, turntable }) =>
      specimenId && poster
        ? [
            [
              specimenId,
              {
                modelId,
                href,
                poster,
                turntable: turntableMedia({ turntable }),
              },
            ],
          ]
        : [],
    ),
  );
}
function modelSpecimens(
  cards: SpecimenCardRecord[],
  models: Map<string, ModelCardMedia>,
) {
  return cards.map((card) => ({
    ...card,
    model: models.get(card.specimen.specimenId),
  }));
}
function modelTaxa(
  cards: TaxonCardRecord[],
  models: Map<string, ModelCardMedia>,
) {
  return cards.map((card) => ({
    ...card,
    specimens: modelSpecimens(card.specimens, models),
  }));
}
export function getCatalog(collection = getCollection()) {
  const catalog = getCatalogModel(collection);
  const models = specimenModels();
  return {
    ...catalog,
    taxa: modelTaxa(catalog.taxa, models),
    specimens: modelSpecimens(catalog.specimens, models),
  };
}

/** Only /species offers synchronized photo views. Keep the silhouette paths
 * used by Home and Compare out of the serialized catalog. */
export function getSpeciesCatalog() {
  const collection = getCollection();
  const media = collection.media.map((asset) => ({
    ...asset,
    hitPath: undefined,
  }));
  const catalog = getCatalog({ ...collection, media });
  const published = new Set(
    catalog.specimens.map(({ specimen }) => specimen.specimenId),
  );
  const alternatives: Partial<
    Record<CanonicalView, Record<string, MediaAsset>>
  > = {};
  for (const asset of media) {
    if (asset.view === "lateral" || !published.has(asset.specimenId)) continue;
    const photos = (alternatives[asset.view] ??= {});
    photos[asset.specimenId] = asset;
  }
  return { catalog, alternatives };
}

export function getTaxonomyStaticParams() {
  return getTaxonomyNodes(getCollection()).map((node) => ({
    rank: node.rank,
    slug: node.slug,
  }));
}

export function getRankLanding(rank: TaxonomyRank, slug: string) {
  const landing = getTaxonomyLanding(getCollection(), rank, slug);
  return landing
    ? { ...landing, taxa: modelTaxa(landing.taxa, specimenModels()) }
    : null;
}

export function getRelatedTaxa(taxonId: string) {
  const related = getTaxonSuggestions(getCollection(), taxonId);
  const models = specimenModels();
  return {
    sameFamily: modelTaxa(related.sameFamily, models),
    collectionWide: modelTaxa(related.collectionWide, models),
  };
}

export function getGeographicSpecimens() {
  const collection = getCollection();
  return getSpecimenCardRecords(collection).filter(
    ({ specimen }) =>
      specimen.location.latitude !== null &&
      specimen.location.longitude !== null &&
      specimen.location.precision !== "unknown",
  );
}

export function getPublicRoutePaths(): string[] {
  const collection = getCollection();
  const catalog = getCatalogModel(collection);
  const specimenPaths = getSpecimenCardRecords(collection).map(
    ({ href }) => href,
  );
  return [
    "/",
    "/species",
    "/map",
    "/compare",
    "/statistics",
    "/methodology",
    "/methodology/birds",
    "/guides/skull-preparation",
    "/privacy",
    "/contribute",
    "/contribute/photo-guide",
    "/contribute/data-guide",
    "/contribute/terms",
    ...catalog.taxonomyNodes.map((node) => taxonomyHref(node.rank, node.slug)),
    ...catalog.taxa.map(({ href }) => href),
    ...specimenPaths,
  ].sort((first, second) => first.localeCompare(second, "en"));
}
