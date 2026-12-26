import type {
  AgeClass,
  Measurement,
  MeasurementKey,
  SpecimenRecord,
} from "@/domain/content/types";

import {
  deviationsAt,
  normalShare,
  youngClasses,
  type ComparisonLane,
} from "./compare";
import { groupLabel, rankLabel } from "./describe";
import type { ReferenceSex } from "./types";

/**
 * The measurements that enough species share to be compared across the whole
 * collection. Authors print either condylobasal or total skull length, so the
 * first one with reference skulls stands for “Skull length”.
 */
export const standingMeasures = {
  length: {
    label: "Skull length",
    keys: ["condylobasalLength", "skullLength"],
    span: "From the tip of the upper jaw or bill to the back of the skull",
  },
  width: {
    label: "Skull width",
    keys: ["skullWidth"],
    span: "Widest point across the cheekbones",
  },
  cranium: {
    label: "Cranium width",
    keys: ["craniumWidth"],
    span: "Widest point of the braincase",
  },
  interorbital: {
    label: "Interorbital width",
    keys: ["interorbitalWidth"],
    span: "Narrowest point between the eye sockets",
  },
  postorbital: {
    label: "Postorbital width",
    keys: ["postorbitalWidth"],
    span: "Narrowest point just behind the eye sockets",
  },
  mandible: {
    label: "Mandible length",
    keys: ["mandibleLength"],
    span: "From the front of the lower jaw to its rearmost point",
  },
  ramus: {
    label: "Mandible height",
    keys: ["mandibleRamusHeight"],
    span: "Height of the upright rear part of the lower jaw",
  },
} as const satisfies Record<
  string,
  {
    label: string;
    keys: readonly MeasurementKey[];
    /** The definitions on the Measurements pages in a few plain words. */
    span: string;
  }
>;
export type MeasureId = keyof typeof standingMeasures;
export const measureIds = Object.keys(standingMeasures) as MeasureId[];

/** Which reference skulls decide the position: its own sex, or one sex. */
export const againstChoices = ["own", "male", "female"] as const;
export type Against = (typeof againstChoices)[number];

/** Half the width of the typical range, in standard deviations. */
export const typicalDeviations = 2;

export interface StandingMark {
  sex: ReferenceSex;
  /** “Adult males” */
  label: string;
  region: string;
  n: number | null;
  low: number;
  high: number;
  /** Standard deviations from the average of these skulls. */
  deviations: number;
  /** Completes “Larger than …”. */
  rank: string;
}

export interface StandingPosition {
  deviations: number;
  rank: string;
  /** The reference skulls behind the position, as indexes into `marks`. */
  marks: number[];
}

