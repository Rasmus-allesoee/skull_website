import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";
import { canonicalViews, measurementDefinitions } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";

import type { SubmissionProfile } from "./identification";
import type { SubmissionAnswers, SubmissionMode } from "./schema";

/**
 * The field registry (submission plan sections 4.2–4.4): every question the
 * form asks, its step, its tier and where its guidance lives. The required
 * rule, the completeness meter and the form's step headers all read it.
 */

export type FieldTier = "required" | "recommended" | "optional";

export const submissionSteps = [
  { step: 1, title: "What animal is it?" },
  { step: 2, title: "Photos" },
  { step: 3, title: "Measurements" },
  { step: 4, title: "Condition and biology" },
  { step: 5, title: "Where, when and how" },
  { step: 6, title: "Cleaning and preparation" },
  { step: 7, title: "Credit and rights" },
] as const;

export type SubmissionStep = (typeof submissionSteps)[number]["step"];

/** A guide section; the form links each ⓘ and finding to one. */
export interface GuideLink {
  page:
    | "photo-guide"
    | "data-guide"
    | "methodology"
    | "preparation-guide"
    | "terms"
    | "privacy";
  anchor?: string;
}

/** The parts of a submission that a field can depend on. */
export interface FieldContext {
  answers: SubmissionAnswers;
  mode: SubmissionMode;
  /** Known once the animal is identified as a mammal or bird. */
  profile: SubmissionProfile | null;
  contactEmail?: string | undefined;
}

export interface FieldDefinition {
  /** Stable dotted path into the payload, also used on findings. */
  id: string;
  step: SubmissionStep;
  label: string;
  tier: FieldTier;
  /** What the answer becomes in the canonical record. */
  canonical: string;
  guide?: GuideLink;
  /** The field is asked only for these profiles (unknown profile: asked). */
  profiles?: readonly SubmissionProfile[];
  /** The field is asked only in these modes. */
  modes?: readonly SubmissionMode[];
  /** The field is asked only when this holds, such as orientation after a lateral photo. */
  askedWhen?: (context: FieldContext) => boolean;
  /** A dedicated rule reports this field when it is missing, instead of REQ-FIELD. */
  missingRule?: string;
  /** What REQ-FIELD says when this required field is missing, if "Answer …" would not tell the person what to do. */
  missingMessage?: string;
  answered: (context: FieldContext) => boolean;
}

const hasText = (value: string | undefined) =>
  value !== undefined && value.trim().length > 0;

const viewLabels: Record<CanonicalView, string> = {
  lateral: "Lateral photo",
  oblique: "Oblique photo",
  frontal: "Frontal photo",
  dorsal: "Dorsal photo",
  ventral: "Ventral photo",
  "mandible-dorsal": "Mandible photo, from above",
};

const photoFields: FieldDefinition[] = canonicalViews.map((view) => ({
  id: `photos.${view}`,
  step: 2,
  label: viewLabels[view],
  tier: view === "lateral" ? "required" : "recommended",
  canonical: `Media asset (${view})`,
  ...(view === "lateral" ? { missingRule: "IMG-LATERAL" } : {}),
  guide: { page: "photo-guide", anchor: view },
  answered: ({ answers }) => answers.photos?.[view] !== undefined,
}));

const measurementTier = (field: MeasurementField): FieldTier =>
  field === "skull_length_mm"
    ? "required"
    : field === "skull_mass_g"
      ? "recommended"
      : "optional";

const measurementFieldDefinitions: FieldDefinition[] = (
  Object.entries(measurementFields) as [
    MeasurementField,
    keyof typeof measurementDefinitions,
  ][]
).map(([field, key]) => {
  const definition = measurementDefinitions[key];
  const profiles = (definition.profiles as readonly string[]).filter(
    (profile): profile is SubmissionProfile =>
      profile === "mammal" || profile === "bird",
  );
  return {
    id: `measurements.values.${field}`,
    step: 3,
    label: `${definition.label} (${definition.unit})`,
    tier: measurementTier(field),
    canonical: `${field} + status`,
    guide: { page: "methodology", anchor: field },
    ...(profiles.length < 2 ? { profiles } : {}),
    answered: ({ answers }) =>
      answers.measurements?.values?.[field] !== undefined,
  };
});

