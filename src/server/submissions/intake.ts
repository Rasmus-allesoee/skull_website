import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";
import { generateSubmissionId } from "@/domain/submissions/ids";
import { sha256Hex } from "@/domain/submissions/package";
import {
  evaluateSubmission,
  findingKey,
  rulesetIdentifier,
} from "@/domain/submissions/rules/registry";
import type { Finding, RuleContext } from "@/domain/submissions/rules/types";
import {
  acknowledgementSchema,
  contributorTermsVersion,
  submissionAnswersSchema,
  submissionPayloadSchema,
  submissionSchemaVersion,
} from "@/domain/submissions/schema";
import type { SubmissionPayload } from "@/domain/submissions/schema";
import {
  publicStatusLabel,
  receivedStatus,
  submissionStates,
  transition,
  TransitionError,
} from "@/domain/submissions/state";
import type {
  SubmissionEvent,
  SubmissionStatus,
} from "@/domain/submissions/state";
import {
  constantTimeEqual,
  emailCode,
  encodeBase64Url,
  isEmailAddress,
  normalizeEmail,
  signToken,
  verifyToken,
} from "@/domain/submissions/tokens";
import type { TokenClaimsFor, TokenKey } from "@/domain/submissions/tokens";
import { z } from "zod";

import { allowCode, allowGuess, reserveSubmission } from "./limits";
import { mayContribute } from "./environment";
import type { IntakeEnvironment } from "./environment";
import type { Dispatcher } from "./github";
import { codeMail, curatorNoteMail, receivedMail, revisedMail } from "./mail";
import type { Mailer } from "./mail";
import type { IntakeStore } from "./store";
import type { TurnstileVerifier } from "./turnstile";

/**
 * Hosted intake (plan sections 3.2, 4.3, 4.7 and 10.1), independent of the
 * web framework: route handlers parse requests, call these functions and
 * turn the outcome into a response. Every dependency is passed in, so tests
 * run the whole flow against fakes.
 *
 * 1. `requestCode`: Turnstile, then a six-digit code by email (shown on the
 *    page outside production).
 * 2. `verifyCode`: the code, for a signed verified-email token that the
 *    browser keeps (Q7).
 * 3. `startSubmission`: Turnstile, the verified email and the answers. The
 *    server allocates the ID, re-checks everything with the shared rules and
 *    returns the payload to finish with and an upload token.
 * 4. The browser uploads each photo straight to the store.
 * 5. `finishSubmission`: the same payload; the uploads are verified, the
 *    payload and status are stored, a receipt is emailed and processing is
 *    dispatched.
 * 6. `readStatus`: the status link.
 *
 * With the status link a contributor can also withdraw (`withdrawSubmission`)
 * or, after the curator asks for changes, load the submission back into the
 * form (`loadRevision`) and send it again as the next revision through the
 * same start and finish steps.
 */

export interface IntakeDependencies {
  environment: IntakeEnvironment;
  store: IntakeStore;
  keys: () => Promise<TokenKey[]>;
  turnstile: TurnstileVerifier;
  mailer: Mailer | null;
  dispatcher: Dispatcher | null;
  ruleContext: (today: string, country?: string) => RuleContext;
  /** The latest calendar date anywhere, for "in the future" checks. */
  today: (now: Date) => string;
  now: () => Date;
  newSubmissionId?: () => string;
  log?: (message: string, error?: unknown) => void;
}

export type IntakeError =
  | "limited"
  | "closed"
  | "not-allowed"
  | "bot-check"
  | "invalid"
  | "expired"
  | "wrong-code"
  | "verify-email"
  | "blocked"
  | "changed"
  | "upload-missing"
  | "not-found"
  | "too-late"
  | "unavailable";

export type Outcome<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      status: number;
      error: IntakeError;
      message: string;
      findings?: Pick<Finding, "rule" | "field" | "message" | "severity">[];
      views?: CanonicalView[];
    };

const fail = (
  status: number,
  error: IntakeError,
  message: string,
  extra: Partial<Extract<Outcome<never>, { ok: false }>> = {},
): Extract<Outcome<never>, { ok: false }> => ({
  ok: false,
  status,
  error,
  message,
  ...extra,
});

