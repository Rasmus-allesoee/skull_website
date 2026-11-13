import { getCollection } from "@/data/collection";
import { getModels } from "@/data/models";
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

function modelLinks() {
  return new Map(getModels().map((model) => [model.specimenId, model.href]));
}
function modelSpecimens(
  cards: SpecimenCardRecord[],
  links: Map<string, string>,
) {
  return cards.map((card) => ({
    ...card,
    modelHref: links.get(card.specimen.specimenId),
  }));
}
function modelTaxa(cards: TaxonCardRecord[], links: Map<string, string>) {
  return cards.map((card) => ({
    ...card,
    specimens: modelSpecimens(card.specimens, links),
  }));
}
export function getCatalog() {
  const catalog = getCatalogModel(getCollection());
  const links = modelLinks();
  return {
    ...catalog,
    taxa: modelTaxa(catalog.taxa, links),
    specimens: modelSpecimens(catalog.specimens, links),
  };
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
    ? { ...landing, taxa: modelTaxa(landing.taxa, modelLinks()) }
    : null;
}

export function getRelatedTaxa(taxonId: string) {
  const related = getTaxonSuggestions(getCollection(), taxonId);
  const links = modelLinks();
  return {
    sameFamily: modelTaxa(related.sameFamily, links),
    collectionWide: modelTaxa(related.collectionWide, links),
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
    "/methodology",
    "/guides/skull-preparation",
    "/privacy",
    ...catalog.taxonomyNodes.map((node) => taxonomyHref(node.rank, node.slug)),
    ...catalog.taxa.map(({ href }) => href),
    ...specimenPaths,
  ].sort((first, second) => first.localeCompare(second, "en"));
}