export const fieldRegistry: readonly FieldDefinition[] = [
  {
    id: "identification.taxon",
    step: 1,
    label: "What animal is it?",
    tier: "required",
    canonical: "Existing taxon, or a new taxon from GBIF",
    guide: { page: "data-guide", anchor: "identification" },
    answered: ({ answers }) => answers.identification?.taxon !== undefined,
  },
  {
    id: "identification.confidence",
    step: 1,
    label: "How sure are you?",
    tier: "required",
    canonical: "identification_confidence",
    guide: { page: "data-guide", anchor: "identification" },
    answered: ({ answers }) => answers.identification?.confidence !== undefined,
  },
  {
    id: "correction.reason",
    label: "Reason for the correction",
    step: 2,
    tier: "required",
    canonical: "Private review only",
    askedWhen: ({ answers }) => !!answers.correction,
    answered: ({ answers }) => hasText(answers.correction?.reason),
  },
  ...photoFields,
  {
    id: "photos.lateral.orientation",
    step: 2,
    label: "Which way does the snout point?",
    tier: "required",
    canonical: "orientation",
    guide: { page: "photo-guide", anchor: "lateral" },
    askedWhen: ({ answers }) => answers.photos?.lateral !== undefined,
    answered: ({ answers }) =>
      answers.photos?.lateral?.orientation !== undefined,
  },
  ...measurementFieldDefinitions,
  {
    id: "biology.condition",
    step: 4,
    label: "Condition",
    tier: "required",
    canonical: "condition",
    guide: { page: "data-guide", anchor: "condition" },
    answered: ({ answers }) => answers.biology?.condition !== undefined,
  },
  {
    id: "biology.condition_description",
    step: 4,
    label: "Condition description",
    tier: "optional",
    canonical: "condition_description",
    answered: ({ answers }) => hasText(answers.biology?.condition_description),
  },
  {
    id: "biology.age_class",
    step: 4,
    label: "Age class",
    tier: "recommended",
    canonical: "age_class",
    guide: { page: "data-guide", anchor: "age" },
    answered: ({ answers }) => answers.biology?.age_class !== undefined,
  },
  {
    id: "biology.age_detail",
    step: 4,
    label: "How did you judge age?",
    tier: "optional",
    canonical: "age_detail",
    answered: ({ answers }) => hasText(answers.biology?.age_detail),
  },
  {
    id: "biology.sex",
    step: 4,
    label: "Sex",
    tier: "optional",
    canonical: "sex",
    answered: ({ answers }) => answers.biology?.sex !== undefined,
  },
  {
    id: "biology.pathology",
    step: 4,
    label: "Pathology",
    tier: "optional",
    canonical: "pathology_status + pathology_description",
    guide: { page: "data-guide", anchor: "pathology-and-trauma" },
    answered: ({ answers }) => answers.biology?.pathology !== undefined,
  },
  {
    id: "biology.trauma",
    step: 4,
    label: "Trauma",
    tier: "optional",
    canonical: "trauma_status + trauma_description",
    guide: { page: "data-guide", anchor: "pathology-and-trauma" },
    answered: ({ answers }) => answers.biology?.trauma !== undefined,
  },
  {
    id: "biology.missing_teeth_count",
    step: 4,
    label: "Missing teeth",
    tier: "optional",
    canonical: "missing_teeth_count",
    profiles: ["mammal"],
    answered: ({ answers }) =>
      answers.biology?.missing_teeth_count !== undefined,
  },
  {
    id: "biology.skeleton",
    step: 4,
    label: "Did you keep the rest of the skeleton?",
    tier: "optional",
    canonical: "skeleton_completeness",
    answered: ({ answers }) => answers.biology?.skeleton !== undefined,
  },
  {
    id: "location.country",
    step: 5,
    label: "Country",
    tier: "required",
    canonical: "country_code",
    guide: { page: "data-guide", anchor: "location" },
    answered: ({ answers }) => hasText(answers.location?.country),
  },
  {
    id: "location.place_name",
    step: 5,
    label: "Place name",
    tier: "recommended",
    canonical: "location_label",
    guide: { page: "data-guide", anchor: "location" },
    answered: ({ answers }) => hasText(answers.location?.place_name),
  },
  {
    id: "location.point",
    step: 5,
    label: "Map point",
    tier: "recommended",
    canonical:
      "latitude, longitude, coordinate_precision, coordinate_uncertainty_m",
    guide: { page: "data-guide", anchor: "location" },
    answered: ({ answers }) => answers.location?.point !== undefined,
  },
  {
    id: "location.date_found",
    step: 5,
    label: "Date found",
    tier: "recommended",
    canonical: "acquisition_date",
    answered: ({ answers }) => answers.location?.date_found !== undefined,
  },
  {
    id: "location.acquisition_source",
    step: 5,
    label: "How did you get it?",
    tier: "recommended",
    canonical: "acquisition_source",
    answered: ({ answers }) =>
      answers.location?.acquisition_source !== undefined,
  },
  {
    id: "location.found_by",
    step: 5,
    label: "Collected by someone else?",
    tier: "optional",
    canonical: "collector_credit",
    answered: ({ answers }) => hasText(answers.location?.found_by),
  },
  {
    id: "location.story",
    step: 5,
    label: "Story",
    tier: "optional",
    canonical: "collection_history",
    answered: ({ answers }) => hasText(answers.location?.story),
  },
  {
    id: "preparation",
    step: 6,
    label: "Cleaning and preparation",
    tier: "optional",
    canonical: "preparation",
    guide: { page: "preparation-guide" },
    answered: ({ answers }) =>
      answers.preparation !== undefined &&
      Object.keys(answers.preparation).length > 0,
  },
  {
    id: "credit.name",
    step: 7,
    label: "Public credit name",
    tier: "required",
    canonical:
      "contributor_credit, owner_credit, specimen_credit, media_credit",
    answered: ({ answers }) => hasText(answers.credit?.name),
  },
  {
    id: "credit.photographer",
    step: 7,
    label: "Photographer, if someone else",
    tier: "optional",
    canonical: "media_credit",
    answered: ({ answers }) => answers.credit?.photographer !== undefined,
  },
  {
    id: "contact.email",
    step: 7,
    label: "Email (private)",
    tier: "required",
    canonical: "Private manifest only",
    // The address counts only once its code is confirmed (owner decision Q7).
    missingMessage:
      "Confirm your email: press Send code, then type the 6-digit code from the email.",
    modes: ["hosted"],
    answered: ({ contactEmail }) => hasText(contactEmail),
  },
  {
    id: "credit.own_label",
    step: 7,
    label: "Your own label for the specimen",
    tier: "optional",
    canonical: "specimen_id_raw",
    answered: ({ answers }) => hasText(answers.credit?.own_label),
  },
  {
    id: "credit.photographed_on",
    step: 7,
    label: "Date photographed",
    tier: "optional",
    canonical: "photographed_on",
    answered: ({ answers }) => answers.credit?.photographed_on !== undefined,
  },
  ...(
    [
      ["photos", "The photos are mine, or I have permission to use them"],
      ["licence", "I grant the licence in the contributor terms"],
      ["possession", "I legally own or hold the specimen"],
      ["not_human", "The specimen is not human"],
      ["privacy", "I have read the privacy notice"],
    ] as const
  ).map(([key, label]): FieldDefinition => ({
    id: `consents.${key}`,
    step: 7,
    label,
    tier: "required",
    canonical: "Rights fields and terms version",
    guide: { page: key === "privacy" ? "privacy" : "terms" },
    answered: ({ answers }) => answers.consents?.[key] === true,
  })),
];

