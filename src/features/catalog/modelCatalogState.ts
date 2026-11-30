import type { SortDirection } from "@/domain/catalog/queries";
import { normalizeSearchText } from "@/domain/search/documents";

import type { ModelCatalogCardRecord } from "./CatalogCards";
import {
  hasFeatureFilters,
  pickFeatureFilters,
  specimenMatchesFilters,
  type CatalogFeatureFilters,
} from "./catalogFacets";
import {
  defaultCatalogState,
  parseCatalogState,
  serializeCatalogState,
} from "./catalogState";

/**
 * URL state for `/3d`. It shares the Species catalog's parameter names
 * (`q`, the filter facets and ranges, `sort`, `direction`), but sorts the
 * flat model grid by name by default rather than in family groups.
 */
export const modelCatalogSorts = [
  "common-name",
  "scientific-name",
  "skull-length",
  "skull-mass",
] as const;
export type ModelCatalogSort = (typeof modelCatalogSorts)[number];

export interface ModelCatalogState extends CatalogFeatureFilters {
  query: string;
  sort: ModelCatalogSort;
  direction: SortDirection;
}

export const defaultModelCatalogState: ModelCatalogState = {
  ...pickFeatureFilters(defaultCatalogState),
  query: "",
  sort: "common-name",
  direction: "ascending",
};

export function parseModelCatalogState(search: string): ModelCatalogState {
  const parsed = parseCatalogState(search);
  const sort = new URLSearchParams(search).get("sort");
  return {
    ...pickFeatureFilters(parsed),
    query: parsed.query,
    sort: modelCatalogSorts.includes(sort as ModelCatalogSort)
      ? (sort as ModelCatalogSort)
      : "common-name",
    direction: parsed.direction,
  };
}

export function serializeModelCatalogState(state: ModelCatalogState): string {
  const parameters = new URLSearchParams(
    serializeCatalogState({
      ...defaultCatalogState,
      ...pickFeatureFilters(state),
      query: state.query,
      direction: state.direction,
    }),
  );
  if (state.sort !== "common-name") {
    const direction = parameters.get("direction");
    parameters.delete("direction");
    parameters.set("sort", state.sort);
    if (direction) parameters.set("direction", direction);
  }
  return parameters.toString();
}

export function modelCatalogStateIsActive(state: ModelCatalogState): boolean {
  return serializeModelCatalogState(state).length > 0;
}

/** Lower-case text a query is matched against, word by word. */
export function modelSearchText({
  model,
  taxon,
  specimen,
}: ModelCatalogCardRecord): string {
  return normalizeSearchText(
    [
      taxon.names.english,
      taxon.names.danish,
      taxon.scientificName,
      taxon.hierarchy.className,
      taxon.hierarchy.orderName,
      taxon.hierarchy.familyName,
      ...taxon.names.aliases,
      model.modelId,
      specimen?.specimenId,
    ]
      .filter(Boolean)
      .join(" "),
  );
}

export function matchesModelQuery(text: string, query: string): boolean {
  return normalizeSearchText(query)
    .split(" ")
    .filter(Boolean)
    .every((token) => text.includes(token));
}

/**
 * A scan without a linked specimen record has no recorded facts yet, so it
 * matches only while no physical filter is active.
 */
export function modelMatchesFilters(
  card: ModelCatalogCardRecord,
  filters: CatalogFeatureFilters,
): boolean {
  return card.specimen
    ? specimenMatchesFilters(card.specimen, filters)
    : !hasFeatureFilters(filters);
}

const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Name sorts reverse fully; measurement sorts keep unrecorded scans last. */
export function sortModelCards<T extends ModelCatalogCardRecord>(
  cards: readonly T[],
  sort: ModelCatalogSort,
  direction: SortDirection,
): T[] {
  const sign = direction === "descending" ? -1 : 1;
  const commonName = ({ taxon }: T) =>
    taxon.names.english ?? taxon.scientificName;
  const byName = (first: T, second: T) =>
    names.compare(commonName(first), commonName(second)) ||
    names.compare(first.model.modelId, second.model.modelId);
  return cards.toSorted((first, second) => {
    if (sort === "skull-length" || sort === "skull-mass") {
      const key = sort === "skull-length" ? "skullLength" : "skullMass";
      const a = first.specimen?.measurements[key].value ?? null;
      const b = second.specimen?.measurements[key].value ?? null;
      if (a === null || b === null) {
        return a === b ? byName(first, second) : a === null ? 1 : -1;
      }
      return sign * (a - b) || byName(first, second);
    }
    if (sort === "scientific-name") {
      return (
        sign *
        (names.compare(
          first.taxon.scientificName,
          second.taxon.scientificName,
        ) || names.compare(first.model.modelId, second.model.modelId))
      );
    }
    return sign * byName(first, second);
  });
}