export const codeMinutes = 10;
const verifiedEmailDays = 180;
const uploadHours = 2;
const statusYears = 2;
/** Per photo; the form normalizes photos to a few megabytes (plan section 17). */
export const maximumPhotoBytes = 30 * 1024 * 1024;

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

const closed = () =>
  fail(
    503,
    "closed",
    "Online submissions are paused. Your draft stays in this browser; please try again later.",
  );

async function currentKey(deps: IntakeDependencies) {
  const keys = await deps.keys();
  return { keys, signing: keys[0]! };
}

/** Where the capacity workflow's circuit breaker records a pause. */
export const pausePath = "control/intake.json";
const pauseCache = new WeakMap<IntakeStore, { at: number; paused: boolean }>();

/**
 * Whether the circuit breaker has paused intake (plan section 9.2). Read at
 * most once a minute per instance, so the check costs almost nothing.
 */
export async function intakePaused(deps: IntakeDependencies) {
  const now = deps.now().getTime();
  const cached = pauseCache.get(deps.store);
  if (cached && now - cached.at < 60_000) return cached.paused;
  let paused = false;
  try {
    const value = (await deps.store.readJson(pausePath)) as {
      paused?: unknown;
    } | null;
    paused = value !== null && value.paused !== false;
  } catch (error) {
    paused = true;
    deps.log?.("Reading the intake pause failed", error);
  }
  pauseCache.set(deps.store, { at: now, paused });
  return paused;
}

/** The access that applies now: the configured one, unless paused. */
async function currentAccess(deps: IntakeDependencies) {
  return deps.environment.access !== "closed" && (await intakePaused(deps))
    ? "closed"
    : deps.environment.access;
}

export async function availability(deps: IntakeDependencies) {
  return {
    access: await currentAccess(deps),
    turnstile_site_key: deps.environment.turnstile.siteKey,
    /** Without a mailbox (outside production) the code is shown on the page. */
    code_on_page: deps.mailer === null,
  };
}

export async function requestCode(
  deps: IntakeDependencies,
  input: { email: unknown; turnstile: unknown; remoteIp?: string | undefined },
): Promise<Outcome<{ challenge: string; expires_at: string; code?: string }>> {
  if ((await currentAccess(deps)) === "closed") return closed();
  if (typeof input.email !== "string" || typeof input.turnstile !== "string") {
    return fail(400, "invalid", "Give an email address.");
  }
  const email = normalizeEmail(input.email);
  if (!isEmailAddress(email)) {
    return fail(400, "invalid", "That does not look like an email address.");
  }
  if (!mayContribute(deps.environment, email)) {
    return fail(
      403,
      "not-allowed",
      "Online submissions are open only to the curator for now. You can still save a package file and send it by email.",
    );
  }
  if (
    !(await deps.turnstile.verify({
      token: input.turnstile,
      action: "send-code",
      remoteIp: input.remoteIp,
    }))
  ) {
    return fail(403, "bot-check", "The bot check failed. Please try again.");
  }

  const { signing } = await currentKey(deps);
  const now = deps.now();
  if (!(await allowCode(deps.store, signing, email, now)))
    return fail(
      429,
      "limited",
      "You can request three codes per hour. Try again later.",
    );
  const nonce = encodeBase64Url(crypto.getRandomValues(new Uint8Array(18)));
  const code = await emailCode(signing, email, nonce);
  const expires = new Date(now.getTime() + codeMinutes * 60_000);
  const challenge = await signToken(
    { purpose: "email-code", email, nonce, exp: seconds(expires) },
    signing,
  );
  if (deps.mailer) {
    try {
      await deps.mailer.send(codeMail(email, code, codeMinutes));
    } catch (error) {
      deps.log?.("Sending a code failed", error);
      return fail(
        503,
        "unavailable",
        "The code could not be sent just now. Please try again in a few minutes.",
      );
    }
  } else if (deps.environment.stage === "production") {
    return closed();
  }
  return {
    ok: true,
    value: {
      challenge,
      expires_at: expires.toISOString(),
      ...(deps.mailer ? {} : { code }),
    },
  };
}