/** How one measurement of one skull compares with its species. */
export interface Standing {
  key: MeasurementKey;
  value: number;
  approximate: boolean;
  /** A young skull compared with adults looks small for that reason alone. */
  againstAdults: boolean;
  marks: StandingMark[];
  positions: Record<Against, StandingPosition>;
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * One position for one skull. A known sex uses that sex. An unknown sex counts
 * both sexes equally, and an unknown young age counts every printed age step
 * equally, so no skull is given a sex or an age because of its size. A skull
 * that is typical for one of the counted groups is typical, so it never leaves
 * the typical range because another group is smaller or larger.
 */
function positionAgainst(
  lanes: readonly ComparisonLane[],
  steps: readonly (readonly ComparisonLane[])[],
  sex: string,
  value: number,
): StandingPosition {
  const chosen = steps.map((step) => {
    const same = step.filter(({ group }) => group.sex === sex);
    if (same.length) return same;
    const separate = step.filter(({ group }) => group.sex !== "mixed");
    const combined = step.filter(({ group }) => group.sex === "mixed");
    // A requested sex that was not printed falls back to combined skulls.
    const wanted = sex === "male" || sex === "female";
    return wanted && combined.length
      ? combined
      : separate.length
        ? separate
        : combined;
  });
  const used = chosen.flat();
  const marks = used.map((lane) => lanes.indexOf(lane));
  const deviations = ({ group }: ComparisonLane) =>
    (value - group.mean) / group.sd!;
  if (used.length === 1) {
    const [lane] = used as [ComparisonLane];
    return {
      deviations: deviations(lane),
      rank: rankLabel(lane.rank, lane.group.n),
      marks,
    };
  }
  const share = (of: (lane: ComparisonLane) => number) =>
    mean(chosen.map((step) => mean(step.map(of))));
  const place = deviationsAt(share((lane) => normalShare(deviations(lane))));
  const typical =
    value >= Math.min(...used.map(({ range }) => range.low)) &&
    value <= Math.max(...used.map(({ range }) => range.high));
  return {
    deviations: typical
      ? Math.min(Math.max(place, -typicalDeviations), typicalDeviations)
      : place,
    rank: rankLabel(
      { kind: "estimated", share: share((lane) => lane.rank.share) },
      null,
    ),
    marks,
  };
}

export function standingFrom(
  measurement: { key: MeasurementKey; value: number; approximate?: boolean },
  lanes: readonly ComparisonLane[],
  { sex, ageClass }: { sex: string; ageClass: AgeClass },
): Standing | null {
  const young = lanes.filter(({ group }) => group.ageGroup === "juvenile");
  const ofAge = young.length ? young : lanes;
  // Combined skulls add nothing where the same measurement separates the sexes.
  const separated = ofAge.some(({ group }) => group.sex !== "mixed");
  const relevant =
    separated && !young.length
      ? ofAge.filter(({ group }) => group.sex !== "mixed")
      : ofAge;
  if (!relevant.length) return null;
  const steps = young.length
    ? [...new Set(relevant.map(({ group }) => group.ageLabel))].map((label) =>
        relevant.filter(({ group }) => group.ageLabel === label),
      )
    : [relevant];
  const { value } = measurement;
  const against = (choice: string) =>
    positionAgainst(relevant, steps, choice, value);
  return {
    key: measurement.key,
    value,
    approximate: measurement.approximate ?? false,
    againstAdults: youngClasses.includes(ageClass) && !young.length,
    marks: relevant.map(({ group, range, rank }) => ({
      sex: group.sex,
      label: groupLabel(group),
      region: group.region,
      n: group.n,
      low: range.low,
      high: range.high,
      deviations: (value - group.mean) / group.sd!,
      rank: rankLabel(rank, group.n),
    })),
    positions: {
      own: against(sex),
      male: against("male"),
      female: against("female"),
    },
  };
}

/**
 * Outside the typical range of its species. A young skull compared with adults
 * never counts, because it is still growing.
 */
export const isOutstanding = (
  { positions, againstAdults }: Standing,
  against: Against,
) =>
  !againstAdults && Math.abs(positions[against].deviations) > typicalDeviations;

export interface TypicalBar {
  sex: ReferenceSex;
  low: number;
  high: number;
}

/**
 * One typical range for each printed sex, males first. The age steps of a young
 * skull share the bar of their sex, from the lowest limit to the highest.
 */
export const typicalBars = ({ marks }: Standing): TypicalBar[] =>
  (["male", "female", "mixed"] as const).flatMap((sex) => {
    const own = marks.filter((mark) => mark.sex === sex);
    return own.length
      ? {
          sex,
          low: Math.min(...own.map(({ low }) => low)),
          high: Math.max(...own.map(({ high }) => high)),
        }
      : [];
  });

/** The sex behind a position, or “mixed” where both sexes count. */
export function countedSex(standing: Standing, against: Against): ReferenceSex {
  const counted = new Set(
    standing.positions[against].marks.map((mark) => standing.marks[mark]!.sex),
  );
  return counted.size === 1 ? [...counted][0]! : "mixed";
}

/** Width that is comparable within a class: birds have no zygomatic width. */
export function broadestWidth(
  measurements: SpecimenRecord["measurements"],
): Measurement {
  return measurements.skullWidth.value === null
    ? measurements.craniumWidth
    : measurements.skullWidth;
}

/** Weight as a power of length, fitted to the logarithms of both. */
export interface WeightTrend {
  exponent: number;
  factor: number;
  n: number;
}

/** Fewer skulls than this give no line. */
const minimumForTrend = 5;

export function fitWeightTrend(
  skulls: readonly { length: number; mass: number }[],
): WeightTrend | null {
  if (skulls.length < minimumForTrend) return null;
  const x = skulls.map(({ length }) => Math.log(length));
  const y = skulls.map(({ mass }) => Math.log(mass));
  const middleX = mean(x);
  const middleY = mean(y);
  const spread = mean(x.map((value) => (value - middleX) ** 2));
  // Skulls of one length say nothing about how weight rises with it.
  if (spread < 1e-9) return null;
  const exponent =
    mean(x.map((value, index) => (value - middleX) * (y[index]! - middleY))) /
    spread;
  return {
    exponent,
    factor: Math.exp(middleY - exponent * middleX),
    n: skulls.length,
  };
}

export const expectedMass = (trend: WeightTrend, length: number) =>
  trend.factor * length ** trend.exponent;
