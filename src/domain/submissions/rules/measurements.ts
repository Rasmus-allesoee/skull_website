import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";
import { measurementDefinitions } from "@/domain/content/types";

import type { SubmissionProfile } from "../identification";
import { assessPlausibility } from "../plausibility";
import type { RangeLineage } from "../plausibility";
import type { FindingDraft, RuleDefinition, RuleSubject } from "./types";

const everywhere = ["browser", "server", "processing"] as const;

function recorded(subject: RuleSubject) {
  return Object.entries(subject.answers.measurements?.values ?? {}).filter(
    (
      entry,
    ): entry is [
      MeasurementField,
      { value: number; method: "calipers" | "approximate" },
    ] => entry[1] !== undefined,
  );
}

function label(field: MeasurementField) {
  return measurementDefinitions[measurementFields[field]].label;
}

function unit(field: MeasurementField) {
  return measurementDefinitions[measurementFields[field]].unit;
}

function applies(field: MeasurementField, profile: SubmissionProfile) {
  return (
    measurementDefinitions[measurementFields[field]]
      .profiles as readonly string[]
  ).includes(profile);
}

/** Decimal places as typed, ignoring binary floating-point noise. */
export function decimalPlaces(value: number): number {
  if (!Number.isFinite(value)) return Infinity;
  const [, fraction = ""] = String(value).split(".");
  if (!String(value).includes("e")) return fraction.length;
  const exponent = Number(String(value).split("e")[1]);
  return Math.max(0, fraction.length - exponent);
}

function maximumFor(
  field: MeasurementField,
  profile: SubmissionProfile,
  subject: RuleSubject,
) {
  const bounds = subject.context.config.measurements.absolute_maximum[profile];
  if (field === "skull_mass_g") return bounds.skull_mass_g;
  if (field === "body_mass_g") return bounds.body_mass_g;
  return bounds.length_mm;
}

function lineage(subject: RuleSubject): RangeLineage | null {
  const identification = subject.identification;
  if (!identification) return null;
  return {
    taxonId: identification.existing?.taxonId ?? null,
    genusName: identification.genusName,
    familyName: identification.familyName,
    orderName: identification.orderName,
    className: identification.className,
  };
}

const format = (value: number) => value.toLocaleString("en");

/**
 * Poor and Fragmentary skulls record what remains (owner decision Q1), so
 * their measurements can legitimately fall below the published range.
 */
export function isIncomplete(condition: string | undefined): boolean {
  return condition === "poor" || condition === "fragmentary";
}

export const measurementRules: RuleDefinition[] = [
  {
    id: "MEAS-VALUE",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "A measurement must be a positive number with at most two decimals",
    runsIn: everywhere,
    check: (subject) =>
      recorded(subject).flatMap(([field, { value }]): FindingDraft[] => {
        const maxDecimals = subject.context.config.measurements.max_decimals;
        if (!(value > 0)) {
          return [
            {
              field: `measurements.values.${field}`,
              message: `${label(field)} must be greater than zero. Leave it empty if it was not measured.`,
            },
          ];
        }
        return decimalPlaces(value) > maxDecimals
          ? [
              {
                field: `measurements.values.${field}`,
                message: `${label(field)} can have at most ${maxDecimals} decimals.`,
              },
            ]
          : [];
      }),
  },
  {
    id: "MEAS-PROFILE",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "A measurement must belong to the animal's class profile",
    guide: { page: "methodology" },
    runsIn: everywhere,
    check: (subject) => {
      const profile = subject.identification?.profile;
      if (!profile) return [];
      return recorded(subject)
        .filter(([field]) => !applies(field, profile))
        .map(([field]) => ({
          field: `measurements.values.${field}`,
          message: `${label(field)} is not recorded for ${profile === "bird" ? "birds" : "mammals"}. Remove it.`,
        }));
    },
  },
  {
    id: "MEAS-BOUND",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "A measurement above the class's absolute maximum",
    runsIn: everywhere,
    check: (subject) => {
      const profile = subject.identification?.profile;
      if (!profile) return [];
      return recorded(subject).flatMap(([field, { value }]) => {
        const maximum = maximumFor(field, profile, subject);
        return value > maximum
          ? [
              {
                field: `measurements.values.${field}`,
                message: `${label(field)} of ${format(value)} ${unit(field)} is impossible for a ${profile}; the limit is ${format(maximum)} ${unit(field)}. Check the unit and the number.`,
              },
            ]
          : [];
      });
    },
  },
  {
    id: "MEAS-PART",
    revision: 1,
    scope: "cross-field",
    severity: "block",
    title: "A part larger than the whole it belongs to, by definition",
    guide: { page: "methodology" },
    runsIn: everywhere,
    check: (subject) => relationFindings(subject, "block"),
  },
  {
    id: "MEAS-RELATION",
    revision: 1,
    scope: "cross-field",
    severity: "warn",
    title: "An unusual relation between two measurements",
    guide: { page: "methodology" },
    runsIn: everywhere,
    check: (subject) => relationFindings(subject, "warn"),
  },
  {
    id: "MEAS-REMAINING",
    revision: 1,
    scope: "cross-field",
    severity: "tip",
    title: "An incomplete skull's length is the length of what remains",
    guide: { page: "data-guide", anchor: "condition" },
    runsIn: everywhere,
    check: ({ answers }) =>
      isIncomplete(answers.biology?.condition) &&
      answers.measurements?.values?.skull_length_mm !== undefined &&
      !answers.biology?.condition_description?.trim()
        ? [
            {
              field: "biology.condition_description",
              message:
                "For an incomplete skull, skull length is the greatest length of what remains. Say what is missing in the condition description, so visitors read the length and the photos correctly.",
            },
          ]
        : [],
  },
  {
    id: "MEAS-PHOTO",
    revision: 1,
    scope: "cross-field",
    severity: "warn",
    title: "Two measurements disagree with the skull's shape in a photo",
    guide: { page: "methodology" },
    runsIn: everywhere,
    check: photoConsistencyFindings,
  },
  {
    id: "MEAS-UNIT",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "A value that looks like centimetres or kilograms",
    guide: { page: "methodology" },
    runsIn: everywhere,
    check: (subject) =>
      plausibilityFindings(subject)
        .filter((entry) => entry.unit)
        .map((entry) => entry.finding),
  },
  {
    id: "MEAS-RANGE",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "Outside the range published for related specimens",
    guide: { page: "methodology" },
    runsIn: everywhere,
    check: (subject) =>
      plausibilityFindings(subject)
        .filter((entry) => !entry.unit)
        .map((entry) => entry.finding),
  },
];

