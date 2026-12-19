import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";
import type { Finding } from "@/domain/submissions/rules/types";
import type {
  Acknowledgement,
  SubmissionAnswers,
  SubmissionPayload,
} from "@/domain/submissions/schema";

import { getPhoto } from "./draftStore";

/**
 * The form's side of hosted intake (submission plan section 3.2): asking
 * whether intake is open, the email code, and sending a submission with its
 * photos. The server repeats every check; nothing here is trusted.
 */

export {
  fetchIntakeAvailability,
  type IntakeAvailability,
} from "./availability";

export class IntakeRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly findings: Pick<Finding, "rule" | "field" | "message">[] = [],
    readonly views: CanonicalView[] = [],
  ) {
    super(message);
    this.name = "IntakeRequestError";
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/submissions/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    throw new IntakeRequestError(
      "No connection. Your draft is safe in this browser; try again when you are online.",
      0,
      "offline",
    );
  }
  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok) {
    throw new IntakeRequestError(
      typeof data.message === "string"
        ? data.message
        : "Something went wrong. Please try again later.",
      response.status,
      typeof data.error === "string" ? data.error : "unavailable",
      Array.isArray(data.findings)
        ? (data.findings as IntakeRequestError["findings"])
        : [],
      Array.isArray(data.views) ? (data.views as CanonicalView[]) : [],
    );
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// The verified address, remembered for every draft in this browser (Q7).

export interface VerifiedEmail {
  email: string;
  token: string;
  expiresAt: string;
}

const verifiedKey = "skull-collection:verified-email:v1";
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedValue: VerifiedEmail | null = null;

export function readVerifiedEmail(now = Date.now()): VerifiedEmail | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(verifiedKey);
  } catch {
    return null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValue = null;
    try {
      const value = raw ? (JSON.parse(raw) as VerifiedEmail) : null;
      if (
        value &&
        typeof value.email === "string" &&
        typeof value.token === "string" &&
        typeof value.expiresAt === "string"
      ) {
        cachedValue = value;
      }
    } catch {
      cachedValue = null;
    }
  }
  return cachedValue && Date.parse(cachedValue.expiresAt) > now
    ? cachedValue
    : null;
}

export function subscribeVerifiedEmail(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === verifiedKey) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeVerifiedEmail(value: VerifiedEmail | null) {
  try {
    if (value) window.localStorage.setItem(verifiedKey, JSON.stringify(value));
    else window.localStorage.removeItem(verifiedKey);
  } catch {
    // Private browsing may refuse storage; the address then lasts this visit.
  }
  for (const listener of listeners) listener();
}

export const forgetVerifiedEmail = () => writeVerifiedEmail(null);

export async function requestEmailCode(email: string, turnstile: string) {
  return post<{ challenge: string; expires_at: string; code?: string }>(
    "code",
    { email, turnstile },
  );
}

export async function confirmEmailCode(challenge: string, code: string) {
  const result = await post<{
    email: string;
    email_token: string;
    expires_at: string;
  }>("verify", { challenge, code });
  writeVerifiedEmail({
    email: result.email,
    token: result.email_token,
    expiresAt: result.expires_at,
  });
  return result.email;
}

// ---------------------------------------------------------------------------
// Sending a submission.

export interface SendProgress {
  stage: "checking" | "uploading" | "finishing";
  /** Uploaded bytes and total, while uploading. */
  loaded: number;
  total: number;
}

export interface SentSubmission {
  submissionId: string;
  statusUrl: string;
}

interface Started {
  submission_id: string;
  payload: SubmissionPayload;
  upload_token: string;
  uploads: {
    view: CanonicalView;
    pathname: string;
    media_type: string;
    bytes: number;
  }[];
  upload_via: "blob" | "local";
}

