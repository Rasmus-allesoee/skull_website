/**
 * The submission state machine (submission plan section 8.1). Route handlers
 * and workflows change a submission's state only through {@link transition};
 * a disallowed transition throws instead of overwriting the state.
 *
 * ```text
 * received ──(email confirmed)──► processing ──► in_review ──► approved ──► ingesting ──► published
 *   └─► expired                     │  ▲             │   ▲                    │
 *                                   │  └─ revised ◄──┤   └ changes_requested  └─► failed (retry)
 *                                   └─► failed (retry) ├─► rejected
 *                                                      └─► withdrawn (any time before published)
 * ```
 *
 * `draft` lives only in the browser and never reaches this module.
 */

export const submissionStates = [
  "received",
  "processing",
  "in_review",
  "changes_requested",
  "approved",
  "ingesting",
  "published",
  "rejected",
  "withdrawn",
  "expired",
  "failed",
] as const;
export type SubmissionState = (typeof submissionStates)[number];

export const terminalStates: readonly SubmissionState[] = [
  "published",
  "rejected",
  "withdrawn",
  "expired",
];

export type SubmissionEvent =
  | { type: "confirm_email" }
  | { type: "expire" }
  | { type: "processing_succeeded" }
  | { type: "fail"; reason: string }
  | { type: "retry" }
  | { type: "approve" }
  | { type: "request_changes"; message: string }
  | { type: "revise" }
  | { type: "reject"; reason: string }
  | { type: "withdraw" }
  | { type: "start_ingest" }
  | { type: "publish"; url: string };

export type SubmissionEventType = SubmissionEvent["type"];

export interface SubmissionStatus {
  submissionId: string;
  state: SubmissionState;
  revision: number;
  /** The state a failure happened in, so `retry` returns there. */
  failedFrom: "processing" | "ingesting" | null;
  /** Message relayed to the contributor: changes requested, or the reason for rejection. */
  message: string | null;
  publishedUrl: string | null;
  updatedAt: string;
  history: {
    event: SubmissionEventType;
    from: SubmissionState;
    to: SubmissionState;
    at: string;
  }[];
}

export class TransitionError extends Error {
  constructor(
    readonly from: SubmissionState,
    readonly event: SubmissionEventType,
  ) {
    super(`A submission in state "${from}" cannot take event "${event}"`);
    this.name = "TransitionError";
  }
}

const beforePublication = (state: SubmissionState) =>
  !terminalStates.includes(state);

/** The target state of an event, or null when the event is not allowed. */
function target(
  status: SubmissionStatus,
  event: SubmissionEvent,
): SubmissionState | null {
  const { state } = status;
  switch (event.type) {
    case "confirm_email":
      return state === "received" ? "processing" : null;
    case "expire":
      return state === "received" ? "expired" : null;
    case "processing_succeeded":
      return state === "processing" ? "in_review" : null;
    case "fail":
      return state === "processing" || state === "ingesting" ? "failed" : null;
    case "retry":
      return state === "failed" ? status.failedFrom : null;
    case "approve":
      return state === "in_review" ? "approved" : null;
    case "request_changes":
      return state === "in_review" ? "changes_requested" : null;
    case "revise":
      return state === "changes_requested" ? "processing" : null;
    case "reject":
      return state === "in_review" ? "rejected" : null;
    case "withdraw":
      return beforePublication(state) ? "withdrawn" : null;
    case "start_ingest":
      return state === "approved" ? "ingesting" : null;
    case "publish":
      return state === "ingesting" ? "published" : null;
  }
}

export function receivedStatus(
  submissionId: string,
  at: string,
): SubmissionStatus {
  return {
    submissionId,
    state: "received",
    revision: 1,
    failedFrom: null,
    message: null,
    publishedUrl: null,
    updatedAt: at,
    history: [],
  };
}

/**
 * Applies an event. Repeating the event that produced the current state is a
 * no-op (`changed: false`), so a retried request or workflow is safe.
 */
export function transition(
  status: SubmissionStatus,
  event: SubmissionEvent,
  at: string,
): { status: SubmissionStatus; changed: boolean } {
  const last = status.history.at(-1);
  if (last && last.event === event.type && last.to === status.state) {
    return { status, changed: false };
  }
  const to = target(status, event);
  if (to === null) throw new TransitionError(status.state, event.type);

  const next: SubmissionStatus = {
    ...status,
    state: to,
    updatedAt: at,
    history: [
      ...status.history,
      { event: event.type, from: status.state, to, at },
    ],
  };
  if (event.type === "fail") {
    next.failedFrom = status.state as "processing" | "ingesting";
  } else if (event.type === "retry") {
    next.failedFrom = null;
  }
  if (event.type === "request_changes") next.message = event.message;
  if (event.type === "reject") next.message = event.reason;
  if (event.type === "revise") {
    next.revision = status.revision + 1;
    next.message = null;
  }
  if (event.type === "publish") next.publishedUrl = event.url;
  return { status: next, changed: true };
}

/** The contributor-facing status label (plan sections 4.7 and 8.3). */
export function publicStatusLabel(status: SubmissionStatus): string {
  switch (status.state) {
    case "received":
      return "Received";
    case "processing":
      return "Checking";
    case "in_review":
      return "In review";
    case "changes_requested":
      return "Changes requested";
    case "approved":
    case "ingesting":
      return "Approved — publishing";
    case "published":
      return "Published";
    case "rejected":
      return "Not accepted";
    case "withdrawn":
      return "Withdrawn";
    case "expired":
      return "Expired";
    case "failed":
      // An ingest failure never shows as a failure to the contributor.
      return status.failedFrom === "ingesting"
        ? "Approved — publishing"
        : "Checking — delayed";
  }
}
