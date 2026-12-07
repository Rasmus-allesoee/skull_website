import type { CanonicalView } from "@/domain/content/types";
import { fieldRegistry } from "@/domain/submissions/fields";
import { generateSubmissionId } from "@/domain/submissions/ids";
import {
  acknowledgementSchema,
  submissionAnswersSchema,
} from "@/domain/submissions/schema";
import type {
  Acknowledgement,
  SubmissionAnswers,
} from "@/domain/submissions/schema";

/**
 * A submission draft in the browser (submission plan section 4.2,
 * principle 8): the answers, acknowledged warnings and form position, saved
 * locally after every change. Photo bytes live in IndexedDB under the
 * draft's ID; the draft keeps only what the form shows about them.
 */

export const draftVersion = 1;

/** Steps 1–7 ask questions; step 8 is Review. */
export const reviewStep = 8;
export type FormStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface DraftPhoto {
  /** The file name the person chose, for display only. */
  fileName: string;
  /** Pixel size of the original file, after rotation. */
  originalWidth: number;
  originalHeight: number;
  /** Capture date read from the photo, offered as "date photographed". */
  capturedOn: string | null;
}

export interface Draft {
  version: typeof draftVersion;
  /** The submission ID, which also names the draft. */
  id: string;
  createdAt: string;
  updatedAt: string;
  step: FormStep;
  answers: SubmissionAnswers;
  acknowledgements: Acknowledgement[];
  photos: Partial<Record<CanonicalView, DraftPhoto>>;
  /** Fields the person has left at least once; their findings are shown. */
  touched: string[];
  /** Set once the person has opened Review: every finding is shown. */
  reviewed: boolean;
  /** Hosted mode: a private note to the curator, sent with the submission. */
  curatorNote?: string;
  /** Hosted mode: set once the server stored the submission. */
  submitted?: { id: string; statusUrl: string; at: string };
  /**
   * Hosted mode: the curator asked for changes, and the draft is being
   * prepared as the next revision of a sent submission.
   */
  revising?: {
    id: string;
    statusToken: string;
    revision: number;
    message: string | null;
  };
}

export function newDraft(now: Date, id = generateSubmissionId()): Draft {
  const stamp = now.toISOString();
  return {
    version: draftVersion,
    id,
    createdAt: stamp,
    updatedAt: stamp,
    step: 1,
    answers: {},
    acknowledgements: [],
    photos: {},
    touched: [],
    reviewed: false,
  };
}

/** Reads a stored draft, or null when it is damaged or from another version. */
export function parseDraft(value: unknown): Draft | null {
  if (!value || typeof value !== "object") return null;
  const draft = value as Partial<Draft>;
  if (draft.version !== draftVersion || typeof draft.id !== "string") {
    return null;
  }
  const answers = submissionAnswersSchema.safeParse(draft.answers ?? {});
  const acknowledgements = acknowledgementSchema
    .array()
    .safeParse(draft.acknowledgements ?? []);
  if (!answers.success || !acknowledgements.success) return null;
  const step = Number(draft.step);
  return {
    version: draftVersion,
    id: draft.id,
    createdAt: String(draft.createdAt ?? ""),
    updatedAt: String(draft.updatedAt ?? ""),
    step: (step >= 1 && step <= reviewStep ? step : 1) as FormStep,
    answers: answers.data,
    acknowledgements: acknowledgements.data,
    photos:
      draft.photos && typeof draft.photos === "object" ? draft.photos : {},
    touched: Array.isArray(draft.touched)
      ? draft.touched.filter((entry) => typeof entry === "string")
      : [],
    reviewed: draft.reviewed === true,
    ...(typeof draft.curatorNote === "string"
      ? { curatorNote: draft.curatorNote }
      : {}),
    ...(draft.submitted &&
    typeof draft.submitted.id === "string" &&
    typeof draft.submitted.statusUrl === "string" &&
    typeof draft.submitted.at === "string"
      ? {
          submitted: {
            id: draft.submitted.id,
            statusUrl: draft.submitted.statusUrl,
            at: draft.submitted.at,
          },
        }
      : {}),
    ...(draft.revising &&
    typeof draft.revising.id === "string" &&
    typeof draft.revising.statusToken === "string" &&
    Number.isInteger(draft.revising.revision) &&
    (typeof draft.revising.message === "string" ||
      draft.revising.message === null)
      ? {
          revising: {
            id: draft.revising.id,
            statusToken: draft.revising.statusToken,
            revision: draft.revising.revision,
            message: draft.revising.message,
          },
        }
      : {}),
  };
}

