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
/**
 * How strongly length and width go together where a source prints only
 * averages. This is the mean of the two species measured so far, weighted by
 * skulls: 0.70 in 268 weasels (REF-0008) and 0.30 in 90 badgers (REF-0019).
 */
const estimatedCorrelation = 0.6;
/** Deviations from the centre that hold 95 in 100 skulls in two dimensions. */
export const ovalDeviations = 2.448;

const measurementOrder: readonly MeasurementKey[] = [
  "skullLength",
  "condylobasalLength",
  "skullWidth",
  "craniumWidth",
  "craniumHeight",
  "interorbitalWidth",
  "postorbitalWidth",
  "mandibleLength",
  "mandibleRamusHeight",
];

/**
 * Populations differ in size, so the nearest one is the fairest comparison.
 * Denmark and southern Sweden form one area. Central Europe follows, because
 * Danish land mammals share the mainland population. Island animals often
 * differ in size, so they come after the mainland next to them.
 */
const areaOrder: Record<ReferenceArea, readonly ReferenceArea[]> = {
  south_scandinavia: [
    "south_scandinavia",
    "central_europe",
    "nordic",
    "eastern_europe",
    "british_isles",
    "southern_europe",
    "mediterranean_islands",
    "north_atlantic",
  ],
  central_europe: [
    "central_europe",
    "south_scandinavia",
    "nordic",
    "eastern_europe",
    "british_isles",
    "southern_europe",
    "mediterranean_islands",
    "north_atlantic",
  ],
  nordic: [
    "south_scandinavia",
    "nordic",
    "central_europe",
    "eastern_europe",
    "british_isles",
    "north_atlantic",
    "southern_europe",
    "mediterranean_islands",
  ],
  british_isles: [
    "british_isles",
    "central_europe",
    "south_scandinavia",
    "nordic",
    "north_atlantic",
    "southern_europe",
    "mediterranean_islands",
    "eastern_europe",
  ],
  eastern_europe: [
    "eastern_europe",
    "central_europe",
    "south_scandinavia",
    "nordic",
    "southern_europe",
    "mediterranean_islands",
    "british_isles",
    "north_atlantic",
  ],
  southern_europe: [
    "southern_europe",
    "mediterranean_islands",
    "central_europe",
    "eastern_europe",
    "british_isles",
    "south_scandinavia",
    "nordic",
    "north_atlantic",
  ],
  north_atlantic: [
    "north_atlantic",
    "south_scandinavia",
    "nordic",
    "british_isles",
    "central_europe",
    "eastern_europe",
    "southern_europe",
    "mediterranean_islands",
  ],
  mediterranean_islands: ["mediterranean_islands", "southern_europe"],
  // European raccoon dogs descend from animals released from the Far East.
  east_asia: ["east_asia", "eastern_europe", "nordic", "central_europe"],
  unspecified: [],
};

const countryAreas: Readonly<Record<string, ReferenceArea>> = {
  ...area("south_scandinavia", "DK"),
  ...area("central_europe", "AT BE CH CZ DE FR HU LI LU NL PL SI SK"),
  ...area("nordic", "FI NO SE AX"),
  ...area("british_isles", "GB IE IM JE GG"),
  ...area("eastern_europe", "BY EE LT LV MD RO RU UA"),
  ...area(
    "southern_europe",
    "AD AL BA BG CY ES GI GR HR IT ME MK MT PT RS SM TR VA XK",
  ),
  ...area("north_atlantic", "FO GL IS SJ"),
  ...area("east_asia", "CN HK JP KP KR MN MO TW VN"),
};

function area(name: ReferenceArea, codes: string) {
  return Object.fromEntries(codes.split(" ").map((code) => [code, name]));
}

/** Where a value falls among the reference skulls. */
export interface SizeRank {
  /**
   * `all` and `none` follow from the printed limits. `counted` ranks the value
   * among individual skulls. `estimated` assumes a normal spread around the
   * printed average.
   */
  kind: "all" | "none" | "counted" | "estimated";
  /** Share of reference skulls that are smaller, 0–1. */
  share: number;
}