export async function verifyCode(
  deps: IntakeDependencies,
  input: { challenge: unknown; code: unknown },
): Promise<
  Outcome<{ email: string; email_token: string; expires_at: string }>
> {
  if (typeof input.challenge !== "string" || typeof input.code !== "string") {
    return fail(400, "invalid", "Type the six-digit code from the email.");
  }
  const { keys, signing } = await currentKey(deps);
  const now = deps.now();
  const claims = await verifyToken(input.challenge, keys, "email-code", now);
  if (!claims) {
    return fail(400, "expired", "This code has expired. Ask for a new one.");
  }
  const key = keys.find((candidate) => candidate.id === claims.keyId)!;
  const expected = await emailCode(key, claims.email, claims.nonce);
  const correct = constantTimeEqual(input.code.replace(/\s+/g, ""), expected);
  if (!(await allowGuess(deps.store, claims.nonce, correct)))
    return fail(
      429,
      "expired",
      "This code has been used or has reached five attempts. Request a new one.",
    );
  if (!correct) {
    return fail(
      400,
      "wrong-code",
      "That code is not right. Check the email and try again.",
    );
  }
  const expires = new Date(now.getTime() + verifiedEmailDays * 86_400_000);
  return {
    ok: true,
    value: {
      email: claims.email,
      email_token: await signToken(
        { purpose: "email", email: claims.email, exp: seconds(expires) },
        signing,
      ),
      expires_at: expires.toISOString(),
    },
  };
}

/** What the browser sends to start: its answers, never an ID or a contact field. */
const startSchema = z.strictObject({
  answers: submissionAnswersSchema,
  acknowledgements: z.array(acknowledgementSchema).max(200),
  terms_version: z.string().max(100).optional(),
  curator_note: z.string().max(5000).optional(),
});

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function photoPathname(
  submissionId: string,
  revision: number,
  view: CanonicalView,
  mediaType: string,
): string {
  return `submissions/${submissionId}/r${revision}/photos/${view}.${extensions[mediaType] ?? "bin"}`;
}

/** JSON with sorted keys, so the same payload always hashes the same. */
export function canonicalJson(value: unknown): string {
  const sort = (entry: unknown): unknown =>
    Array.isArray(entry)
      ? entry.map(sort)
      : entry !== null && typeof entry === "object"
        ? Object.fromEntries(
            Object.keys(entry)
              .sort()
              .filter(
                (key) => (entry as Record<string, unknown>)[key] !== undefined,
              )
              .map((key) => [
                key,
                sort((entry as Record<string, unknown>)[key]),
              ]),
          )
        : entry;
  return JSON.stringify(sort(value));
}

const payloadHash = (payload: SubmissionPayload) =>
  sha256Hex(new TextEncoder().encode(canonicalJson(payload)));

