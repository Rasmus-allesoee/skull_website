import type { SpecimenSource } from "@/domain/content/sources";
import { pointPrecisionChoices } from "@/domain/vocabulary/choices";
import { submissionAnswersSchema } from "./schema";
import type { SubmissionAnswers } from "./schema";

export interface CorrectionBase {
  specimen_id: string;
  base_sha256: string;
  answers: SubmissionAnswers;
  generalized: boolean;
}

/** Only publicly editable facts. No contact data, permissions, credits or image descriptors. */
export function specimenFacts(specimen: SpecimenSource): SubmissionAnswers {
  const point =
    specimen.latitude !== undefined && specimen.longitude !== undefined
      ? {
          latitude: specimen.latitude,
          longitude: specimen.longitude,
          precision:
            specimen.coordinate_precision === "exact"
              ? ("exact" as const)
              : (pointPrecisionChoices.find(
                  (choice) =>
                    choice.uncertaintyM !== null &&
                    choice.uncertaintyM >=
                      (specimen.coordinate_uncertainty_m ?? 0),
                )?.value ?? "25km"),
        }
      : undefined;
  const preparation = specimen.preparation;
  const amount = (value: { value: number; status: string } | undefined) =>
    value
      ? {
          value: value.value,
          ...(value.status === "approximate" ? { approximate: true } : {}),
        }
      : undefined;
  const duration = <U extends "days" | "hours">(
    value: { value: number; status: string } | undefined,
    unit: U,
  ) => {
    const recorded = amount(value);
    return recorded ? { ...recorded, unit } : undefined;
  };

  return submissionAnswersSchema.parse(
    prune({
      identification: {
        taxon: { kind: "collection", taxon_id: specimen.taxon_id },
        confidence: specimen.identification_confidence,
      },

      measurements: {
        values: Object.fromEntries(
          Object.entries(specimen.measurements ?? {}).map(([field, value]) => [
            field,
            {
              value: value!.value,
              method: value!.status === "measured" ? "calipers" : "approximate",
            },
          ]),
        ),
      },
      biology: {
        condition: specimen.condition,
        condition_description: specimen.condition_description,
        age_class: specimen.age_class,
        age_detail: specimen.age_detail,
        sex: specimen.sex === "intersex" ? undefined : specimen.sex,
        pathology: specimen.pathology_status
          ? {
              status: specimen.pathology_status,
              description: specimen.pathology_description,
            }
          : undefined,
        trauma: specimen.trauma_status
          ? {
              status: specimen.trauma_status,
              description: specimen.trauma_description,
            }
          : undefined,
        missing_teeth_count: specimen.missing_teeth_count,
        skeleton: specimen.skeleton_completeness,
      },
      location: {
        country: specimen.country_code ?? "unknown",
        place_name: specimen.location_label,
        point,
        date_found: specimen.acquisition_date,
        acquisition_source: specimen.acquisition_source,

        story: specimen.collection_history,
      },
      preparation: preparation
        ? {
            defleshing: preparation.defleshing_method,
            defleshing_duration: duration(
              preparation.defleshing_duration_days,
              "days",
            ),
            degreasing: preparation.degreasing_agents,
            degreasing_duration: duration(
              preparation.degreasing_duration_days,
              "days",
            ),
            whitening: preparation.whitening_method,
            hydrogen_peroxide_percent: amount(
              preparation.hydrogen_peroxide_percent,
            ),
            whitening_duration: duration(
              preparation.whitening_duration_hours,
              "hours",
            ),
            notes: preparation.preparation_notes,
          }
        : undefined,
    }),
  );
}

/** Drops undefined values and objects left empty, as a form would. */
function prune(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (value === null || typeof value !== "object") return value;
  const entries = Object.entries(value)
    .map(([key, entry]) => [key, prune(entry)] as const)
    .filter(
      ([, entry]) =>
        entry !== undefined &&
        !(
          typeof entry === "object" &&
          entry !== null &&
          !Array.isArray(entry) &&
          Object.keys(entry).length === 0
        ),
    );
  return Object.fromEntries(entries);
}

export interface FactChange {
  field: string;
  before: string;
  after: string;
}

/** Compare leaf values, keeping lists and the selected identification readable. */
export function factChanges(
  base: SubmissionAnswers,
  edited: SubmissionAnswers,
): FactChange[] {
  const result: FactChange[] = [];
  function walk(field: string, left: unknown, right: unknown) {
    if (left === right) return;
    const record = (v: unknown): v is Record<string, unknown> =>
      !!v && typeof v === "object" && !Array.isArray(v);
    if (field !== "identification.taxon" && (record(left) || record(right))) {
      const a = record(left) ? left : {},
        b = record(right) ? right : {};
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)]))
        walk(field + "." + key, a[key], b[key]);
      return;
    }
    const display = (v: unknown): string => {
      if (v === undefined) return "Not recorded";
      if (Array.isArray(v)) return v.join(", ");
      if (record(v))
        return String(
          v.taxon_id ??
            (record(v.match) ? v.match.canonical_name : v.scientific_name),
        );
      return String(v);
    };
    if (JSON.stringify(left) !== JSON.stringify(right))
      result.push({ field, before: display(left), after: display(right) });
  }
  for (const key of [
    "identification",
    "biology",
    "measurements",
    "location",
    "preparation",
  ] as const)
    walk(key, base[key], edited[key]);
  return result;
}