async function uploadPhoto(
  started: Started,
  upload: Started["uploads"][number],
  bytes: Uint8Array,
  onProgress: (loaded: number) => void,
) {
  const body = new Blob([bytes as Uint8Array<ArrayBuffer>], {
    type: upload.media_type,
  });
  if (started.upload_via === "blob") {
    const { uploadPresigned } = await import("@vercel/blob/client");
    await uploadPresigned(upload.pathname, body, {
      access: "private",
      handleUploadUrl: "/api/submissions/upload",
      clientPayload: started.upload_token,
      contentType: upload.media_type,
      onUploadProgress: ({ loaded }) => onProgress(loaded),
    });
  } else {
    const response = await fetch(
      `/api/submissions/upload-local?pathname=${encodeURIComponent(upload.pathname)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": upload.media_type,
          "X-Upload-Token": started.upload_token,
        },
        body,
      },
    );
    if (!response.ok) throw new Error(`Upload failed (${response.status})`);
  }
  onProgress(bytes.length);
}

/**
 * Sends a draft: the server checks it and allocates the ID, the photos go
 * straight to the private store, and finishing stores the submission. A
 * photo that did not arrive is sent once more before giving up.
 */
export async function sendSubmission(input: {
  draftId: string;
  answers: SubmissionAnswers;
  acknowledgements: Acknowledgement[];
  termsVersion: string;
  curatorNote: string | undefined;
  emailToken: string;
  turnstile: string;
  /** The status token of the submission this draft revises. */
  reviseToken?: string | undefined;
  onProgress: (progress: SendProgress) => void;
}): Promise<SentSubmission> {
  input.onProgress({ stage: "checking", loaded: 0, total: 0 });
  const started = await post<Started>("start", {
    email_token: input.emailToken,
    turnstile: input.turnstile,
    ...(input.reviseToken ? { revise_token: input.reviseToken } : {}),
    submission: {
      answers: input.answers,
      acknowledgements: input.acknowledgements,
      terms_version: input.termsVersion,
      ...(input.curatorNote?.trim()
        ? { curator_note: input.curatorNote.trim() }
        : {}),
    },
  });

  const photos = new Map<CanonicalView, Uint8Array>();
  for (const view of canonicalViews) {
    if (!started.uploads.some((upload) => upload.view === view)) continue;
    const stored = await getPhoto(input.draftId, view);
    if (!stored) {
      throw new IntakeRequestError(
        "A photo is no longer stored in this browser. Add it again, then send.",
        0,
        "photo-missing",
      );
    }
    photos.set(view, stored.bytes);
  }
  const total = started.uploads.reduce((sum, upload) => sum + upload.bytes, 0);
  const loaded = new Map<CanonicalView, number>();
  const report = () =>
    input.onProgress({
      stage: "uploading",
      loaded: [...loaded.values()].reduce((sum, value) => sum + value, 0),
      total,
    });
  const send = async (views: CanonicalView[]) => {
    for (const view of views) {
      const upload = started.uploads.find((entry) => entry.view === view)!;
      await uploadPhoto(started, upload, photos.get(view)!, (bytes) => {
        loaded.set(view, Math.min(bytes, upload.bytes));
        report();
      });
    }
  };
  report();
  try {
    await send(started.uploads.map((upload) => upload.view));
  } catch {
    // One retry for the whole set below covers a dropped connection.
  }

  input.onProgress({ stage: "finishing", loaded: total, total });
  const finish = async () => {
    const receipt = await post<{ submission_id: string; status_url: string }>(
      "finish",
      {
        upload_token: started.upload_token,
        payload: started.payload,
      },
    );
    if (receipt.submission_id !== started.submission_id || !receipt.status_url)
      throw new IntakeRequestError(
        "The receipt was incomplete. Check your email before sending again.",
        502,
        "unavailable",
      );
    return receipt;
  };
  let finished;
  try {
    finished = await finish();
  } catch (error) {
    if (!(error instanceof IntakeRequestError)) throw error;
    if (error.views.length) {
      await send(error.views);
      input.onProgress({ stage: "finishing", loaded: total, total });
    } else if (error.status !== 0 && error.status < 500) {
      throw error;
    }
    // A lost response can follow a successful write. Reuse this upload token
    // so the server returns the original receipt without allocating another ID.
    finished = await finish();
  }
  return {
    submissionId: finished.submission_id,
    statusUrl: finished.status_url,
  };
}

// ---------------------------------------------------------------------------
// After sending: the status link's actions.

export interface SubmissionStatusView {
  submission_id: string;
  state: string;
  label: string;
  revision: number;
  message: string | null;
  published_url: string | null;
  updated_at: string;
  can_withdraw: boolean;
  can_revise: boolean;
}

export function readSubmissionStatus(statusToken: string) {
  return post<SubmissionStatusView>("status", { status_token: statusToken });
}

export function withdrawSubmission(statusToken: string) {
  return post<SubmissionStatusView>("withdraw", { status_token: statusToken });
}

export interface RevisionToLoad {
  submission_id: string;
  revision: number;
  message: string | null;
  answers: SubmissionAnswers;
  acknowledgements: Acknowledgement[];
  curator_note: string | null;
}

/** The answers of a submission the curator asked to change. */
export function loadRevision(statusToken: string) {
  return post<RevisionToLoad>("revision", { status_token: statusToken });
}