export interface StartedSubmission {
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

export async function startSubmission(
  deps: IntakeDependencies,
  input: {
    email_token: unknown;
    turnstile: unknown;
    submission: unknown;
    /** A status token: send the answers as the next revision of that submission. */
    revise_token?: unknown;
    remoteIp?: string | undefined;
  },
): Promise<Outcome<StartedSubmission>> {
  if ((await currentAccess(deps)) === "closed") return closed();
  const { keys, signing } = await currentKey(deps);
  const now = deps.now();
  const verified =
    typeof input.email_token === "string"
      ? await verifyToken(input.email_token, keys, "email", now)
      : null;
  if (!verified) {
    return fail(
      401,
      "verify-email",
      "Confirm your email address with a code first.",
    );
  }
  if (!mayContribute(deps.environment, verified.email)) {
    return fail(
      403,
      "not-allowed",
      "Online submissions are open only to the curator for now.",
    );
  }
  const parsed = startSchema.safeParse(input.submission);
  if (!parsed.success) {
    return fail(
      400,
      "invalid",
      "The submission could not be read. Reload the page and try again.",
    );
  }
  if (
    typeof input.turnstile !== "string" ||
    !(await deps.turnstile.verify({
      token: input.turnstile,
      action: "submit",
      remoteIp: input.remoteIp,
    }))
  ) {
    return fail(403, "bot-check", "The bot check failed. Please try again.");
  }

  let submissionId: string;
  let revision: number;
  let previous: SubmissionPayload | null = null;
  if (input.revise_token !== undefined) {
    const target = await revisionTarget(deps, keys, input.revise_token);
    if (!target.ok) return target;
    if (target.value.payload.contact?.email !== verified.email) {
      return fail(
        403,
        "verify-email",
        "Confirm the email address you used for this submission first.",
      );
    }
    const original = target.value.payload.answers.correction;
    const revised = parsed.data.answers.correction;
    if (
      original?.specimen_id !== revised?.specimen_id ||
      original?.base_sha256 !== revised?.base_sha256
    )
      return fail(
        409,
        "changed",
        "A revision must refer to the same specimen and version.",
      );
    submissionId = target.value.status.submissionId;
    revision = target.value.status.revision + 1;
    previous = target.value.payload;
  } else {
    submissionId = (deps.newSubmissionId ?? generateSubmissionId)();
    revision = 1;
  }
  const { answers, acknowledgements, terms_version, curator_note } =
    parsed.data;
  const photos = { ...(answers.photos ?? {}) } as Record<
    string,
    | { file: string; media_type: string; bytes: number; sha256: string }
    | undefined
  >;
  const uploads: StartedSubmission["uploads"] = [];
  for (const view of canonicalViews) {
    const photo = photos[view];
    if (!photo) continue;
    // An unchanged photo is carried from the earlier revision: it is not
    // uploaded again, and processing reuses what it made from it.
    const earlier = previous?.answers.photos?.[view];
    if (
      earlier &&
      earlier.sha256 === photo.sha256 &&
      earlier.bytes === photo.bytes &&
      earlier.media_type === photo.media_type
    ) {
      photos[view] = { ...photo, file: earlier.file };
      continue;
    }
    const pathname = photoPathname(
      submissionId,
      revision,
      view,
      photo.media_type,
    );
    photos[view] = { ...photo, file: pathname };
    uploads.push({
      view,
      pathname,
      media_type: photo.media_type,
      bytes: photo.bytes,
    });
  }
  const today = deps.today(now);
  const context = deps.ruleContext(today, answers.location?.country);
  const termsVersion = answers.consents?.licence
    ? contributorTermsVersion
    : undefined;
  if (
    terms_version !== undefined &&
    terms_version !== contributorTermsVersion
  ) {
    return fail(
      409,
      "changed",
      "The contributor terms changed. Reload the page and review them.",
    );
  }
  const checkedAnswers = {
    ...answers,
    ...(answers.photos ? { photos: photos as typeof answers.photos } : {}),
  };
  const evaluation = evaluateSubmission(
    {
      answers: checkedAnswers,
      mode: "hosted",
      termsVersion,
      contactEmail: verified.email,
      contactNote: curator_note,
    },
    context,
    acknowledgements,
  );
  if (!evaluation.canSubmit) {
    return fail(
      422,
      "blocked",
      evaluation.blocking.length > 0
        ? "Some answers need fixing before the submission can be sent."
        : "Some answers need your confirmation under “Please check”.",
      {
        findings: [...evaluation.blocking, ...evaluation.unacknowledged].map(
          ({ rule, field, message, severity }) => ({
            rule,
            ...(field ? { field } : {}),
            message,
            severity,
          }),
        ),
      },
    );
  }
  for (const upload of uploads) {
    if (
      !(upload.media_type in extensions) ||
      upload.bytes > maximumPhotoBytes
    ) {
      return fail(
        422,
        "blocked",
        `The ${upload.view} photo cannot be uploaded.`,
      );
    }
  }

  const firing = new Set(evaluation.warnings.map(findingKey));
  const payload = submissionPayloadSchema.parse({
    schema_version: submissionSchemaVersion,
    submission_id: submissionId,
    revision,
    mode: "hosted",
    submitted_on: now.toISOString().slice(0, 10),
    ruleset: rulesetIdentifier(context.config),
    ...(termsVersion ? { terms_version: termsVersion } : {}),
    answers: checkedAnswers,
    acknowledgements: acknowledgements.filter((entry) =>
      firing.has(findingKey(entry)),
    ),
    contact: {
      email: verified.email,
      ...(curator_note?.trim() ? { curator_note } : {}),
    },
  });
  if (
    revision === 1 &&
    !(await reserveSubmission(
      deps.store,
      keys.at(-1)!,
      verified.email,
      submissionId,
    ))
  )
    return fail(
      429,
      "limited",
      "Five submissions or upload attempts are already open for this email. Finished and abandoned slots clear during daily cleanup. Please try again later.",
    );
  const upload_token = await signToken(
    {
      purpose: "upload",
      sub: submissionId,
      rev: revision,
      email: verified.email,
      payload: await payloadHash(payload),
      photos: uploads.map(({ view, pathname, bytes, media_type }) => ({
        view,
        pathname,
        bytes,
        media_type,
      })),
      exp: seconds(new Date(now.getTime() + uploadHours * 3_600_000)),
    },
    signing,
  );
  return {
    ok: true,
    value: {
      submission_id: submissionId,
      payload,
      upload_token,
      uploads,
      upload_via: deps.store.kind,
    },
  };
}

/** The declared photo an upload token allows at `pathname`, or an error. */
export async function authorizeUpload(
  deps: IntakeDependencies,
  input: { upload_token: unknown; pathname: string },
): Promise<Outcome<TokenClaimsFor<"upload">["photos"][number]>> {
  const { keys } = await currentKey(deps);
  const claims =
    typeof input.upload_token === "string"
      ? await verifyToken(input.upload_token, keys, "upload", deps.now())
      : null;
  if (!claims) {
    return fail(401, "expired", "The upload permission expired. Submit again.");
  }
  if (
    (await currentAccess(deps)) === "closed" ||
    !mayContribute(deps.environment, claims.email)
  )
    return closed();
  const photo = claims.photos.find(
    (entry) => entry.pathname === input.pathname,
  );
  return photo
    ? { ok: true, value: photo }
    : fail(403, "invalid", "This photo was not part of the submission.");
}

export const statusPath = (submissionId: string) =>
  `submissions/${submissionId}/status.json`;
export const payloadPath = (submissionId: string, revision: number) =>
  `submissions/${submissionId}/r${revision}/submission.json`;

/** The stored status: the state machine's record and where the submission comes from. */
export const storedStatusSchema = z.object({
  submissionId: z.string(),
  state: z.enum(submissionStates),
  revision: z.number().int().positive(),
  failedFrom: z.enum(["processing", "ingesting"]).nullable(),
  message: z.string().nullable(),
  publishedUrl: z.string().nullable(),
  updatedAt: z.string(),
  history: z.array(
    z.object({
      event: z.string(),
      from: z.string(),
      to: z.string(),
      at: z.string(),
    }),
  ),
  record_source: z.enum(["collection", "community"]),
});
export type StoredStatus = SubmissionStatus & {
  record_source: "collection" | "community";
};

export async function finishSubmission(
  deps: IntakeDependencies,
  input: { upload_token: unknown; payload: unknown; origin: string },
): Promise<
  Outcome<{ submission_id: string; status_token: string; status_url: string }>
> {
  const { keys, signing } = await currentKey(deps);
  const now = deps.now();
  const claims =
    typeof input.upload_token === "string"
      ? await verifyToken(input.upload_token, keys, "upload", now)
      : null;
  if (!claims) {
    return fail(401, "expired", "The upload permission expired. Submit again.");
  }
  const parsed = submissionPayloadSchema.safeParse(input.payload);
  if (
    !parsed.success ||
    parsed.data.submission_id !== claims.sub ||
    parsed.data.revision !== claims.rev ||
    (await payloadHash(parsed.data)) !== claims.payload
  ) {
    return fail(
      400,
      "changed",
      "The submission changed after it was checked. Submit again.",
    );
  }
  const payload = parsed.data;
  const statusToken = await signToken(
    {
      purpose: "status",
      sub: claims.sub,
      exp: seconds(new Date(now.getTime() + statusYears * 365 * 86_400_000)),
    },
    signing,
  );
  const statusUrl = `${input.origin}/contribute/status#${statusToken}`;
  const result = {
    submission_id: claims.sub,
    status_token: statusToken,
    status_url: statusUrl,
  };

  // Finishing twice (a retry after a lost response) is safe.
  const path = payloadPath(claims.sub, claims.rev);
  const matchesStored = async () => {
    const stored = submissionPayloadSchema.safeParse(
      await deps.store.readJson(path),
    );
    return (
      stored.success && (await payloadHash(stored.data)) === claims.payload
    );
  };
  const conflict = () =>
    fail(
      409,
      "changed",
      "A different version was already sent. Check the submission status before making more changes.",
    );
  const existing = storedStatusSchema.safeParse(
    await deps.store.readJson(statusPath(claims.sub)),
  );
  if (existing.success) {
    if (existing.data.revision >= claims.rev) {
      if (!(await matchesStored())) return conflict();
      return { ok: true, value: result };
    }
    if (
      existing.data.state !== "changes_requested" ||
      existing.data.revision !== claims.rev - 1
    ) {
      return fail(
        409,
        "changed",
        "This submission is no longer waiting for changes.",
      );
    }
  } else if (claims.rev !== 1) {
    return fail(404, "not-found", "This submission could not be found.");
  }

  if (
    (await currentAccess(deps)) === "closed" ||
    !mayContribute(deps.environment, claims.email)
  )
    return closed();
  const checks = await Promise.all(
    claims.photos.map(async (photo) => {
      const stored = await deps.store.stat(photo.pathname);
      if (
        !stored ||
        stored.size !== photo.bytes ||
        stored.contentType.split(";")[0]!.trim() !== photo.media_type
      ) {
        return photo.view;
      }
      return null;
    }),
  );
  const missing = checks.filter((view) => view !== null);
  if (missing.length > 0) {
    return fail(
      409,
      "upload-missing",
      "Some photos did not arrive. Try sending again.",
      {
        views: missing,
      },
    );
  }

  const written = await deps.store.writeJson(path, payload, {
    overwrite: false,
  });
  if (written !== "written" && !(await matchesStored())) return conflict();
  if (claims.rev === 1) {
    const status: StoredStatus = {
      ...receivedStatus(claims.sub, now.toISOString()),
      record_source:
        deps.environment.curatorEmail !== null &&
        claims.email === deps.environment.curatorEmail
          ? "collection"
          : "community",
    };
    if (
      (await deps.store.writeJson(statusPath(claims.sub), status, {
        overwrite: false,
      })) === "exists"
    ) {
      return { ok: true, value: result };
    }
  } else {
    try {
      const revised = await applyEvent(
        deps.store,
        claims.sub,
        { type: "revise" },
        now.toISOString(),
        (current) => {
          if (current.revision !== claims.rev - 1)
            throw new TransitionError(current.state, "revise");
        },
      );
      if (!revised?.changed) return { ok: true, value: result };
    } catch (error) {
      if (!(error instanceof TransitionError)) throw error;
      const current = storedStatusSchema.safeParse(
        await deps.store.readJson(statusPath(claims.sub)),
      );
      if (
        current.success &&
        current.data.revision >= claims.rev &&
        (await matchesStored())
      )
        return { ok: true, value: result };
      return fail(
        409,
        "changed",
        "This submission is no longer waiting for changes.",
      );
    }
  }

  if (deps.mailer) {
    try {
      await deps.mailer.send(
        claims.rev === 1
          ? receivedMail(claims.email, claims.sub, statusUrl)
          : revisedMail(claims.email, claims.sub, claims.rev, statusUrl),
      );
    } catch (error) {
      // The status page works without the receipt.
      deps.log?.(`The receipt for ${claims.sub} was not sent`, error);
    }
    // Personal data stays out of the review repository (plan section 3.4),
    // so the private note goes to the curator by email.
    const note = payload.contact?.curator_note?.trim();
    if (note && deps.environment.curatorEmail) {
      try {
        await deps.mailer.send(
          curatorNoteMail(
            deps.environment.curatorEmail,
            claims.sub,
            claims.rev,
            note,
          ),
        );
      } catch (error) {
        deps.log?.(`The note for ${claims.sub} was not sent`, error);
      }
    }
  }
  await dispatch(deps, "submission-received", claims.sub, claims.rev);
  return { ok: true, value: result };
}

export async function dispatch(
  deps: IntakeDependencies,
  event: Parameters<Dispatcher["dispatch"]>[0],
  submissionId: string,
  revision: number,
) {
  if (!deps.dispatcher) return;
  try {
    await deps.dispatcher.dispatch(event, submissionId, revision);
  } catch (error) {
    // The store is the record; the review repository's sweep catches up.
    deps.log?.(`Dispatching ${event} for ${submissionId} failed`, error);
  }
}

/**
 * Changes a stored status without losing a concurrent change: the write
 * succeeds only if nobody wrote in between, otherwise it reads and tries
 * again. `change` returns its argument to leave the status as it is, and may
 * throw (for example a {@link TransitionError}). Null when there is no status.
 */
export async function updateStatus(
  store: IntakeStore,
  submissionId: string,
  change: (current: StoredStatus) => StoredStatus,
): Promise<{ status: StoredStatus; changed: boolean } | null> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const read = await store.readVersioned(statusPath(submissionId));
    if (!read) return null;
    const current = storedStatusSchema.parse(read.value) as StoredStatus;
    const next = change(current);
    if (next === current) return { status: current, changed: false };
    const written = await store.writeJson(statusPath(submissionId), next, {
      overwrite: true,
      ifVersion: read.version,
    });
    if (written === "written") return { status: next, changed: true };
  }
  throw new Error(`The status of ${submissionId} kept changing`);
}