export interface TypicalRange {
  low: number;
  high: number;
}

export interface ComparisonLane {
  group: ReferenceGroup;
  range: TypicalRange;
  rank: SizeRank;
  smallSample: boolean;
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

/** The area that holds about 95 in 100 skulls of one group. */
export interface ScatterOval {
  group: Pick<ReferenceGroup, "sex" | "ageGroup" | "ageLabel" | "region" | "n">;
  mean: { x: number; y: number };
  deviation: { x: number; y: number };
  correlation: number;
  /** Whether the correlation comes from skulls, the source or an estimate. */
  tilt: "measured" | "published" | "estimated";
}

/** Skulls of one sample, so that shared details are stated once. */
export interface ScatterSample {
  sex: ReferenceSex;
  region: string;
  skulls: { x: number; y: number }[];
}

/** Everything the graph draws for one place. */
export interface ScatterRegion {
  /** Null gathers skulls from collections too small for an oval. */
  region: string | null;
  /** Whether the measurement lanes compare the skull with this place. */
  nearest: boolean;
  ovals: ScatterOval[];
  samples: ScatterSample[];
}

export interface ScatterPlot {
  x: MeasurementKey;
  y: MeasurementKey;
  specimen: { x: number; y: number };
  /** Nearest first. Every specimen of a species gets the same places. */
  regions: ScatterRegion[];
}

export type AgeComparison = "same_age" | "young_against_adults" | "age_unknown";

export interface SkullStatistics {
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

/** Share of a normal distribution below a number of deviations. */
export function normalShare(deviations: number): number {
  // Abramowitz and Stegun 26.2.17, accurate to 1e-7.
  const t = 1 / (1 + 0.2316419 * Math.abs(deviations));
  const tail =
    (Math.exp(-(deviations ** 2) / 2) / Math.sqrt(2 * Math.PI)) *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return deviations > 0 ? 1 - tail : tail;
}

/** The number of deviations with a given share below it, at most six. */
export function deviationsAt(share: number): number {
  let low = -6;
  let high = 6;
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    if (normalShare(middle) < share) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function sizeRank(value: number, group: ReferenceGroup): SizeRank {
  const enough = group.n !== null && group.n >= minimumForRank;
  // A counted step stands for a span of sizes, so leave its half-width open.
  if (enough && group.basis !== "counts") {
    if (group.max !== null && value > group.max)
      return { kind: "all", share: 1 };
    if (group.min !== null && value < group.min)
      return { kind: "none", share: 0 };
  }
  if (group.values.length >= minimumForRank) {
    const smaller = group.values.filter((entry) => entry < value).length;
    const equal = group.values.filter((entry) => entry === value).length;
    return {
      kind: "counted",
      share: (smaller + equal / 2) / group.values.length,
    };
  }
  return {
    kind: "estimated",
    share: normalShare((value - group.mean) / group.sd!),
  };
}

export const youngClasses: readonly AgeClass[] = [
  "neonate",
  "juvenile",
  "subadult",
];
const adultClasses: readonly AgeClass[] = ["young_adult", "adult", "old_adult"];

/** Groups that one source reports for one place and age. */
function setKey(group: ReferenceGroup) {
  return [group.referenceId, group.region, group.ageLabel].join("|");
}

/** How far down the specimen's list of areas a group comes from. */
function distance(group: ReferenceGroup, specimenArea: ReferenceArea) {
  const index = areaOrder[specimenArea].indexOf(group.area);
  return index === -1 ? 99 : index;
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
  const setSize = (group: ReferenceGroup) =>
    total(usable.filter((other) => setKey(other) === setKey(group)));
  const ordered = [...usable].sort(
    (a, b) =>
      distance(a, specimenArea) - distance(b, specimenArea) ||
      Number(a.fit === "close") - Number(b.fit === "close") ||
      setSize(b) - setSize(a) ||
      a.groupId.localeCompare(b.groupId),
  );
  return sexes.flatMap(
    (sex) => ordered.find((group) => group.sex === sex) ?? [],
  );
}

export function lanesFor(
  value: number,
  candidates: readonly ReferenceGroup[],
  specimenArea: ReferenceArea,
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
    rank: sizeRank(value, group),
    smallSample: group.n !== null && group.n < smallSample,
  }));
}

