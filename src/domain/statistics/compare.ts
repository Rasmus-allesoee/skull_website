import {
  measurementDefinitions,
  type AgeClass,
  type MeasurementKey,
  type MeasurementUnit,
  type SpecimenRecord,
  type TaxonRecord,
} from "@/domain/content/types";

import type {
  ReferenceArea,
  ReferenceGroup,
  ReferenceSex,
  ReferenceSkull,
  ReferenceSource,
  SkullReferences,
} from "./types";

/** Printed averages below this size give no typical range. */
const minimumForRange = 4;
/** Fewer single skulls than this are drawn as dots without a typical range. */
const minimumSkullsForRange = 10;
/** From here, a rank among the reference skulls is meaningful. */
const minimumForRank = 20;
/** A group this small is labelled as a small sample. */
const smallSample = 10;

const measurementOrder: readonly MeasurementKey[] = [
  "skullLength",
  "condylobasalLength",
  "skullWidth",
  "craniumWidth",
  "interorbitalWidth",
  "postorbitalWidth",
  "mandibleLength",
  "mandibleRamusHeight",
];

/**
 * Populations differ in size, so the nearest one is the fairest comparison.
 * Denmark counts as Central Europe because its land mammals share the mainland
 * population; Scandinavia comes next.
 */
const areaOrder: Record<ReferenceArea, readonly ReferenceArea[]> = {
  central_europe: [
    "central_europe",
    "nordic",
    "eastern_europe",
    "british_isles",
    "southern_europe",
    "north_atlantic",
  ],
  nordic: [
    "nordic",
    "central_europe",
    "eastern_europe",
    "british_isles",
    "north_atlantic",
    "southern_europe",
  ],
  british_isles: [
    "british_isles",
    "central_europe",
    "nordic",
    "north_atlantic",
    "southern_europe",
    "eastern_europe",
  ],
  eastern_europe: [
    "eastern_europe",
    "central_europe",
    "nordic",
    "southern_europe",
    "british_isles",
    "north_atlantic",
  ],
  southern_europe: [
    "southern_europe",
    "central_europe",
    "eastern_europe",
    "british_isles",
    "nordic",
    "north_atlantic",
  ],
  north_atlantic: [
    "north_atlantic",
    "nordic",
    "british_isles",
    "central_europe",
    "eastern_europe",
    "southern_europe",
  ],
  unspecified: [],
};

const countryAreas: Readonly<Record<string, ReferenceArea>> = {
  ...area("central_europe", "AT BE CH CZ DE DK FR HU LI LU NL PL SI SK"),
  ...area("nordic", "FI NO SE AX"),
  ...area("british_isles", "GB IE IM JE GG"),
  ...area("eastern_europe", "BY EE LT LV MD RO RU UA"),
  ...area(
    "southern_europe",
    "AD AL BA BG CY ES GI GR HR IT ME MK MT PT RS SM TR VA XK",
  ),
  ...area("north_atlantic", "FO GL IS SJ"),
};

function area(name: ReferenceArea, codes: string) {
  return Object.fromEntries(codes.split(" ").map((code) => [code, name]));
}

export type SizeTier =
  | "above_all"
  | "very_large"
  | "large"
  | "average"
  | "small"
  | "very_small"
  | "below_all";

export interface TypicalRange {
  low: number;
  high: number;
}

export interface ComparisonLane {
  group: ReferenceGroup;
  range: TypicalRange;
  tier: SizeTier;
  /** Share of reference skulls that are smaller, 0–1; null without a rank. */
  smallerShare: number | null;
  smallSample: boolean;
  /** The reference skulls are in the specimen's own age group. */
  sameAge: boolean;
  /** The lane matches the specimen's recorded sex and age group. */
  matches: boolean;
}

export interface ComparisonRow {
  key: MeasurementKey;
  label: string;
  unit: MeasurementUnit;
  value: number;
  approximate: boolean;
  lanes: ComparisonLane[];
  /** Skulls from small collections, each shown as its own dot. */
  singles: { value: number; sex: ReferenceSex; region: string }[];
  /** Axis limits that hold everything drawn in the row. */
  domain: TypicalRange;
}

export interface ScatterPlot {
  x: MeasurementKey;
  y: MeasurementKey;
  specimen: { x: number; y: number };
  skulls: { x: number; y: number; sex: ReferenceSex; region: string }[];
  boxes: {
    sex: ReferenceSex;
    region: string;
    x: TypicalRange;
    y: TypicalRange;
  }[];
}

export type AgeComparison = "same_age" | "young_against_adults" | "age_unknown";

export interface SkullStatistics {
  specimenSex: "male" | "female" | null;
  ageComparison: AgeComparison;
  ageClass: AgeClass;
  rows: ComparisonRow[];
  scatter: ScatterPlot | null;
  /** Every group of the taxon for the measurements shown, for the table. */
  groups: ReferenceGroup[];
  sources: ReferenceSource[];
}

export type SkullStatisticsResult =
  | { status: "ready"; statistics: SkullStatistics }
  | { status: "no_reference" }
  | { status: "identified_above_species" };