type Section = keyof SubmissionAnswers;

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value as object).every(isEmpty));

/**
 * Values kept exactly as they are: a name-service match (whose `null`
 * fields are part of the record), the photo descriptions the analysis
 * produced, and a named photographer, whose empty name rule
 * CREDIT-PHOTOGRAPHER explains instead of a half-object being left behind.
 */
const keptWhole = ["identification.taxon", "photos", "credit.photographer"];

/**
 * Removes empty answers, so an untouched or cleared question stays "not
 * recorded" (plan section 4.2, principle 3) instead of becoming an empty
 * string or an empty object.
 */
export function pruneAnswers(answers: SubmissionAnswers): SubmissionAnswers {
  const prune = (value: unknown, path: string): unknown => {
    if (Array.isArray(value)) return value;
    if (keptWhole.some((kept) => path === kept)) return value;
    if (value && typeof value === "object") {
      const entries = Object.entries(value)
        .map(
          ([key, entry]) =>
            [key, prune(entry, path ? `${path}.${key}` : key)] as const,
        )
        .filter(([, entry]) => !isEmpty(entry));
      return Object.fromEntries(entries);
    }
    return value;
  };
  return prune(answers, "") as SubmissionAnswers;
}

/** Sets one answer in a section; `undefined` clears it. */
export function setAnswer<S extends Section>(
  answers: SubmissionAnswers,
  section: S,
  key: keyof NonNullable<SubmissionAnswers[S]>,
  value: unknown,
): SubmissionAnswers {
  const current = { ...(answers[section] ?? {}) } as Record<string, unknown>;
  if (value === undefined) delete current[key as string];
  else current[key as string] = value;
  return pruneAnswers({ ...answers, [section]: current });
}

/** Replaces a whole section; an empty section is removed. */
export function setSection<S extends Section>(
  answers: SubmissionAnswers,
  section: S,
  value: SubmissionAnswers[S] | undefined,
): SubmissionAnswers {
  const next = { ...answers };
  if (value === undefined) delete next[section];
  else next[section] = value;
  return pruneAnswers(next);
}

/**
 * "Start the next specimen from this one" (plan section 4.2, principle 8):
 * a new draft with the same animal, place, date, preparation and credit.
 * Photos, measurements, biology and consents are specific to one specimen
 * and start empty, so nothing is attested twice by accident.
 */
export function nextDraftFrom(previous: Draft, now: Date, id?: string): Draft {
  const draft = newDraft(now, id);
  const { identification, location, preparation, credit } = previous.answers;
  draft.answers = pruneAnswers({
    ...(identification ? { identification } : {}),
    ...(location ? { location } : {}),
    ...(preparation ? { preparation } : {}),
    ...(credit
      ? {
          credit: {
            ...(credit.name ? { name: credit.name } : {}),
            ...(credit.photographer
              ? { photographer: credit.photographer }
              : {}),
            ...(credit.photographed_on
              ? { photographed_on: credit.photographed_on }
              : {}),
          },
        }
      : {}),
  });
  draft.touched = previous.touched.filter((field) =>
    /^(identification|location|preparation|credit)\./.test(field),
  );
  return draft;
}

/** The step a finding or field belongs to, for links from Review. */
export function stepForField(field: string | undefined): FormStep {
  if (!field) return reviewStep;
  const match = [...fieldRegistry]
    .sort((left, right) => right.id.length - left.id.length)
    .find((entry) => field === entry.id || field.startsWith(`${entry.id}.`));
  if (match) return match.step as FormStep;
  const section = field.split(".")[0];
  const bySection: Record<string, FormStep> = {
    identification: 1,
    photos: 2,
    measurements: 3,
    biology: 4,
    location: 5,
    preparation: 6,
    credit: 7,
    consents: 7,
    contact: 7,
  };
  return bySection[section ?? ""] ?? reviewStep;
}

/** A DOM ID for a field path, used by inline findings and the error summary. */
export function fieldDomId(field: string): string {
  return `field-${field.replace(/[^A-Za-z0-9_-]+/g, "-")}`;
}