/** Young skulls grow fast, so every printed age step gets its own lanes. */
function youngLanes(
  value: number,
  candidates: readonly ReferenceGroup[],
  specimenArea: ReferenceArea,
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
    ),
  );
}

interface SpecimenTraits {
  area: ReferenceArea;
  young: boolean;
}

/** The groups one value is compared with: its own age first, then adults. */
function selectLanes(
  value: number,
  groups: readonly ReferenceGroup[],
  { area, young }: SpecimenTraits,
): { lanes: ComparisonLane[]; hasYoung: boolean } {
  const ofAge = (ageGroup: ReferenceGroup["ageGroup"]) =>
    groups.filter((group) => group.ageGroup === ageGroup);
  const youngest = young ? youngLanes(value, ofAge("juvenile"), area) : [];
  const separatesSexes = (lanes: readonly ComparisonLane[]) =>
    lanes.some(({ group }) => group.sex !== "mixed");
  const adults = lanesFor(value, ofAge("adult"), area);
  // Both sexes are always shown, so a source that separates them but states no
  // age joins adults that are printed together.
  const all = separatesSexes(adults)
    ? adults
    : lanesFor(value, [...ofAge("adult"), ...ofAge("unspecified")], area);
  const others = !adults.length || separatesSexes(all) ? all : adults;
  return { lanes: [...youngest, ...others], hasYoung: youngest.length > 0 };
}

/** Every measurement of an adult skull of one species found in one area. */
export function adultGroups(
  taxonId: string,
  key: MeasurementKey,
  references: Pick<SkullReferences, "groups">,
  area: ReferenceArea,
): ReferenceGroup[] {
  const groups = references.groups.filter(
    (group) => group.taxonId === taxonId && group.key === key,
  );
  return selectLanes(0, groups, { area, young: false }).lanes.map(
    ({ group }) => group,
  );
}