/** Applies a state-machine event to a stored status (see {@link updateStatus}). */
export function applyEvent(
  store: IntakeStore,
  submissionId: string,
  event: SubmissionEvent,
  at: string,
  guard?: (current: StoredStatus) => void,
) {
  return updateStatus(store, submissionId, (current) => {
    guard?.(current);
    const result = transition(current, event, at);
    return result.changed
      ? { ...result.status, record_source: current.record_source }
      : current;
  });
}

/**
 * Whether the contributor may still withdraw. Once publishing has started
 * (`ingesting`, or an ingest that failed) the public pull request may
 * already be merging, so removal then goes through the takedown process.
 */
export function canWithdraw(status: SubmissionStatus): boolean {
  switch (status.state) {
    case "received":
    case "processing":
    case "in_review":
    case "changes_requested":
    case "approved":
      return true;
    case "failed":
      return status.failedFrom === "processing";
    default:
      return false;
  }
}

/** What the status page shows. */
export interface StatusView {
  submission_id: string;
  state: SubmissionStatus["state"];
  label: string;
  revision: number;
  message: string | null;
  published_url: string | null;
  updated_at: string;
  can_withdraw: boolean;
  can_revise: boolean;
}

export function statusView(status: SubmissionStatus): StatusView {
  return {
    submission_id: status.submissionId,
    state: status.state,
    label: publicStatusLabel(status),
    revision: status.revision,
    message: status.message,
    published_url: status.publishedUrl,
    updated_at: status.updatedAt,
    can_withdraw: canWithdraw(status),
    can_revise: status.state === "changes_requested",
  };
}

