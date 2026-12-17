import { humanizeToken } from "@/domain/content/display";
import type { SpecimenRecord } from "@/domain/content/types";

import type { CatalogState } from "./catalogState";

/**
 * The physical-skull filters shared by the Species catalog, the map and the
 * 3D catalog: five recorded facets and two measurement ranges.
 */
export type CatalogFeatureFilters = Pick<
  CatalogState,
  | "source"
  | "sex"
  | "age"
  | "condition"
  | "preparation"
  | "lengthMin"
  | "lengthMax"
  | "massMin"
  | "massMax"
>;

export const facetKeys = [
  "source",
  "sex",
  "age",
  "condition",
  "preparation",
] as const;
export type FacetKey = (typeof facetKeys)[number];

export const clearedFeatureFilters: CatalogFeatureFilters = {
  source: [],
  sex: [],
  age: [],
  condition: [],
  preparation: [],
  lengthMin: null,
  lengthMax: null,
  massMin: null,
  massMax: null,
};

/** The recorded specimen fields the filters read. */
export interface FilterableSpecimen {
  recordSource: SpecimenRecord["recordSource"];
  sex: string;
  ageClass: string;
  condition: string;
  preparation: { defleshing: { method: readonly string[] } };
  measurements: Pick<
    SpecimenRecord["measurements"],
    "skullLength" | "skullMass"
  >;
}

export interface CatalogFilterOption {
  value: string;
  /** Specimens with this value that also match every other active choice. */
  count: number;
}

export type CatalogFilterOptions = Record<FacetKey, CatalogFilterOption[]>;

/** Smallest and largest recorded value, shown as the range placeholders. */
export interface CatalogFilterBounds {
  length: [number, number] | null;
  mass: [number, number] | null;
}

export function facetValues(
  specimen: FilterableSpecimen,
  facet: FacetKey,
): readonly string[] {
  switch (facet) {
    case "source":
      return [specimen.recordSource === "collection" ? "curator" : "community"];
    case "sex":
      return [specimen.sex];
    case "age":
      return [specimen.ageClass];
    case "condition":
      return [specimen.condition];
    case "preparation":
      return specimen.preparation.defleshing.method;
  }
}

export function hasFeatureFilters(filters: CatalogFeatureFilters): boolean {
  return activeFilterCount(filters) > 0;
}

/** Selected values plus set range ends, as shown on the Filters button. */
export function activeFilterCount(filters: CatalogFeatureFilters): number {
  return (
    facetKeys.reduce((total, facet) => total + filters[facet].length, 0) +
    [
      filters.lengthMin,
      filters.lengthMax,
      filters.massMin,
      filters.massMax,
    ].filter((value) => value !== null).length
  );
}

/**
 * A specimen matches when each active facet includes one of its values and
 * each active range contains its recorded measurement. An unrecorded
 * measurement never satisfies a range; it is not treated as zero.
 */
export function specimenMatchesFilters(
  specimen: FilterableSpecimen,
  filters: CatalogFeatureFilters,
): boolean {
  for (const facet of facetKeys) {
    const selected = filters[facet];
    if (
      selected.length > 0 &&
      !facetValues(specimen, facet).some((value) => selected.includes(value))
    ) {
      return false;
    }
  }
  return (
    measurementMatchesRange(
      specimen.measurements.skullLength,
      filters.lengthMin,
      filters.lengthMax,
    ) &&
    measurementMatchesRange(
      specimen.measurements.skullMass,
      filters.massMin,
      filters.massMax,
    )
  );
}

function measurementMatchesRange(
  measurement: FilterableSpecimen["measurements"]["skullLength"],
  minimum: number | null,
  maximum: number | null,
): boolean {
  if (minimum === null && maximum === null) return true;
  if (measurement.value === null) return false;
  return (
    (minimum === null || measurement.value >= minimum) &&
    (maximum === null || measurement.value <= maximum)
  );
}

/**
 * Every value recorded in the collection, in a natural order, counted among
 * the specimens returned by `matchingExcept(facet)`: those that match all
 * other current choices. A value whose count is 0 would empty the results.
 */