/**
 * A ratio of two measurements against the skull's outline in a photo
 * (plan section 5.3, item 4): skull width ÷ length against the dorsal view,
 * skull height ÷ length against the lateral view. The photo and the values
 * describe the same skull, so this holds for any species or age. Only a
 * reliable outline counts: a transparent cut-out, the checking model's
 * outline from the form, or a photo processing re-measured from its
 * automatic cut-out.
 */
function photoConsistencyFindings(subject: RuleSubject): FindingDraft[] {
  const values = subject.answers.measurements?.values ?? {};
  return subject.context.config.measurements.photo_consistency.flatMap(
    (check) => {
      const measured = values[check.measurement]?.value;
      const against = values[check.against]?.value;
      const photo = subject.answers.photos?.[check.view];
      const mask = photo?.quality?.mask;
      const exact = photo?.has_alpha || mask === "alpha" || mask === "model";
      if (!measured || !against || !photo?.subject || !exact) return [];
      const { width, height } = photo.subject;
      const shape = Math.min(width, height) / Math.max(width, height);
      const ratio = measured / against;
      const agreement = ratio / shape;
      if (agreement >= check.min && agreement <= check.max) return [];
      const what = check.view === "dorsal" ? "wide" : "high";
      return [
        {
          field: `measurements.values.${check.measurement}`,
          message: `${label(check.measurement)} ÷ ${label(check.against).toLowerCase()} is ${ratio.toFixed(2)}, but in the ${check.view} photo the skull is ${shape.toFixed(2)} times as ${what} as it is long. Check both values: a swapped or mistyped value is the usual cause.`,
        },
      ];
    },
  );
}

function relationFindings(
  subject: RuleSubject,
  severity: "block" | "warn",
): FindingDraft[] {
  const values = subject.answers.measurements?.values ?? {};
  return subject.context.config.measurements.relations
    .filter((relation) => relation.severity === severity)
    .flatMap((relation) => {
      const part = values[relation.part];
      const whole = values[relation.whole];
      if (!part || !whole || part.value <= whole.value) return [];
      return [
        {
          field: `measurements.values.${relation.part}`,
          message:
            severity === "block"
              ? `${label(relation.part)} (${format(part.value)} ${unit(relation.part)}) cannot exceed ${label(relation.whole).toLowerCase()} (${format(whole.value)} ${unit(relation.whole)}). One of them is wrong.`
              : `${label(relation.part)} (${format(part.value)} ${unit(relation.part)}) is larger than ${label(relation.whole).toLowerCase()} (${format(whole.value)} ${unit(relation.whole)}). That is unusual; check both values.`,
        },
      ];
    });
}

function plausibilityFindings(
  subject: RuleSubject,
): { unit: boolean; finding: FindingDraft }[] {
  const ranges = subject.context.ranges;
  const tree = lineage(subject);
  const profile = subject.identification?.profile;
  if (!ranges || !tree || !profile) return [];
  return recorded(subject).flatMap(
    ([field, { value }]): { unit: boolean; finding: FindingDraft }[] => {
      if (!(value > 0) || !applies(field, profile)) return [];
      const outcome = assessPlausibility(
        field,
        value,
        tree,
        ranges,
        subject.context.config,
      );
      if (!outcome || outcome.kind === "plausible") return [];
      const { window } = outcome;
      // What remains of an incomplete skull may be shorter or lighter than a
      // whole one; only values above the range are unusual for it.
      if (
        outcome.kind === "outside_range" &&
        value < window.low &&
        isIncomplete(subject.answers.biology?.condition)
      ) {
        return [];
      }
      const scope =
        window.level === "taxon"
          ? "this species in the collection"
          : `the ${window.level} ${window.name} in the collection`;
      const range = `${format(window.stats.min)}–${format(window.stats.max)} ${unit(field)} across ${window.stats.count} specimens`;
      if (outcome.kind === "unit_slip") {
        return [
          {
            unit: true,
            finding: {
              field: `measurements.values.${field}`,
              message: `${label(field)} of ${format(value)} ${unit(field)} looks like ${outcome.from === "cm" ? "centimetres" : "kilograms"}: ${scope} measures ${range}.`,
              fix: {
                field: `measurements.values.${field}`,
                value: outcome.suggestion,
                label: `Convert to ${format(outcome.suggestion)} ${unit(field)}`,
              },
            },
          },
        ];
      }
      return [
        {
          unit: false,
          finding: {
            field: `measurements.values.${field}`,
            message: `${label(field)} of ${format(value)} ${unit(field)} is outside the usual values: ${scope} measures ${range}. Check the value; unusual specimens are welcome.`,
          },
        },
      ];
    },
  );
}
