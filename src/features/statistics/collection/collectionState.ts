import type { StatisticsSkull } from "@/data/collectionStatistics";
import { normalizeSearchText } from "@/domain/search/documents";
import {
  againstChoices,
  expectedMass,
  measureIds,
  type Against,
  type MeasureId,
  type WeightTrend,
} from "@/domain/statistics/collection";
import {
  clearedFeatureFilters,
  pickFeatureFilters,
  specimenMatchesFilters,
  type CatalogFeatureFilters,
} from "@/features/catalog/catalogFacets";
import {
  defaultCatalogState,
  parseCatalogState,
  serializeCatalogState,
} from "@/features/catalog/catalogState";

/** The four questions the stage answers with the same photographs. */
export const statisticsViews = ["species", "size", "weight", "shape"] as const;
export type StatisticsView = (typeof statisticsViews)[number];

export const sortLabels = {
  unusual: "Most unusual",
  standing: "Size for its species",
  length: "Length",
  width: "Width",
  mass: "Weight",
  trend: "Weight for its length",
  ratio: "Width ÷ length",
  name: "Name",
} as const;
export type StatisticsSort = keyof typeof sortLabels;

const recorded: StatisticsSort[] = [
  "length",
  "width",
  "mass",
  "trend",
  "ratio",
  "name",
];
/** Sorts per question; the first is where the table starts. */
export const viewSorts: Record<StatisticsView, StatisticsSort[]> = {
  species: ["unusual", "standing", "name"],
  size: recorded,
  weight: ["mass", ...recorded.filter((sort) => sort !== "mass")],
  shape: ["ratio", ...recorded.filter((sort) => sort !== "ratio")],
};

export interface StatisticsState extends CatalogFeatureFilters {
  query: string;
  classSlug: string | null;
  view: StatisticsView;
  measure: MeasureId;
  against: Against;
  sort: StatisticsSort;
  /** Names start at A and everything else at the largest. */
  reversed: boolean;
  /** A skull a link points out, until the visitor picks another. */
  skull: string | null;
}

export const defaultStatisticsState: StatisticsState = {
  ...clearedFeatureFilters,
  query: "",
  classSlug: null,
  view: "species",
  measure: "length",
  against: "own",
  sort: "unusual",
  reversed: false,
  skull: null,
};

const oneOf = <T extends string>(
  choices: readonly T[],
  value: string | null,
  fallback: T,
) => choices.find((choice) => choice === value) ?? fallback;

/** The filters share their parameter names with the Species catalog. */
export function parseStatisticsState(search: string): StatisticsState {
  const parameters = new URLSearchParams(search);
  const shared = parseCatalogState(search);
  const view = oneOf(statisticsViews, parameters.get("show"), "species");
  const skull = parameters.get("skull");
  return {
    ...pickFeatureFilters(shared),
    query: shared.query,
    classSlug: shared.classSlug,
    view,
    measure: oneOf(measureIds, parameters.get("measure"), "length"),
    against: oneOf(againstChoices, parameters.get("against"), "own"),
    sort: oneOf(viewSorts[view], parameters.get("order"), viewSorts[view][0]!),
    reversed: parameters.get("reversed") === "1",
    skull: skull && /^SPEC-\d{4,}$/.test(skull) ? skull : null,
  };
}

export function serializeStatisticsState(state: StatisticsState): string {
  const parameters = new URLSearchParams(
    serializeCatalogState({
      ...defaultCatalogState,
      ...pickFeatureFilters(state),
      query: state.query,
      classSlug: state.classSlug,
    }),
  );
  if (state.view !== "species") parameters.set("show", state.view);
  if (state.measure !== "length") parameters.set("measure", state.measure);
  if (state.against !== "own") parameters.set("against", state.against);
  if (state.sort !== viewSorts[state.view][0])
    parameters.set("order", state.sort);
  if (state.reversed) parameters.set("reversed", "1");
  if (state.skull) parameters.set("skull", state.skull);
  return parameters.toString();
}

/** Opens another question with its own first sort. */
export const withView = (
  state: StatisticsState,
  view: StatisticsView,
): StatisticsState => ({
  ...state,
  view,
  sort: viewSorts[view][0]!,
  reversed: false,
});

export function matchesText(skull: StatisticsSkull, query: string) {
  const text = normalizeSearchText(
    [skull.name, skull.scientificName, skull.id, ...skull.aliases].join(" "),
  );
  return normalizeSearchText(query)
    .split(" ")
    .filter(Boolean)
    .every((word) => text.includes(word));
}

/** Search and class; the filter counts add the facets one at a time. */
export const matchesScope = (
  skull: StatisticsSkull,
  { query, classSlug }: Pick<StatisticsState, "query" | "classSlug">,
) => (!classSlug || skull.classSlug === classSlug) && matchesText(skull, query);

export const matchesState = (skull: StatisticsSkull, state: StatisticsState) =>
  matchesScope(skull, state) && specimenMatchesFilters(skull, state);

export type Trends = Readonly<Record<string, WeightTrend | null>>;

export const ratioOf = ({ width, length }: StatisticsSkull) =>
  width && length ? width / length : null;

/** What a skull of this length usually weighs within its own class. */
export function usualMass(skull: StatisticsSkull, trends: Trends) {
  const trend = trends[skull.classSlug];
  return trend && skull.length ? expectedMass(trend, skull.length) : null;
}

/** Weight relative to the usual one: 1.4 is 40% heavier. */
export function relativeMass(skull: StatisticsSkull, trends: Trends) {
  const usual = usualMass(skull, trends);
  return usual && skull.mass ? skull.mass / usual : null;
}

/** Whether a view can place the skull on the stage. */
export function isShown(
  skull: StatisticsSkull,
  { view, measure }: Pick<StatisticsState, "view" | "measure">,
) {
  switch (view) {
    case "species":
      return Boolean(skull.standings[measure]);
    case "size":
      return Boolean(skull.length && skull.photos.lateral.millimetres);
    case "weight":
      return Boolean(skull.mass && skull.length);
    case "shape":
      return ratioOf(skull) !== null && skull.photos.dorsal !== null;
  }
}

const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function sortSkulls(
  skulls: readonly StatisticsSkull[],
  {
    sort,
    reversed,
    measure,
    against,
  }: Pick<StatisticsState, "sort" | "reversed" | "measure" | "against">,
  trends: Trends,
): StatisticsSkull[] {
  const position = (skull: StatisticsSkull) =>
    skull.standings[measure]?.positions[against].deviations ?? null;
  const value = (skull: StatisticsSkull): number | null => {
    switch (sort) {
      case "unusual": {
        const deviations = position(skull);
        return deviations === null ? null : Math.abs(deviations);
      }
      case "standing":
        return position(skull);
      case "length":
      case "width":
      case "mass":
        return skull[sort];
      case "ratio":
        return ratioOf(skull);
      case "trend":
        return relativeMass(skull, trends);
      case "name":
        return 0;
    }
  };
  // Young skulls measured against adults say little about being unusual.
  const group = (skull: StatisticsSkull) =>
    value(skull) === null
      ? 2
      : sort === "unusual" && skull.standings[measure]!.againstAdults
        ? 1
        : 0;
  const sign = reversed ? -1 : 1;
  const byName = (a: StatisticsSkull, b: StatisticsSkull) =>
    names.compare(a.name, b.name) || names.compare(a.id, b.id);
  return skulls.toSorted(
    (a, b) =>
      group(a) - group(b) ||
      sign * ((value(b) ?? 0) - (value(a) ?? 0)) ||
      (sort === "name" ? sign : 1) * byName(a, b),
  );
}
