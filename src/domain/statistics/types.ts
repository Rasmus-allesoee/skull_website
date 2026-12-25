import type { MeasurementKey, MeasurementUnit } from "@/domain/content/types";

export type ReferenceSex = "male" | "female" | "mixed";
export type ReferenceAgeGroup = "adult" | "juvenile" | "unspecified";
/** How closely the source's landmarks match the collection's definition. */
export type ReferenceFit = "same" | "close";
export type ReferenceArea =
  | "south_scandinavia"
  | "nordic"
  | "central_europe"
  | "british_isles"
  | "eastern_europe"
  | "southern_europe"
  | "mediterranean_islands"
  | "north_atlantic"
  | "east_asia"
  | "unspecified";
export type ReferenceLicence =
  "CC0-1.0" | "CC-BY-4.0" | "CC-BY-NC" | "all_rights_reserved" | "not_stated";

export interface ReferenceSource {
  referenceId: string;
  kind: "article" | "dataset" | "collection_page";
  authors: string;
  year: number | null;
  title: string;
  container: string;
  url: string;
  doi: string | null;
  licence: ReferenceLicence;
  accessed: string;
  readFrom: string;
  readingNotes: string | null;
}

/** One measurement of one group of reference skulls. */
export interface ReferenceGroup {
  groupId: string;
  sampleId: string;
  referenceId: string;
  taxonId: string;
  key: MeasurementKey;
  unit: MeasurementUnit;
  sex: ReferenceSex;
  ageGroup: ReferenceAgeGroup;
  ageLabel: string;
  region: string;
  area: ReferenceArea;
  period: string | null;
  fit: ReferenceFit;
  /**
   * `skulls`: every skull is known. `counts`: skulls counted in fixed steps,
   * so each value is a step's midpoint. `summary`: averages only.
   */
  basis: "skulls" | "counts" | "summary";
  n: number | null;
  mean: number;
  sd: number | null;
  min: number | null;
  max: number | null;
  /** Individual values, sorted. Empty for a summary. */
  values: number[];
}

/** Reference skulls with two or more measurements, for the scatter plot. */
export interface ReferenceSkull {
  sampleId: string;
  referenceId: string;
  taxonId: string;
  sex: ReferenceSex;
  ageGroup: ReferenceAgeGroup;
  region: string;
  values: Partial<Record<MeasurementKey, number>>;
}

/** A correlation printed for a sample that states only averages. */
export interface ReferenceCorrelation {
  sampleId: string;
  between: [MeasurementKey, MeasurementKey];
  r: number;
}

export interface SkullReferences {
  sources: ReferenceSource[];
  groups: ReferenceGroup[];
  skulls: ReferenceSkull[];
  correlations: ReferenceCorrelation[];
}