async function statusClaims(
  deps: IntakeDependencies,
  keys: TokenKey[],
  token: unknown,
) {
  return typeof token === "string"
    ? await verifyToken(token, keys, "status", deps.now())
    : null;
}

const invalidLink = () =>
  fail(
    404,
    "not-found",
    "This status link is not valid. Check that the whole link was copied.",
  );

async function readStoredStatus(
  deps: IntakeDependencies,
  submissionId: string,
) {
  const stored = storedStatusSchema.safeParse(
    await deps.store.readJson(statusPath(submissionId)),
  );
  return stored.success ? (stored.data as StoredStatus) : null;
}

/** The submission a revision continues, with its latest payload. */
async function revisionTarget(
  deps: IntakeDependencies,
  keys: TokenKey[],
  token: unknown,
): Promise<Outcome<{ status: StoredStatus; payload: SubmissionPayload }>> {
  const claims = await statusClaims(deps, keys, token);
  if (!claims) return invalidLink();
  const status = await readStoredStatus(deps, claims.sub);
  if (!status) {
    return fail(404, "not-found", "This submission could not be found.");
  }
  if (status.state !== "changes_requested") {
    return fail(
      409,
      "too-late",
      "This submission is not waiting for changes. Open its status link to see where it is.",
    );
  }
  const payload = submissionPayloadSchema.safeParse(
    await deps.store.readJson(
      payloadPath(status.submissionId, status.revision),
    ),
  );
  if (!payload.success) {
    return fail(404, "not-found", "This submission could not be found.");
  }
  return { ok: true, value: { status, payload: payload.data } };
}