export function buildFacetOptions(
  specimens: readonly FilterableSpecimen[],
  matchingExcept: (facet: FacetKey) => readonly FilterableSpecimen[],
): CatalogFilterOptions {
  const options = {} as CatalogFilterOptions;
  for (const facet of facetKeys) {
    const counts = new Map<string, number>();
    for (const specimen of matchingExcept(facet)) {
      for (const value of new Set(facetValues(specimen, facet))) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }
    const values = new Set(
      specimens.flatMap((specimen) => facetValues(specimen, facet)),
    );
    if (facet === "source")
      for (const source of preferredOrder.source) values.add(source);
    options[facet] = orderFacetValues(facet, [...values]).map((value) => ({
      value,
      count: counts.get(value) ?? 0,
    }));
  }
  return options;
}

export function measurementBounds(
  specimens: readonly FilterableSpecimen[],
): CatalogFilterBounds {
  const bounds = (
    key: "skullLength" | "skullMass",
  ): [number, number] | null => {
    const values = specimens.flatMap(({ measurements }) => {
      const value = measurements[key].value;
      return value === null ? [] : [value];
    });
    return values.length > 0
      ? [Math.floor(Math.min(...values)), Math.ceil(Math.max(...values))]
      : null;
  };
  return { length: bounds("skullLength"), mass: bounds("skullMass") };
}

/** Life-stage and preservation scales read in order; unknowns come last. */
const preferredOrder: Record<FacetKey, readonly string[]> = {
  source: ["curator", "community"],
  sex: ["female", "male", "intersex"],
  age: ["neonate", "juvenile", "subadult", "young_adult", "adult", "old_adult"],
  condition: ["excellent", "good", "fair", "poor", "fragmentary"],
  preparation: [],
};
const trailingValues = ["other", "unknown", "indeterminate", "not_recorded"];

export function orderFacetValues(facet: FacetKey, values: string[]): string[] {
  const rank = (value: string) => {
    const preferred = preferredOrder[facet].indexOf(value);
    if (preferred >= 0) return preferred;
    const trailing = trailingValues.indexOf(value);
    return trailing >= 0 ? 1000 + trailing : 500;
  };
  return values.toSorted(
    (first, second) =>
      rank(first) - rank(second) ||
      humanizeToken(first).localeCompare(humanizeToken(second), "en"),
  );
}

export interface StateChip {
  key: string;
  label: string;
  clear: () => void;
}

const facetChipLabels: Record<FacetKey, string> = {
  source: "Source",
  sex: "Sex",
  age: "Age",
  condition: "Condition",
  preparation: "Preparation",
};

/** One removable chip per selected value and per set range end. */
export function featureFilterChips(
  filters: CatalogFeatureFilters,
  onChange: (filters: CatalogFeatureFilters) => void,
): StateChip[] {
  const chips: StateChip[] = [];
  for (const facet of facetKeys) {
    const values = filters[facet];
    for (const value of values) {
      chips.push({
        key: `${facet}:${value}`,
        label: `${facetChipLabels[facet]}: ${humanizeToken(value)}`,
        clear: () =>
          onChange({
            ...filters,
            [facet]: values.filter((candidate) => candidate !== value),
          }),
      });
    }
  }
  for (const [key, label, unit] of [
    ["lengthMin", "Length at least", "mm"],
    ["lengthMax", "Length at most", "mm"],
    ["massMin", "Mass at least", "g"],
    ["massMax", "Mass at most", "g"],
  ] as const) {
    const value = filters[key];
    if (value !== null) {
      chips.push({
        key,
        label: `${label}: ${value} ${unit}`,
        clear: () => onChange({ ...filters, [key]: null }),
      });
    }
  }
  return chips;
}

export function pickFeatureFilters(
  state: CatalogFeatureFilters,
): CatalogFeatureFilters {
  return {
    source: state.source,
    sex: state.sex,
    age: state.age,
    condition: state.condition,
    preparation: state.preparation,
    lengthMin: state.lengthMin,
    lengthMax: state.lengthMax,
    massMin: state.massMin,
    massMax: state.massMax,
  };
}
