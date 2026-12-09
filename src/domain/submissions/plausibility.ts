import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";
import { measurementDefinitions } from "@/domain/content/types";
import type { CompiledCollection } from "@/domain/content/types";

import type { RulesConfig } from "./config";

/**
 * Measurement plausibility from the collection's own published values
 * (submission plan section 5.3). The content build writes the reference
 * ranges; a value outside the nearest well-populated range warns, and a value
 * about ten (or a thousand) times off suggests a unit slip. Plausibility
 * never blocks.
 */

export const rangeLevels = [
  "taxon",
  "genus",
  "family",
  "order",
  "class",
] as const;
export type RangeLevel = (typeof rangeLevels)[number];

export interface RangeStats {
  count: number;
  min: number;
  max: number;
  median: number;
}

export interface ReferenceRanges {
  schema_version: 1;
  /** Published specimens the ranges were computed from. */
  specimen_count: number;
  measurements: Partial<
    Record<
      MeasurementField,
      Partial<Record<RangeLevel, Record<string, RangeStats>>>
    >
  >;
}

/** Where a specimen sits in the tree; keys are scientific names, or the taxon ID. */
export interface RangeLineage {
  taxonId: string | null;
  genusName: string | null;
  familyName: string | null;
  orderName: string | null;
  className: string | null;
}

const fieldByKey = new Map(
  Object.entries(measurementFields).map(([field, key]) => [
    key,
    field as MeasurementField,
  ]),
);

/**
 * Builds the ranges from published specimens of published taxa. Poor and
 * Fragmentary skulls are left out: their measurements describe what remains
 * (owner decision Q1), not a whole skull.
 */
export function buildReferenceRanges(
  collection: CompiledCollection,
): ReferenceRanges {
  const taxa = new Map(
    collection.taxa
      .filter((taxon) => taxon.publicationStatus === "published")
      .map((taxon) => [taxon.taxonId, taxon]),
  );
  const values = new Map<string, number[]>();
  let specimenCount = 0;

  for (const specimen of collection.specimens) {
    const taxon = taxa.get(specimen.taxonId);
    if (specimen.publicationStatus !== "published" || !taxon) continue;
    if (specimen.condition === "poor" || specimen.condition === "fragmentary") {
      continue;
    }
    specimenCount += 1;
    const keys: Record<RangeLevel, string | null> = {
      taxon: taxon.taxonId,
      genus: taxon.hierarchy.genusName,
      family: taxon.hierarchy.familyName,
      order: taxon.hierarchy.orderName,
      class: taxon.hierarchy.className,
    };
    for (const [key, measurement] of Object.entries(specimen.measurements)) {
      const field = fieldByKey.get(key as keyof typeof measurementDefinitions);
      if (!field || measurement.value === null) continue;
      for (const level of rangeLevels) {
        const name = keys[level];
        if (!name) continue;
        const bucket = `${field}\u0000${level}\u0000${name}`;
        values.set(bucket, [...(values.get(bucket) ?? []), measurement.value]);
      }
    }
  }

  const measurements: ReferenceRanges["measurements"] = {};
  for (const bucket of [...values.keys()].sort()) {
    const [field, level, name] = bucket.split("\u0000") as [
      MeasurementField,
      RangeLevel,
      string,
    ];
    const sorted = [...values.get(bucket)!].sort((left, right) => left - right);
    const middle = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 0
        ? (sorted[middle - 1]! + sorted[middle]!) / 2
        : sorted[middle]!;
    const byLevel = (measurements[field] ??= {});
    (byLevel[level] ??= {})[name] = {
      count: sorted.length,
      min: sorted[0]!,
      max: sorted.at(-1)!,
      median,
    };
  }

  // Stable key order: fields as in the canonical table, then rank order.
  const ordered: ReferenceRanges["measurements"] = {};
  for (const field of Object.keys(measurementFields) as MeasurementField[]) {
    const byLevel = measurements[field];
    if (!byLevel) continue;
    ordered[field] = {};
    for (const level of rangeLevels) {
      if (byLevel[level]) ordered[field][level] = byLevel[level];
    }
  }

  return {
    schema_version: 1,
    specimen_count: specimenCount,
    measurements: ordered,
  };
}

export interface ReferenceWindow {
  level: RangeLevel;
  name: string;
  stats: RangeStats;
  /** The range widened by the level's tolerance, on a ratio scale. */
  low: number;
  high: number;
}

/** The nearest level with enough published specimens to judge a value. */
export function referenceWindow(
  field: MeasurementField,
  lineage: RangeLineage,
  ranges: ReferenceRanges,
  config: RulesConfig,
): ReferenceWindow | null {
  const { min_specimens: minSpecimens, tolerance } =
    config.measurements.plausibility;
  const names: Record<RangeLevel, string | null> = {
    taxon: lineage.taxonId,
    genus: lineage.genusName,
    family: lineage.familyName,
    order: lineage.orderName,
    class: lineage.className,
  };
  for (const level of rangeLevels) {
    const name = names[level];
    const stats = name ? ranges.measurements[field]?.[level]?.[name] : null;
    if (!name || !stats || stats.count < minSpecimens) continue;
    const factor = 1 + tolerance[level];
    return {
      level,
      name,
      stats,
      low: stats.min / factor,
      high: stats.max * factor,
    };
  }
  return null;
}

export type PlausibilityOutcome =
  | { kind: "plausible"; window: ReferenceWindow }
  | {
      kind: "unit_slip";
      window: ReferenceWindow;
      /** The value converted from centimetres or kilograms. */
      suggestion: number;
      from: "cm" | "kg";
    }
  | { kind: "outside_range"; window: ReferenceWindow };

export function assessPlausibility(
  field: MeasurementField,
  value: number,
  lineage: RangeLineage,
  ranges: ReferenceRanges,
  config: RulesConfig,
): PlausibilityOutcome | null {
  const window = referenceWindow(field, lineage, ranges, config);
  if (!window) return null;
  if (value >= window.low && value <= window.high) {
    return { kind: "plausible", window };
  }
  const unit = measurementDefinitions[measurementFields[field]].unit;
  const factor =
    unit === "mm"
      ? config.measurements.plausibility.unit_factors.mm
      : config.measurements.plausibility.unit_factors.g;
  const suggestion = Math.round(value * factor * 100) / 100;
  if (suggestion >= window.low && suggestion <= window.high) {
    return {
      kind: "unit_slip",
      window,
      suggestion,
      from: unit === "mm" ? "cm" : "kg",
    };
  }
  return { kind: "outside_range", window };
}
