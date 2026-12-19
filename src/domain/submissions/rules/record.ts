import { pointPrecisionChoices } from "@/domain/vocabulary/choices";
import { countryName, isCountryCode } from "@/domain/vocabulary/countries";

import {
  distanceToCountryKm,
  isNearCountry,
  suggestedCorrections,
} from "../borders";
import { formatCoordinates, roundCoordinate } from "../coordinates";

import { factChanges } from "../corrections";
import { applicableFields } from "../fields";
import type { SubmissionAnswers } from "../schema";
import { isEmailAddress, normalizeEmail } from "../tokens";
import { decimalPlaces } from "./measurements";
import type { FindingDraft, RuleDefinition, RuleSubject } from "./types";

const everywhere = ["browser", "server", "processing"] as const;

type LimitName = "short" | "medium" | "long";

interface TextField {
  field: string;
  label: string;
  limit: LimitName;
  /** Shown on the website; private fields skip the contact-details check. */
  public: boolean;
  /** Line breaks are allowed in longer free text. */
  multiline: boolean;
  read: (subject: RuleSubject) => string | undefined;
}

const textFields: TextField[] = [
  {
    field: "correction.reason",
    label: "Reason for the correction",
    limit: "long",
    public: true,
    multiline: true,
    read: ({ answers }) => answers.correction?.reason,
  },
  {
    field: "credit.name",
    label: "Public credit name",
    limit: "short",
    public: true,
    multiline: false,
    read: ({ answers }) => answers.credit?.name,
  },
  {
    field: "credit.photographer.name",
    label: "Photographer",
    limit: "short",
    public: true,
    multiline: false,
    read: ({ answers }) => answers.credit?.photographer?.name,
  },
  {
    field: "credit.own_label",
    label: "Your own label",
    limit: "short",
    public: true,
    multiline: false,
    read: ({ answers }) => answers.credit?.own_label,
  },
  {
    field: "location.place_name",
    label: "Place name",
    limit: "short",
    public: true,
    multiline: false,
    read: ({ answers }) => answers.location?.place_name,
  },
  {
    field: "location.found_by",
    label: "Collected by",
    limit: "short",
    public: true,
    multiline: false,
    read: ({ answers }) => answers.location?.found_by,
  },
  {
    field: "biology.condition_description",
    label: "Condition description",
    limit: "medium",
    public: true,
    multiline: true,
    read: ({ answers }) => answers.biology?.condition_description,
  },
  {
    field: "biology.age_detail",
    label: "How age was judged",
    limit: "medium",
    public: true,
    multiline: true,
    read: ({ answers }) => answers.biology?.age_detail,
  },
  {
    field: "biology.pathology.description",
    label: "Pathology description",
    limit: "medium",
    public: true,
    multiline: true,
    read: ({ answers }) => answers.biology?.pathology?.description,
  },
  {
    field: "biology.trauma.description",
    label: "Trauma description",
    limit: "medium",
    public: true,
    multiline: true,
    read: ({ answers }) => answers.biology?.trauma?.description,
  },
  {
    field: "location.story",
    label: "Story",
    limit: "long",
    public: true,
    multiline: true,
    read: ({ answers }) => answers.location?.story,
  },
  {
    field: "preparation.notes",
    label: "Preparation notes",
    limit: "long",
    public: true,
    multiline: true,
    read: ({ answers }) => answers.preparation?.notes,
  },
  {
    field: "contact.curator_note",
    label: "Note to the curator",
    limit: "long",
    public: false,
    multiline: true,
    read: ({ contactNote }) => contactNote,
  },
];

/** The character limit of a free-text field, for the form's counters. */
export function textLimit(
  field: string,
  limits: { short: number; medium: number; long: number },
): number | null {
  const entry = textFields.find((candidate) => candidate.field === field);
  return entry ? limits[entry.limit] : null;
}

/** Whether a free-text field accepts line breaks. */
export function isMultilineText(field: string): boolean {
  return (
    textFields.find((candidate) => candidate.field === field)?.multiline ??
    false
  );
}

function eachText(
  subject: RuleSubject,
  check: (text: string, field: TextField) => string | null,
): FindingDraft[] {
  return textFields.flatMap((field) => {
    const value = field.read(subject);
    if (value === undefined || value.trim() === "") return [];
    const message = check(value, field);
    return message ? [{ field: field.field, message }] : [];
  });
}

const controlCharacters =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‪-‮⁦-⁩]/;
const lineBreaks = /[\t\r\n]/;