export function compareSpecimen(
  taxon: Pick<TaxonRecord, "taxonId" | "rank">,
  specimen: Pick<SpecimenRecord, "ageClass" | "measurements" | "location">,
  references: SkullReferences,
): SkullStatisticsResult {
  if (taxon.rank === "genus" || taxon.rank === "family")
    return { status: "identified_above_species" };

  const young = youngClasses.includes(specimen.ageClass);
  const traits: SpecimenTraits = {
    area: countryAreas[specimen.location.countryCode ?? ""] ?? "central_europe",
    young,
  };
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
    const { lanes, hasYoung } = selectLanes(value, groups, traits);
    comparedWithYoung ||= hasYoung;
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
      ageClass: specimen.ageClass,
      ageComparison: !known
        ? "age_unknown"
        : young && !comparedWithYoung
          ? "young_against_adults"
          : "same_age",
      rows,
      scatter: scatterPlot(rows, taxonGroups, references, traits),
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

function correlation(points: readonly { x: number; y: number }[]): number {
  const average = (pick: (point: { x: number; y: number }) => number) =>
    points.reduce((sum, point) => sum + pick(point), 0) / points.length;
  const x = average((point) => point.x);
  const y = average((point) => point.y);
  return (
    average((point) => (point.x - x) * (point.y - y)) /
    Math.sqrt(
      average((point) => (point.x - x) ** 2) *
        average((point) => (point.y - y) ** 2),
    )
  );
}

/** Length against width for the pair with the most reference data. */
function scatterPlot(
  rows: readonly ComparisonRow[],
  groups: readonly ReferenceGroup[],
  references: SkullReferences,
  traits: SpecimenTraits,
): ScatterPlot | null {
  const candidates = scatterPairs.flatMap(([x, y]) => {
    const rowX = rows.find((row) => row.key === x);
    const rowY = rows.find((row) => row.key === y);
    if (!rowX || !rowY) return [];
    const samples = new Map<string, ScatterSample>();
    for (const skull of references.skulls) {
      const pointX = skull.values[x];
      const pointY = skull.values[y];
      if (skull.taxonId !== groups[0]?.taxonId || !pointX || !pointY) continue;
      if (skull.ageGroup === "juvenile" && !traits.young) continue;
      const { sampleId, sex, region } = skull;
      if (!samples.has(sampleId))
        samples.set(sampleId, { sex, region, skulls: [] });
      samples.get(sampleId)!.skulls.push({ x: pointX, y: pointY });
    }
    // An oval needs both measurements of the same skulls.
    const partner = (group: ReferenceGroup) =>
      groups.find(
        (other) =>
          other.key === y &&
          other.sampleId === group.sampleId &&
          typicalRange(other),
      );
    const oval = (group: ReferenceGroup): ScatterOval => {
      const other = partner(group)!;
      const skulls = samples.get(group.sampleId)?.skulls ?? [];
      const published = references.correlations.find(
        ({ sampleId, between }) =>
          sampleId === group.sampleId &&
          between.includes(x) &&
          between.includes(y),
      );
      const { sex, ageGroup, ageLabel, region, n } = group;
      return {
        group: { sex, ageGroup, ageLabel, region, n },
        mean: { x: group.mean, y: other.mean },
        deviation: { x: group.sd!, y: other.sd! },
        ...(skulls.length >= minimumSkullsForRange
          ? { correlation: correlation(skulls), tilt: "measured" }
          : published
            ? { correlation: published.r, tilt: "published" }
            : { correlation: estimatedCorrelation, tilt: "estimated" }),
      };
    };

    const usable = groups.filter(
      (group) => group.key === x && typicalRange(group) && partner(group),
    );
    const lanes = (from: readonly ReferenceGroup[]) =>
      selectLanes(rowX.value, from, traits).lanes.map(({ group }) => group);
    const nearest = new Set(lanes(usable).map((group) => group.region));
    const places = [
      ...new Set(
        [...usable]
          .sort(
            (a, b) =>
              Number(nearest.has(b.region)) - Number(nearest.has(a.region)) ||
              distance(a, traits.area) - distance(b, traits.area) ||
              a.region.localeCompare(b.region),
          )
          .map((group) => group.region),
      ),
    ];
    const regions = places.map((region): ScatterRegion => {
      const chosen = lanes(usable.filter((group) => group.region === region));
      // Distant places show only the skull's own age, to keep the graph calm.
      const young = chosen.filter((group) => group.ageGroup === "juvenile");
      const shown = young.length && !nearest.has(region) ? young : chosen;
      return {
        region,
        nearest: nearest.has(region),
        ovals: shown.map(oval),
        samples: [...samples.values()].filter(
          (sample) => sample.region === region,
        ),
      };
    });
    const singles = [...samples.values()].filter(
      (sample) => !places.includes(sample.region),
    );
    if (singles.length)
      regions.push({
        region: null,
        nearest: false,
        ovals: [],
        samples: singles,
      });

    const points = [...samples.values()].reduce(
      (sum, sample) => sum + sample.skulls.length,
      0,
    );
    if (!places.length && points < 5) return [];
    const ovals = regions.flatMap((region) => region.ovals).length;
    return [
      {
        plot: { x, y, specimen: { x: rowX.value, y: rowY.value }, regions },
        score: points + ovals * 30,
      },
    ];
  });
  return candidates.sort((a, b) => b.score - a.score)[0]?.plot ?? null;
}
