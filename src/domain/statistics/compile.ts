import {
  measurementDefinitions,
  ValidationError,
  type Diagnostic,
  type MeasurementKey,
} from "@/domain/content/types";

import type { SkullReferenceSample, SkullReferenceSource } from "./schema";
import type { ReferenceGroup, ReferenceSkull, SkullReferences } from "./types";

/**
 * Skull measurements of one species, sex and age vary by roughly 1–12 per
 * cent. Values outside these limits nearly always mean that a standard error
 * was read as a standard deviation, or centimetres as millimetres.
 */
const plausibleVariation = { min: 0.007, max: 0.16 };

type Spread = Pick<
  ReferenceGroup,
  "basis" | "n" | "mean" | "sd" | "min" | "max" | "values"
>;
type SampleMeasurement = NonNullable<
  NonNullable<SkullReferenceSample["measurements"]>[MeasurementKey]
>;

const round = (value: number) => Math.round(value * 1000) / 1000;

export function describeValues(
  input: readonly number[],
  basis: "skulls" | "counts",
): Spread {
  const values = [...input].sort((a, b) => a - b);
  const n = values.length;
  const mean = values.reduce((total, value) => total + value, 0) / n;
  const variance =
    values.reduce((total, value) => total + (value - mean) ** 2, 0) / (n - 1);
  return {
    basis,
    n,
    mean: round(mean),
    sd: n > 1 ? round(Math.sqrt(variance)) : null,
    min: values[0] ?? null,
    max: values[n - 1] ?? null,
    values,
  };
}

/** Combines printed subgroups exactly, as if every skull had been pooled. */
export function combineStrata(
  strata: readonly { n: number; mean: number; sd: number }[],
): { n: number; mean: number; sd: number } {
  const n = strata.reduce((total, part) => total + part.n, 0);
  const mean =
    strata.reduce((total, part) => total + part.n * part.mean, 0) / n;
  const squares = strata.reduce(
    (total, part) =>
      total + (part.n - 1) * part.sd ** 2 + part.n * (part.mean - mean) ** 2,
    0,
  );
  return { n, mean: round(mean), sd: round(Math.sqrt(squares / (n - 1))) };
}

function describe(measurement: SampleMeasurement): Spread {
  if ("bins" in measurement)
    return describeValues(
      measurement.bins.flatMap((bin) => Array<number>(bin.n).fill(bin.at)),
      "counts",
    );
  if ("strata" in measurement) {
    const limits = (key: "min" | "max") =>
      measurement.strata.flatMap((part) => part[key] ?? []);
    const complete = limits("min").length === measurement.strata.length;
    return {
      basis: "summary",
      ...combineStrata(measurement.strata),
      min: complete ? Math.min(...limits("min")) : null,
      max: complete ? Math.max(...limits("max")) : null,
      values: [],
    };
  }
  const { n, mean, sd, se, cv, variance, min, max } = measurement;
  const spread =
    sd ??
    (se !== undefined
      ? se * Math.sqrt(n!)
      : variance !== undefined
        ? Math.sqrt(variance)
        : (mean * cv!) / 100);
  return {
    basis: "summary",
    n,
    mean,
    sd: round(spread),
    min: min ?? null,
    max: max ?? null,
    values: [],
  };
}

export function compileSkullReferences(
  sources: readonly SkullReferenceSource[],
  taxonIds: ReadonlySet<string>,
): SkullReferences {
  const diagnostics: Diagnostic[] = [];
  const report = (key: string, field: string, value: unknown, rule: string) =>
    diagnostics.push({
      source: "content/skull-references",
      key,
      field,
      value,
      rule,
      suggestion: "Check the value against the cited page.",
    });
  const result: SkullReferences = {
    sources: [],
    groups: [],
    skulls: [],
    correlations: [],
  };
  const seen = new Set<string>();

  for (const source of [...sources].sort((a, b) =>
    a.reference_id.localeCompare(b.reference_id),
  )) {
    const referenceId = source.reference_id;
    if (seen.has(referenceId))
      report(
        referenceId,
        "reference_id",
        referenceId,
        "Duplicate reference ID",
      );
    seen.add(referenceId);
    result.sources.push({
      referenceId,
      kind: source.kind,
      authors: source.authors,
      year: source.year,
      title: source.title,
      container: source.container,
      url: source.url,
      doi: source.doi ?? null,
      licence: source.licence,
      accessed: source.accessed,
      readFrom: source.read_from,
      readingNotes: source.reading_notes ?? null,
    });

    for (const sample of source.samples) {
      const sampleId = `${referenceId}/${sample.sample_id}`;
      if (!taxonIds.has(sample.taxon_id))
        report(sampleId, "taxon_id", sample.taxon_id, "Unknown taxon");
      const shared = {
        sampleId,
        referenceId,
        taxonId: sample.taxon_id,
        sex: sample.sex,
        ageGroup: sample.age_group,
        region: sample.region,
      };
      const add = (
        key: MeasurementKey,
        fit: "same" | "close",
        data: Spread,
      ) => {
        const variation = data.sd === null ? null : data.sd / data.mean;
        if (
          variation !== null &&
          (data.n === null || data.n >= 5) &&
          (variation < plausibleVariation.min ||
            variation > plausibleVariation.max)
        )
          report(sampleId, key, data, "Implausible spread for a skull sample");
        result.groups.push({
          ...shared,
          groupId: `${sampleId}/${key}`,
          key,
          unit: measurementDefinitions[key].unit,
          ageLabel: sample.age_label,
          area: sample.area,
          period: sample.period ?? null,
          fit,
          ...data,
        });
      };

      for (const { between, r } of sample.correlations ?? [])
        result.correlations.push({ sampleId, between, r });
      for (const [key, measurement] of Object.entries(
        sample.measurements ?? {},
      ) as [MeasurementKey, SampleMeasurement][])
        add(key, measurement.fit, describe(measurement));

      const columns = sample.skull_columns ?? [];
      const skulls: ReferenceSkull[] = (sample.skulls ?? []).map((row) => ({
        ...shared,
        values: Object.fromEntries(
          columns.flatMap((key, index) => {
            const value = row[index];
            return typeof value === "number" ? [[key, value]] : [];
          }),
        ),
      }));
      result.skulls.push(...skulls);
      for (const key of columns) {
        const values = skulls.flatMap((skull) => skull.values[key] ?? []);
        if (values.length)
          add(key, sample.fit![key]!, describeValues(values, "skulls"));
      }
    }
  }
  if (diagnostics.length)
    throw new ValidationError("Skull reference validation failed", diagnostics);
  return result;
}