export function typicalRange(group: ReferenceGroup): TypicalRange | null {
  if (group.sd === null) return null;
  const minimum =
    group.basis === "summary" ? minimumForRange : minimumSkullsForRange;
  // Counted tables are complete samples, so a small one still has a range.
  if (group.n !== null && group.basis !== "counts" && group.n < minimum)
    return null;
  return {
    low: group.mean - 2 * group.sd,
    high: group.mean + 2 * group.sd,
  };
}

export function sizeTier(value: number, group: ReferenceGroup): SizeTier {
  const enough = group.n !== null && group.n >= minimumForRank;
  // A counted step stands for a span of sizes, so leave its half-width open.
  if (enough && group.basis !== "counts") {
    if (group.max !== null && value > group.max) return "above_all";
    if (group.min !== null && value < group.min) return "below_all";
  }
  const deviations = (value - group.mean) / group.sd!;
  if (deviations > 2) return "very_large";
  if (deviations > 1) return "large";
  if (deviations < -2) return "very_small";
  if (deviations < -1) return "small";
  return "average";
}

function smallerShare(value: number, group: ReferenceGroup): number | null {
  if (group.values.length < minimumForRank) return null;
  const smaller = group.values.filter((entry) => entry < value).length;
  const equal = group.values.filter((entry) => entry === value).length;
  return (smaller + equal / 2) / group.values.length;
}

const youngClasses: readonly AgeClass[] = ["neonate", "juvenile", "subadult"];
const adultClasses: readonly AgeClass[] = ["young_adult", "adult", "old_adult"];

/** Groups that one source reports for one place and age. */
function setKey(group: ReferenceGroup) {
  return [group.referenceId, group.region, group.ageLabel].join("|");
}

const sexes: readonly ReferenceSex[] = ["male", "female", "mixed"];
const total = (groups: readonly ReferenceGroup[]) =>
  groups.reduce((sum, group) => sum + (group.n ?? 0), 0);

/**
 * Picks one group per sex: nearest population first, then matching landmarks,
 * then the largest set, so that both sexes come from one place when possible.
 */
function chooseGroups(
  candidates: readonly ReferenceGroup[],
  specimenArea: ReferenceArea,
): ReferenceGroup[] {
  const usable = candidates.filter((group) => typicalRange(group));
  const place = (group: ReferenceGroup) => {
    const index = areaOrder[specimenArea].indexOf(group.area);
    return index === -1 ? 99 : index;
  };
  const setSize = (group: ReferenceGroup) =>
    total(usable.filter((other) => setKey(other) === setKey(group)));
  const ordered = [...usable].sort(
    (a, b) =>
      place(a) - place(b) ||
      Number(a.fit === "close") - Number(b.fit === "close") ||
      setSize(b) - setSize(a) ||
      a.groupId.localeCompare(b.groupId),
  );
  return sexes.flatMap(
    (sex) => ordered.find((group) => group.sex === sex) ?? [],
  );
}

function lanesFor(
  value: number,
  candidates: readonly ReferenceGroup[],
  specimenArea: ReferenceArea,
  specimenSex: "male" | "female" | null,
  ageMatches: boolean,
): ComparisonLane[] {
  const chosen = chooseGroups(candidates, specimenArea);
  const separate = chosen.filter((group) => group.sex !== "mixed");
  // A sample of both sexes adds to separate ones only when it is larger.
  const shown = chosen.filter(
    (group) =>
      group.sex !== "mixed" ||
      !separate.length ||
      total([group]) > total(separate),
  );
  return shown.map((group) => ({
    group,
    range: typicalRange(group)!,
    tier: sizeTier(value, group),
    smallerShare: smallerShare(value, group),
    smallSample: group.n !== null && group.n < smallSample,
    sameAge: ageMatches,
    matches: ageMatches && (group.sex === specimenSex || group.sex === "mixed"),
  }));
}

/** Young skulls grow fast, so every printed age step gets its own lanes. */
function youngLanes(
  value: number,
  candidates: readonly ReferenceGroup[],
  specimenArea: ReferenceArea,
  specimenSex: "male" | "female" | null,
): ComparisonLane[] {
  const nearest = chooseGroups(candidates, specimenArea)[0];
  if (!nearest) return [];
  const source = candidates.filter(
    (group) => group.referenceId === nearest.referenceId,
  );
  return [...new Set(source.map((group) => group.ageLabel))].flatMap((label) =>
    lanesFor(
      value,
      source.filter((group) => group.ageLabel === label),
      specimenArea,
      specimenSex,
      true,
    ),
  );
}