/** A fresh status link, for emails sent after the receipt. */
export async function issueStatusUrl(
  deps: IntakeDependencies,
  submissionId: string,
  origin: string,
) {
  const { signing } = await currentKey(deps);
  const now = deps.now();
  const token = await signToken(
    {
      purpose: "status",
      sub: submissionId,
      exp: seconds(new Date(now.getTime() + statusYears * 365 * 86_400_000)),
    },
    signing,
  );
  return `${origin}/contribute/status#${token}`;
}

/**
 * The latest revision's answers, so the form can open them for changes.
 * The contact address is left out; the form asks for a confirmed one.
 */
export async function loadRevision(
  deps: IntakeDependencies,
  input: { status_token: unknown },
): Promise<
  Outcome<{
    submission_id: string;
    revision: number;
    message: string | null;
    answers: SubmissionPayload["answers"];
    acknowledgements: SubmissionPayload["acknowledgements"];
    curator_note: string | null;
  }>
> {
  const { keys } = await currentKey(deps);
  const target = await revisionTarget(deps, keys, input.status_token);
  if (!target.ok) return target;
  const { status, payload } = target.value;
  return {
    ok: true,
    value: {
      submission_id: status.submissionId,
      revision: status.revision + 1,
      message: status.message,
      answers: payload.answers,
      acknowledgements: payload.acknowledgements,
      curator_note: payload.contact?.curator_note ?? null,
    },
  };
}

