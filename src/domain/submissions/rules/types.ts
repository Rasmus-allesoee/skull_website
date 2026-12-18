import type { CountryBorders } from "../borders";
import type { RulesConfig } from "../config";
import type { GuideLink } from "../fields";
import type {
  CollectionTaxon,
  ResolvedIdentification,
} from "../identification";
import type { ReferenceRanges } from "../plausibility";
import type { PhotoFingerprint } from "../photo-fingerprint";
import type { SubmissionAnswers, SubmissionMode } from "../schema";

/**
 * `block`: Submit stays locked. `warn`: the person must acknowledge it and it
 * travels to review. `tip`: information only (plan section 5.1).
 */
export type Severity = "block" | "warn" | "tip";
export type RuleScope = "field" | "cross-field" | "photo" | "submission";

/**
 * A one-click fix the form can offer: a measurement value (converting
 * centimetres), or a corrected map point (swapped coordinates).
 */
export type FindingFix =
  | { field: string; value: number; label: string }
  | {
      field: "location.point";
      point: { latitude: number; longitude: number };
      label: string;
    };

export interface Finding {
  rule: string;
  severity: Severity;
  /** Dotted payload path the finding belongs to; absent for the whole submission. */
  field?: string;
  message: string;
  guide?: GuideLink;
  fix?: FindingFix;
}

export type FindingDraft = Omit<Finding, "rule" | "severity" | "guide"> & {
  guide?: GuideLink;
};

/** A published collection photograph's fingerprint (IMG-DUP-PUBLISHED). */
export interface PublishedPhotoFingerprint extends PhotoFingerprint {
  specimen_id: string;
  view: string;
}

export interface PublishedPhotoFingerprints {
  schema_version: 1;
  grid_size: number;
  photos: PublishedPhotoFingerprint[];
}

/** What a submission is checked against. */
export interface RuleContext {
  correctionBases?:
    | Readonly<Record<string, import("../corrections").CorrectionBase>>
    | undefined;
  config: RulesConfig;
  /** ISO date used for "in the future" checks. */
  today: string;
  taxa: readonly CollectionTaxon[];
  ranges?: ReferenceRanges | undefined;
  publishedPhotos?: PublishedPhotoFingerprints | undefined;
  /**
   * Country borders by ISO code (LOC-OUTSIDE). Ingest passes all of them;
   * the form passes the chosen country's once it has loaded. A country
   * without a border is not checked.
   */
  borders?: CountryBorders | undefined;
}

export interface RuleInput {
  answers: SubmissionAnswers;
  mode: SubmissionMode;
  termsVersion?: string | undefined;
  contactEmail?: string | undefined;
  contactNote?: string | undefined;
}

/** Input plus values derived once per evaluation. */
export interface RuleSubject extends RuleInput {
  context: RuleContext;
  identification: ResolvedIdentification | null;
}

export interface RuleDefinition {
  /** Stable ID, such as `MEAS-UNIT`; never reused for a different check. */
  id: string;
  /** Bump when the check's logic changes, so the ruleset identifier changes. */
  revision: number;
  scope: RuleScope;
  severity: Severity;
  /** One line for the review report and documentation. */
  title: string;
  guide?: GuideLink;
  /** Which runner can compute it; processing-only rules need server data. */
  runsIn: readonly ("browser" | "server" | "processing")[];
  check: (subject: RuleSubject) => FindingDraft[];
}