export function compareSpecimen(
  taxon: Pick<TaxonRecord, "taxonId" | "rank">,
  specimen: Pick<
    SpecimenRecord,
    "ageClass" | "sex" | "measurements" | "location"
  >,
  references: SkullReferences,
): SkullStatisticsResult {
  if (taxon.rank === "genus" || taxon.rank === "family")
    return { status: "identified_above_species" };

  const specimenArea =
    countryAreas[specimen.location.countryCode ?? ""] ?? "central_europe";
  const specimenSex =
    specimen.sex === "male" || specimen.sex === "female" ? specimen.sex : null;
  const young = youngClasses.includes(specimen.ageClass);
  const known = young || adultClasses.includes(specimen.ageClass);
  const taxonGroups = references.groups.filter(
    (group) => group.taxonId === taxon.taxonId,
  );

  let comparedWithYoung = false;
  const rows = measurementOrder.flatMap((key): ComparisonRow[] => {
    const measurement = specimen.measurements[key];
    if (measurement.value === null) return [];
    const { value } = measurement;
    const groups = taxonGroups.filter((group) => group.key === key);
    if (!groups.length) return [];
    const youngGroups = groups.filter((group) => group.ageGroup === "juvenile");
    const adultGroups = groups.filter((group) => group.ageGroup === "adult");
    const agelessGroups = groups.filter(
      (group) => group.ageGroup === "unspecified",
    );
    const lanes: ComparisonLane[] = [];
    if (young) {
      const matching = youngLanes(
        value,
        youngGroups,
        specimenArea,
        specimenSex,
      );
      if (matching.length) comparedWithYoung = true;
      lanes.push(...matching);
    }
    const adultLanes = lanesFor(
      value,
      adultGroups,
      specimenArea,
      specimenSex,
      !young,
    );
    lanes.push(
      ...(adultLanes.length
        ? adultLanes
        : lanesFor(value, agelessGroups, specimenArea, specimenSex, !young)),
    );
    const singles = groups
      .filter((group) => group.basis === "skulls" && !typicalRange(group))
      .flatMap((group) =>
        group.values.map((entry) => ({
          value: entry,
          sex: group.sex,
          region: group.region,
        })),
      );
    if (!lanes.length && !singles.length) return [];
    const drawn = [
      value,
      ...singles.map((single) => single.value),
      ...lanes.flatMap(({ group, range }) => [
        range.low,
        range.high,
        group.min ?? range.low,
        group.max ?? range.high,
      ]),
    ];
    const low = Math.min(...drawn);
    const high = Math.max(...drawn);
    const margin = (high - low || value * 0.1) * 0.06;
    return [
      {
        key,
        label: measurementDefinitions[key].label,
        unit: measurementDefinitions[key].unit,
        value,
        approximate: measurement.status === "approximate",
        lanes,
        singles,
        domain: { low: low - margin, high: high + margin },
      },
    ];
  });
  if (!rows.length) return { status: "no_reference" };

  const shown = new Set(rows.map((row) => row.key));
  const groups = taxonGroups.filter((group) => shown.has(group.key));
  const used = new Set(groups.map((group) => group.referenceId));
  return {
    status: "ready",
    statistics: {
      specimenSex,
      ageClass: specimen.ageClass,
      ageComparison: !known
        ? "age_unknown"
        : young && !comparedWithYoung
          ? "young_against_adults"
          : "same_age",
      rows,
      scatter: scatterPlot(rows, references.skulls, taxon.taxonId, young),
      groups,
      sources: references.sources.filter((source) =>
        used.has(source.referenceId),
      ),
    },
  };
}

const scatterPairs: readonly (readonly [MeasurementKey, MeasurementKey])[] = [
  ["condylobasalLength", "skullWidth"],
  ["skullLength", "skullWidth"],
  ["condylobasalLength", "craniumWidth"],
];

/** Length against width for the pair with the most reference data. */
function scatterPlot(
  rows: readonly ComparisonRow[],
  skulls: readonly ReferenceSkull[],
  taxonId: string,
  young: boolean,
): ScatterPlot | null {
  const candidates = scatterPairs.flatMap(([x, y]) => {
    const rowX = rows.find((row) => row.key === x);
    const rowY = rows.find((row) => row.key === y);
    if (!rowX || !rowY) return [];
    const points = skulls.flatMap((skull) => {
      const pointX = skull.values[x];
      const pointY = skull.values[y];
      if (skull.taxonId !== taxonId || !pointX || !pointY) return [];
      if (skull.ageGroup === "juvenile" && !young) return [];
      return [{ x: pointX, y: pointY, sex: skull.sex, region: skull.region }];
    });
    // Both ranges must describe the same skulls.
    const boxes = rowX.lanes.flatMap((lane) => {
      const match = rowY.lanes.find(
        (other) => other.group.sampleId === lane.group.sampleId,
      );
      return match && lane.group.basis === "summary"
        ? [
            {
              sex: lane.group.sex,
              region: lane.group.region,
              x: lane.range,
              y: match.range,
            },
          ]
        : [];
    });
    if (!boxes.length && points.length < 5) return [];
    return [
      {
        plot: {
          x,
          y,
          specimen: { x: rowX.value, y: rowY.value },
          skulls: points,
          boxes,
        },
        score: points.length + boxes.length * 30,
      },
    ];
  });
  return candidates.sort((a, b) => b.score - a.score)[0]?.plot ?? null;
}