/** Withdraws a submission with its status link (plan section 4.7). */
export async function withdrawSubmission(
  deps: IntakeDependencies,
  input: { status_token: unknown },
): Promise<Outcome<StatusView>> {
  const { keys } = await currentKey(deps);
  const claims = await statusClaims(deps, keys, input.status_token);
  if (!claims) return invalidLink();
  let result;
  try {
    result = await applyEvent(
      deps.store,
      claims.sub,
      { type: "withdraw" },
      deps.now().toISOString(),
      (current) => {
        if (current.state !== "withdrawn" && !canWithdraw(current)) {
          throw new TransitionError(current.state, "withdraw");
        }
      },
    );
  } catch (error) {
    if (!(error instanceof TransitionError)) throw error;
    return fail(
      409,
      "too-late",
      error.from === "published" || error.from === "ingesting"
        ? "This specimen is already being published. Write to us to have it removed."
        : "This submission can no longer be withdrawn.",
    );
  }
  if (!result) {
    return fail(404, "not-found", "This submission could not be found.");
  }
  if (result.changed) {
    await dispatch(
      deps,
      "submission-withdrawn",
      claims.sub,
      result.status.revision,
    );
  }
  return { ok: true, value: statusView(result.status) };
}

export async function readStatus(
  deps: IntakeDependencies,
  input: { status_token: unknown },
): Promise<Outcome<StatusView>> {
  const { keys } = await currentKey(deps);
  const claims = await statusClaims(deps, keys, input.status_token);
  if (!claims) return invalidLink();
  const status = await readStoredStatus(deps, claims.sub);
  if (!status) {
    return fail(404, "not-found", "This submission could not be found.");
  }
  return { ok: true, value: statusView(status) };
}