const emailPattern = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i;
const urlPattern = /\b(?:https?:\/\/|www\.)\S+/i;
const phonePattern = /(?:\+\d{1,3}[\s.-]?)?(?:\d[\s.-]?){7,}\d/;
/** Dates and year ranges, removed before looking for phone numbers. */
const numericNoise = /\b\d{4}-\d{2}-\d{2}\b|\b\d{4}\s*[-–]\s*\d{2,4}\b/g;
const streetSuffix =
  "(?:vej|vejen|gade|gaden|stræde|straede|allé|alle|plads|torv|vænge|vænget|weg|straße|strasse|gatan|vägen|vagen|street|road|avenue|lane)";
const addressPatterns = [
  new RegExp(`\\p{L}+${streetSuffix}\\s+\\d+\\s?[a-z]?\\b`, "iu"),
  new RegExp(`\\b\\p{L}+\\s+${streetSuffix}\\s+\\d+\\s?[a-z]?\\b`, "iu"),
  /\b\d+\s+\p{L}+\s+(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane|drive|dr\.?)\b/iu,
];

export function containsContactDetails(text: string): boolean {
  return (
    emailPattern.test(text) ||
    urlPattern.test(text) ||
    phonePattern.test(text.replace(numericNoise, " "))
  );
}

export function looksLikeStreetAddress(text: string): boolean {
  return addressPatterns.some((pattern) => pattern.test(text));
}

/** Validates a `YYYY`, `YYYY-MM` or `YYYY-MM-DD` date's calendar values. */
export function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  if (year === undefined || Number.isNaN(year)) return false;
  if (month === undefined) return true;
  if (month < 1 || month > 12) return false;
  if (day === undefined) return true;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= days;
}

/** True when a partial date lies after `today`, compared at its own precision. */
export function isAfter(value: string, today: string): boolean {
  return value > today.slice(0, value.length);
}

const dateFields: {
  field: string;
  label: string;
  read: (answers: SubmissionAnswers) => string | undefined;
}[] = [
  {
    field: "location.date_found",
    label: "Date found",
    read: (answers) => answers.location?.date_found,
  },
  {
    field: "credit.photographed_on",
    label: "Date photographed",
    read: (answers) => answers.credit?.photographed_on,
  },
];

const amountFields = [
  ["defleshing_duration", "Defleshing time"],
  ["degreasing_duration", "Degreasing time"],
  ["hydrogen_peroxide_percent", "Hydrogen peroxide strength"],
  ["whitening_duration", "Whitening time"],
] as const;