/** Fields the form asks in this context, in registry order. */
export function applicableFields(context: FieldContext): FieldDefinition[] {
  return fieldRegistry
    .filter(
      (field) =>
        (!context.answers.correction ||
          (!field.id.startsWith("photos.") &&
            !field.id.startsWith("credit.") &&
            field.id !== "location.found_by" &&
            (!field.id.startsWith("consents.") ||
              ["consents.licence", "consents.privacy"].includes(field.id)))) &&
        (!field.modes || field.modes.includes(context.mode)) &&
        (!field.profiles ||
          context.profile === null ||
          field.profiles.includes(context.profile)) &&
        (!field.askedWhen || field.askedWhen(context)),
    )
    .map((field) =>
      context.answers.correction && field.id === "identification.confidence"
        ? { ...field, tier: "optional" as const }
        : field,
    );
}

export type CompletenessLevel = "incomplete" | "basic" | "good" | "excellent";

export interface Completeness {
  level: CompletenessLevel;
  required: { done: number; total: number };
  recommended: { done: number; total: number };
  steps: {
    step: SubmissionStep;
    required: { done: number; total: number };
    recommended: { done: number; total: number };
  }[];
}

/**
 * The record-completeness meter (plan section 4.2, principle 7): a nudge for
 * recommended answers, never a gate and never shown publicly.
 */
export function assessCompleteness(context: FieldContext): Completeness {
  const fields = applicableFields(context);
  const tally = (tier: FieldTier, step?: SubmissionStep) => {
    const matching = fields.filter(
      (field) =>
        field.tier === tier && (step === undefined || field.step === step),
    );
    return {
      done: matching.filter((field) => field.answered(context)).length,
      total: matching.length,
    };
  };
  const required = tally("required");
  const recommended = tally("recommended");
  const share =
    recommended.total === 0 ? 1 : recommended.done / recommended.total;
  const level: CompletenessLevel =
    required.done < required.total
      ? "incomplete"
      : share === 1
        ? "excellent"
        : share >= 0.5
          ? "good"
          : "basic";
  return {
    level,
    required,
    recommended,
    steps: submissionSteps.map(({ step }) => ({
      step,
      required: tally("required", step),
      recommended: tally("recommended", step),
    })),
  };
}
