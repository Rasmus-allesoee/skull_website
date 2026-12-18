"use client";

import { createContext, useContext } from "react";

import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";
import type { CanonicalView } from "@/domain/content/types";
import { methodologyHref } from "@/domain/methodology/links";
import type { RulesConfig } from "@/domain/submissions/config";
import type { GuideLink } from "@/domain/submissions/fields";
import type {
  PickerTaxon,
  ResolvedIdentification,
  SubmissionProfile,
} from "@/domain/submissions/identification";
import type { Evaluation } from "@/domain/submissions/rules/registry";
import type { Finding } from "@/domain/submissions/rules/types";
import type {
  SubmissionAnswers,
  SubmissionMode,
} from "@/domain/submissions/schema";

import type { Draft, FormStep } from "./draft";
import type {
  IntakeAvailability,
  SendProgress,
  SentSubmission,
  VerifiedEmail,
} from "./hostedIntake";

export type { PickerTaxon } from "@/domain/submissions/identification";

export type PhotoSlotState =
  | { status: "empty" }
  | { status: "working"; fileName: string }
  | {
      status: "ready";
      previewUrl: string | null;
      /** The checker's cut-out preview, for a photo with a background. */
      cutoutPreviewUrl: string | null;
      /** Why the photo could not be checked for its background here. */
      checkerProblem: string | null;
    }
  | { status: "missing" }
  | { status: "refused"; fileName: string; message: string };

export interface SubmissionFormApi {
  draft: Draft;
  correctionBase?:
    import("@/domain/submissions/corrections").CorrectionBase | undefined;
  mode: SubmissionMode;
  config: RulesConfig;
  pickerTaxa: readonly PickerTaxon[];
  evaluation: Evaluation;
  identification: ResolvedIdentification | null;
  profile: SubmissionProfile | null;
  today: string;
  updateAnswers: (
    change: (answers: SubmissionAnswers) => SubmissionAnswers,
  ) => void;
  /** Marks a field as visited, so its findings show. */
  touch: (field: string) => void;
  /** Findings for a field and its sub-fields that the person should see now. */
  findingsFor: (field: string) => Finding[];
  setAcknowledged: (
    finding: Finding,
    acknowledged: boolean,
    note?: string,
  ) => void;
  isAcknowledged: (finding: Finding) => boolean;
  acknowledgementNote: (finding: Finding) => string;
  goTo: (step: FormStep, field?: string) => void;
  photoSlots: Record<CanonicalView, PhotoSlotState>;
  addPhoto: (view: CanonicalView, file: File) => void;
  removePhoto: (view: CanonicalView) => void;
  /** Hosted intake's settings, once known; null in package mode. */
  intake: IntakeAvailability | null;
  /** The address this browser verified with a code (Q7). */
  verifiedEmail: VerifiedEmail | null;
  setCuratorNote: (note: string | undefined) => void;
  /** Sends the draft (hosted mode) and records it as sent. */
  send: (
    turnstile: string,
    onProgress: (progress: SendProgress) => void,
  ) => Promise<SentSubmission>;
}

export const SubmissionFormContext = createContext<SubmissionFormApi | null>(
  null,
);

export function useSubmissionForm(): SubmissionFormApi {
  const api = useContext(SubmissionFormContext);
  if (!api) throw new Error("useSubmissionForm needs a SubmissionForm");
  return api;
}

export function guideHref(
  guide: GuideLink | undefined,
  profile: SubmissionProfile | null,
): string | null {
  if (!guide) return null;
  switch (guide.page) {
    case "methodology": {
      const key = guide.anchor
        ? measurementFields[guide.anchor as MeasurementField]
        : undefined;
      return methodologyHref(key ?? null, profile);
    }
    case "preparation-guide":
      return "/guides/skull-preparation";
    case "privacy":
      return "/privacy";
    case "terms":
    case "data-guide":
    case "photo-guide":
      return (
        "/contribute/" + guide.page + (guide.anchor ? "#" + guide.anchor : "")
      );
  }
}