export const recordRules: RuleDefinition[] = [
  {
    id: "CORRECTION-TARGET",
    revision: 1,
    scope: "submission",
    severity: "block",
    title: "A correction must change a current public specimen",
    runsIn: everywhere,
    check: ({ answers, context }) => {
      const target = answers.correction;
      if (!target) return [];
      const base = context.correctionBases?.[target.specimen_id];
      const problem = (message: string) => [
        { field: "correction.reason", message },
      ];
      if (!base || base.base_sha256 !== target.base_sha256)
        return problem(
          "This record has changed or is no longer available. Open the specimen again and start a fresh correction.",
        );
      if (
        answers.photos ||
        answers.credit ||
        answers.location?.found_by !== undefined
      )
        return problem(
          "Corrections cannot replace photographs, ownership or credits. Use Report a problem instead.",
        );
      const changes = factChanges(base.answers, answers);
      if (
        !answers.identification?.confidence &&
        (base.answers.identification?.confidence ||
          changes.some((c) => c.field === "identification.taxon"))
      )
        return [
          {
            field: "identification.confidence",
            message: "Choose a confidence level for the identification.",
          },
        ];
      if (!changes.length)
        return problem(
          "Change at least one fact about the specimen before sending a correction.",
        );
      if (
        base.generalized &&
        changes.some((c) => c.field.startsWith("location.point."))
      )
        return problem(
          "This location is protected. Keep the published pin unchanged and contact us about location changes.",
        );
      return [];
    },
  },
  {
    id: "REQ-FIELD",
    revision: 2,
    scope: "submission",
    severity: "block",
    title: "A required answer is missing",
    runsIn: everywhere,
    check: (subject) => {
      const context = {
        answers: subject.answers,
        mode: subject.mode,
        profile: subject.identification?.profile ?? null,
        contactEmail: subject.contactEmail,
      };
      return applicableFields(context)
        .filter(
          (field) =>
            field.tier === "required" &&
            !field.missingRule &&
            !field.answered(context),
        )
        .map((field) => ({
          field: field.id,
          message: field.missingMessage ?? `Answer "${field.label}".`,
          ...(field.guide ? { guide: field.guide } : {}),
        }));
    },
  },
  {
    id: "TEXT-LENGTH",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "Text over its length limit",
    runsIn: everywhere,
    check: (subject) =>
      eachText(subject, (text, field) => {
        const limit = subject.context.config.text_limits[field.limit];
        return text.trim().length > limit
          ? `${field.label} is ${text.trim().length.toLocaleString("en")} characters; the limit is ${limit.toLocaleString("en")}.`
          : null;
      }),
  },
  {
    id: "TEXT-CONTROL",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "Text with control characters",
    runsIn: everywhere,
    check: (subject) =>
      eachText(subject, (text, field) =>
        controlCharacters.test(text) ||
        (!field.multiline && lineBreaks.test(text))
          ? `${field.label} contains ${field.multiline ? "hidden control characters" : "a line break or hidden control characters"}. Retype it as plain text.`
          : null,
      ),
  },
  {
    id: "TEXT-CONTACT",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "An email, phone number or web address in public text",
    guide: { page: "privacy" },
    runsIn: everywhere,
    check: (subject) =>
      eachText(subject, (text, field) =>
        field.public && containsContactDetails(text)
          ? `${field.label} will be public and seems to contain an email address, phone number or web address. Remove anything private.`
          : null,
      ),
  },
  {
    id: "TEXT-ADDRESS",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "A street address in the place name",
    guide: { page: "data-guide", anchor: "location" },
    runsIn: everywhere,
    check: ({ answers }) =>
      answers.location?.place_name &&
      looksLikeStreetAddress(answers.location.place_name)
        ? [
            {
              field: "location.place_name",
              message:
                "The place name looks like a street address. It will be public, so use a nearby town or area instead.",
            },
          ]
        : [],
  },
  {
    id: "DATE-INVALID",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "An impossible calendar date",
    runsIn: everywhere,
    check: ({ answers }) =>
      dateFields.flatMap(({ field, label, read }) => {
        const value = read(answers);
        return value && !isCalendarDate(value)
          ? [{ field, message: `${label} ${value} is not a real date.` }]
          : [];
      }),
  },
  {
    id: "DATE-FUTURE",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "A date in the future",
    runsIn: everywhere,
    check: ({ answers, context }) =>
      dateFields.flatMap(({ field, label, read }) => {
        const value = read(answers);
        return value && isCalendarDate(value) && isAfter(value, context.today)
          ? [{ field, message: `${label} ${value} is in the future.` }]
          : [];
      }),
  },
  {
    id: "DATE-HISTORIC",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "A date before the earliest plausible year",
    runsIn: everywhere,
    check: ({ answers, context }) => {
      const earliest = context.config.dates.earliest_plausible_year;
      return dateFields.flatMap(({ field, label, read }) => {
        const value = read(answers);
        return value && Number(value.slice(0, 4)) < earliest
          ? [
              {
                field,
                message: `${label} ${value} is before ${earliest}. Is this a historical specimen?`,
              },
            ]
          : [];
      });
    },
  },
  {
    id: "LOC-COUNTRY",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "An unknown country code",
    runsIn: everywhere,
    check: ({ answers }) => {
      const country = answers.location?.country;
      return country &&
        country.trim() !== "" &&
        country !== "unknown" &&
        !isCountryCode(country)
        ? [
            {
              field: "location.country",
              message: "Choose the country from the list, or choose Unknown.",
            },
          ]
        : [];
    },
  },
  {
    id: "LOC-POINT",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "Coordinates outside the globe, or exactly 0, 0",
    guide: { page: "data-guide", anchor: "location" },
    runsIn: everywhere,
    check: ({ answers }) => {
      const point = answers.location?.point;
      if (!point) return [];
      const { latitude, longitude } = point;
      if (
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return [
          {
            field: "location.point",
            message:
              "Latitude must be between −90 and 90 and longitude between −180 and 180. Check whether they are swapped.",
          },
        ];
      }
      return latitude === 0 && longitude === 0
        ? [
            {
              field: "location.point",
              message:
                "The point is exactly 0, 0, which usually means no location was set. Place the pin again.",
            },
          ]
        : [];
    },
  },
  {
    id: "LOC-OUTSIDE",
    revision: 1,
    scope: "cross-field",
    severity: "warn",
    title: "The map point is outside the chosen country",
    guide: { page: "data-guide", anchor: "location" },
    runsIn: everywhere,
    check: ({ answers, context }) => {
      const { country, point } = answers.location ?? {};
      if (!point || !country || country === "unknown") return [];
      const border = context.borders?.[country];
      const { latitude, longitude } = point;
      if (
        !border ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180 ||
        (latitude === 0 && longitude === 0)
      ) {
        // No border to check against, or LOC-POINT already blocks.
        return [];
      }
      // The pin may be anywhere in its stated uncertainty, so a coarse
      // precision widens the buffer to its radius.
      const radiusKm =
        (pointPrecisionChoices.find(
          (choice) => choice.value === point.precision,
        )?.uncertaintyM ?? 0) / 1000;
      const bufferKm = Math.max(
        context.config.location.country_buffer_km,
        radiusKm,
      );
      if (isNearCountry(border, point, bufferKm)) return [];
      const name = countryName(country);
      const distance = distanceToCountryKm(border, point);
      // Distances are local-projection estimates: good to a few per cent up
      // to about 1,000 km, so farther ones are not given as a number.
      const away =
        distance >= 1000
          ? "far"
          : `about ${(distance < 100
              ? Math.round(distance / 5) * 5
              : Math.round(distance / 10) * 10
            ).toLocaleString("en")} km`;
      const candidates = suggestedCorrections(point).filter((candidate) =>
        isNearCountry(border, candidate.point, bufferKm),
      );
      // A reading that lands inside the country beats one beside it.
      const correction =
        candidates.find(
          (candidate) => distanceToCountryKm(border, candidate.point) === 0,
        ) ?? candidates[0];
      if (!correction) {
        return [
          {
            field: "location.point",
            message: `The pin is ${away} outside ${name}, the country chosen above. Check the pin and the country.`,
          },
        ];
      }
      const corrected = {
        latitude: roundCoordinate(correction.point.latitude),
        longitude: roundCoordinate(correction.point.longitude),
      };
      return [
        {
          field: "location.point",
          message: `The pin is ${away} outside ${name}, the country chosen above. ${correction.label} (${formatCoordinates(corrected)}) would put it in ${name}.`,
          fix: {
            field: "location.point",
            point: corrected,
            label: correction.label,
          },
        },
      ];
    },
  },
  {
    id: "OBS-DESCRIPTION",
    revision: 1,
    scope: "cross-field",
    severity: "block",
    title: 'Pathology or trauma "Yes" needs a description',
    guide: { page: "data-guide", anchor: "pathology-and-trauma" },
    runsIn: everywhere,
    check: ({ answers }) =>
      (["pathology", "trauma"] as const).flatMap((key) => {
        const observation = answers.biology?.[key];
        if (!observation) return [];
        const described = (observation.description ?? "").trim() !== "";
        if (observation.status === "yes" && !described) {
          return [
            {
              field: `biology.${key}.description`,
              message: `Describe the ${key} you saw.`,
            },
          ];
        }
        if (observation.status !== "yes" && described) {
          return [
            {
              field: `biology.${key}.description`,
              message: `A ${key} description needs the answer "Yes". Change the answer or remove the description.`,
            },
          ];
        }
        return [];
      }),
  },
  {
    id: "TEETH-COUNT",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "Missing teeth: a whole number, for mammals only",
    runsIn: everywhere,
    check: ({ answers, identification }) => {
      const count = answers.biology?.missing_teeth_count;
      if (count === undefined) return [];
      if (identification?.profile === "bird") {
        return [
          {
            field: "biology.missing_teeth_count",
            message: "Birds have no teeth. Remove the missing-teeth count.",
          },
        ];
      }
      return Number.isInteger(count) && count >= 0
        ? []
        : [
            {
              field: "biology.missing_teeth_count",
              message: "Missing teeth must be a whole number, 0 or more.",
            },
          ];
    },
  },
  {
    id: "PREP-CLEANED",
    revision: 1,
    scope: "cross-field",
    severity: "block",
    title: '"Already cleaned" with preparation details',
    guide: { page: "preparation-guide" },
    runsIn: everywhere,
    check: ({ answers }) => {
      const { already_cleaned: cleaned, ...details } =
        answers.preparation ?? {};
      return cleaned === true && Object.keys(details).length > 0
        ? [
            {
              field: "preparation",
              message:
                "The skull is marked as bought or received already cleaned, so remove the cleaning details, or untick that box.",
            },
          ]
        : [];
    },
  },
  {
    id: "PREP-METHODS",
    revision: 1,
    scope: "cross-field",
    severity: "block",
    title: "Contradictory cleaning methods",
    guide: { page: "preparation-guide" },
    runsIn: everywhere,
    check: ({ answers }) => {
      const preparation = answers.preparation ?? {};
      const findings: FindingDraft[] = [];
      for (const [methods, amount, label] of [
        [preparation.degreasing, preparation.degreasing_duration, "degreasing"],
        [preparation.whitening, preparation.whitening_duration, "whitening"],
      ] as const) {
        if (!methods) continue;
        if (methods.includes("none") && methods.length > 1) {
          findings.push({
            field: `preparation.${label}`,
            message: `"Not ${label === "degreasing" ? "degreased" : "whitened"}" cannot be combined with a ${label} method.`,
          });
        } else if (methods.includes("none") && amount) {
          findings.push({
            field: `preparation.${label}`,
            message: `A ${label} time was entered, but the skull was not ${label === "degreasing" ? "degreased" : "whitened"}.`,
          });
        }
      }
      if (
        preparation.hydrogen_peroxide_percent &&
        preparation.whitening &&
        !preparation.whitening.includes("hydrogen_peroxide")
      ) {
        findings.push({
          field: "preparation.hydrogen_peroxide_percent",
          message:
            "A hydrogen peroxide strength needs hydrogen peroxide as the whitening method.",
        });
      }
      return findings;
    },
  },
  {
    id: "PREP-AMOUNT",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "A preparation time or strength out of range",
    runsIn: everywhere,
    check: ({ answers, context }) =>
      amountFields.flatMap(([key, label]): FindingDraft[] => {
        const amount = answers.preparation?.[key];
        if (!amount) return [];
        const field = `preparation.${key}`;
        if (!(amount.value > 0)) {
          return [{ field, message: `${label} must be greater than zero.` }];
        }
        if (key === "hydrogen_peroxide_percent" && amount.value > 100) {
          return [{ field, message: `${label} cannot exceed 100%.` }];
        }
        return decimalPlaces(amount.value) >
          context.config.measurements.max_decimals
          ? [
              {
                field,
                message: `${label} can have at most ${context.config.measurements.max_decimals} decimals.`,
              },
            ]
          : [];
      }),
  },
  {
    id: "CREDIT-EMAIL",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "The public credit name looks like an email address",
    runsIn: everywhere,
    check: ({ answers }) =>
      answers.credit?.name && emailPattern.test(answers.credit.name)
        ? [
            {
              field: "credit.name",
              message:
                "Your credit name looks like an email address, and it will be public. Use a name or pseudonym instead.",
            },
          ]
        : [],
  },
  {
    id: "CREDIT-PHOTOGRAPHER",
    revision: 1,
    scope: "cross-field",
    severity: "block",
    title: "A named photographer must have agreed",
    guide: { page: "terms" },
    runsIn: everywhere,
    check: ({ answers }) => {
      const photographer = answers.credit?.photographer;
      if (!photographer) return [];
      if (photographer.name.trim() === "") {
        return [
          {
            field: "credit.photographer.name",
            message:
              "Enter the photographer's name, or remove the photographer.",
          },
        ];
      }
      return photographer.agreed
        ? []
        : [
            {
              field: "credit.photographer.agreed",
              message:
                "Confirm that the photographer agreed to these photos being used.",
            },
          ];
    },
  },
  {
    id: "CONTACT-EMAIL",
    revision: 2,
    scope: "field",
    severity: "block",
    title: "The email address is not valid",
    runsIn: ["browser", "server"],
    check: ({ mode, contactEmail }) =>
      mode === "hosted" &&
      contactEmail !== undefined &&
      contactEmail.trim() !== "" &&
      !isEmailAddress(normalizeEmail(contactEmail))
        ? [
            {
              field: "contact.email",
              message: "Enter a valid email address, such as name@example.com.",
            },
          ]
        : [],
  },
  {
    id: "TERMS-VERSION",
    revision: 1,
    scope: "submission",
    severity: "block",
    title: "The licence consent must name the terms version",
    guide: { page: "terms" },
    runsIn: ["server", "processing"],
    check: ({ answers, termsVersion }) =>
      answers.consents?.licence === true && !termsVersion
        ? [
            {
              field: "consents.licence",
              message:
                "The accepted contributor terms version is missing. Reload the form and accept the terms again.",
            },
          ]
        : [],
  },
];
