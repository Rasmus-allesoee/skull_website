import type { MediaSource } from "@/domain/content/schemas";
import type { SpecimenSource } from "@/domain/content/sources";
import type { MediaAsset } from "@/domain/content/types";
import { pointPrecisionChoices } from "@/domain/vocabulary/choices";

import type { PublishedPhotoFingerprints } from "@/domain/submissions/rules/types";
import type {
  PhotoAnswer,
  SubmissionAnswers,
} from "@/domain/submissions/schema";

/**
 * Expresses a published record as the answers a person would give, so the
 * real collection can be re-checked against the rules ("no false blocks on
 * real data", plan section 5.1) and pushed through ingest as a fidelity test.
 *
 * Legacy records without an identification confidence get "medium", because
 * the form always asks; tests exclude that field from comparisons.
 */
export function answersFromRecord(
  specimen: SpecimenSource,
  declaration: MediaSource,
  assets: readonly MediaAsset[],
  fingerprints: PublishedPhotoFingerprints,
): SubmissionAnswers {
  const credit = specimen.contributor_credit ?? specimen.owner_credit;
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

  const photos: Record<
    string,
    PhotoAnswer & { orientation?: "left" | "right" }
  > = {};
  declaration.assets.forEach((asset, index) => {
    const media = assets.find(
      (entry) =>
        entry.specimenId === specimen.specimen_id && entry.view === asset.view,
    )!;
    const fingerprint = fingerprints.photos.find(
      (entry) =>
        entry.specimen_id === specimen.specimen_id && entry.view === asset.view,
    );
    photos[asset.view] = {
      file: `photos/${asset.view}.webp`,
      media_type: "image/webp",
      bytes: media.bytes,
      width: media.width,
      height: media.height,
      sha256: `${specimen.specimen_id.slice(5)}${index}`.padEnd(64, "a"),
      has_alpha: true,
      subject: {
        width: media.subjectBounds.width,
        height: media.subjectBounds.height,
      },
      ...(fingerprint
        ? {
            fingerprint: {
              hash: fingerprint.hash,
              mirrored: fingerprint.mirrored,
            },
          }
        : {}),
      ...(asset.view === "lateral" ? { orientation: asset.orientation } : {}),
    };
  });

  return prune({
    identification: {
      taxon: { kind: "collection", taxon_id: specimen.taxon_id },
      confidence: specimen.identification_confidence ?? "medium",
    },
    photos,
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
      found_by: specimen.collector_credit,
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
    credit: {
      name: credit,
      photographer:
        specimen.media_credit !== credit
          ? { name: specimen.media_credit, agreed: true }
          : undefined,
      own_label: specimen.specimen_id_raw,
      photographed_on: specimen.photographed_on,
    },
    consents: {
      photos: true,
      licence: true,
      possession: true,
      not_human: true,
      privacy: true,
    },
  }) as SubmissionAnswers;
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
