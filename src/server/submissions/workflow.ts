import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";
import { submissionIdPattern } from "@/domain/content/vocabulary";
import { submissionPayloadSchema } from "@/domain/submissions/schema";
import type { SubmissionPayload } from "@/domain/submissions/schema";
import { TransitionError } from "@/domain/submissions/state";
import { z } from "zod";

import {
  applyEvent,
  pausePath,
  payloadPath,
  statusPath,
  statusView,
  storedStatusSchema,
} from "./intake";
import type { IntakeDependencies, StoredStatus } from "./intake";
import { changesRequestedMail, publishedMail, rejectedMail } from "./mail";

/**
 * The workflow API (plan sections 3.2 and 8): what the private review
 * repository's workflows may do with the intake store, through the website,
 * after `workflowAuth.ts` has verified their GitHub identity. Workflows
 * never see contact data: payloads come without their `contact` block, and
 * the website itself emails contributors when the state changes.
 */

export type WorkflowOutcome<T> =
  { ok: true; value: T } | { ok: false; status: number; message: string };

const refuse = (status: number, message: string) =>
  ({ ok: false, status, message }) as const;

const submissionIdSchema = z.string().regex(submissionIdPattern);

/** Where processing may write: what it makes from a revision. */
export function workflowUploadAllowed(pathname: string): boolean {
  return /^submissions\/SUB-[0-9A-Z]{10}\/r[1-9]\d*\/(?:candidates|previews)\/[A-Za-z0-9][\w.-]{0,80}\.(?:webp|png|jpg|json)$/.test(
    pathname,
  );
}

export const workflowUploadTypes = [
  "image/webp",
  "image/png",
  "image/jpeg",
  "application/json",
];
export const maximumWorkflowUploadBytes = 60 * 1024 * 1024;

export interface ListedSubmission {
  submission_id: string;
  state: StoredStatus["state"];
  revision: number;
  failed_from: StoredStatus["failedFrom"];
  record_source: StoredStatus["record_source"];
  updated_at: string;
}

/** Every submission's status, for sweeps, retention and capacity. */
export async function listSubmissions(
  deps: IntakeDependencies,
): Promise<WorkflowOutcome<{ submissions: ListedSubmission[] }>> {
  const files = await deps.store.list("submissions/");
  const submissions: ListedSubmission[] = [];
  for (const file of files) {
    if (!/^submissions\/SUB-[0-9A-Z]{10}\/status\.json$/.test(file.pathname)) {
      continue;
    }
    const status = storedStatusSchema.safeParse(
      await deps.store.readJson(file.pathname),
    );
    if (!status.success) continue;
    submissions.push({
      submission_id: status.data.submissionId,
      state: status.data.state,
      revision: status.data.revision,
      failed_from: status.data.failedFrom,
      record_source: status.data.record_source,
      updated_at: status.data.updatedAt,
    });
  }
  return { ok: true, value: { submissions } };
}

async function readStatus(deps: IntakeDependencies, submissionId: string) {
  const status = storedStatusSchema.safeParse(
    await deps.store.readJson(statusPath(submissionId)),
  );
  return status.success ? (status.data as StoredStatus) : null;
}

async function readPayload(
  deps: IntakeDependencies,
  submissionId: string,
  revision: number,
) {
  const payload = submissionPayloadSchema.safeParse(
    await deps.store.readJson(payloadPath(submissionId, revision)),
  );
  return payload.success ? payload.data : null;
}

export interface WorkflowPhoto {
  view: CanonicalView;
  /** The stored file; an earlier revision's for a carried photo. */
  pathname: string;
  /** The revision whose processing results this photo can reuse. */
  from_revision: number;
  bytes: number;
  media_type: string;
  sha256: string;
  /** Whether the original is still stored (processing deletes it). */
  stored: boolean;
  /** A short-lived download link, when the store can make one. */
  url: string | null;
}

/**
 * One revision for processing: the status, the payload without contact
 * data, and where each photo is.
 */
export async function getSubmission(
  deps: IntakeDependencies,
  input: { submission_id: unknown; revision?: unknown },
): Promise<
  WorkflowOutcome<{
    status: ReturnType<typeof statusView>;
    record_source: StoredStatus["record_source"];
    payload: Omit<SubmissionPayload, "contact">;
    has_curator_note: boolean;
    photos: WorkflowPhoto[];
  }>
> {
  const id = submissionIdSchema.safeParse(input.submission_id);
  if (!id.success) return refuse(400, "Give a submission ID.");
  const status = await readStatus(deps, id.data);
  if (!status) return refuse(404, "No such submission.");
  const revision =
    typeof input.revision === "number" ? input.revision : status.revision;
  if (
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > status.revision
  ) {
    return refuse(400, "No such revision.");
  }
  const payload = await readPayload(deps, id.data, revision);
  if (!payload) return refuse(404, "The revision's payload is missing.");
  const { contact, ...withoutContact } = payload;
  const photos: WorkflowPhoto[] = [];
  for (const view of canonicalViews) {
    const photo = payload.answers.photos?.[view];
    if (!photo) continue;
    const from = /\/r(\d+)\/photos\//.exec(photo.file);
    const stored = (await deps.store.stat(photo.file)) !== null;
    photos.push({
      view,
      pathname: photo.file,
      from_revision: from ? Number(from[1]) : revision,
      bytes: photo.bytes,
      media_type: photo.media_type,
      sha256: photo.sha256,
      stored,
      url:
        stored && deps.store.downloadUrl
          ? await deps.store.downloadUrl(photo.file, 30 * 60_000)
          : null,
    });
  }
  return {
    ok: true,
    value: {
      status: statusView(status),
      record_source: status.record_source,
      payload: withoutContact,
      has_curator_note: Boolean(contact?.curator_note),
      photos,
    },
  };
}

/** The events a workflow may apply; withdrawing and revising are the contributor's. */
export const workflowEventSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("start_processing") }),
  z.strictObject({ type: z.literal("processing_succeeded") }),
  z.strictObject({ type: z.literal("fail"), reason: z.string().max(500) }),
  z.strictObject({ type: z.literal("retry") }),
  z.strictObject({ type: z.literal("approve") }),
  z.strictObject({
    type: z.literal("request_changes"),
    message: z.string().trim().min(1).max(5000),
  }),
  z.strictObject({
    type: z.literal("reject"),
    reason: z.string().trim().min(1).max(5000),
  }),
  z.strictObject({ type: z.literal("start_ingest") }),
  z.strictObject({
    type: z.literal("publish"),
    url: z.string().url().max(500),
  }),
]);

/**
 * Applies a state-machine event for a workflow and tells the contributor
 * when the curator decided something. A repeated event is a no-op and sends
 * nothing twice. `revision` guards against acting on a stale revision.
 */
export async function workflowEvent(
  deps: IntakeDependencies,
  input: {
    submission_id: unknown;
    revision?: unknown;
    event: unknown;
    statusUrl: (submissionId: string) => Promise<string>;
  },
): Promise<
  WorkflowOutcome<{ status: ReturnType<typeof statusView>; changed: boolean }>
> {
  const id = submissionIdSchema.safeParse(input.submission_id);
  const event = workflowEventSchema.safeParse(input.event);
  if (!id.success || !event.success) {
    return refuse(400, "Give a submission ID and a valid event.");
  }
  let result;
  try {
    result = await applyEvent(
      deps.store,
      id.data,
      event.data,
      deps.now().toISOString(),
      (current) => {
        if (
          typeof input.revision === "number" &&
          input.revision !== current.revision
        ) {
          throw new TransitionError(current.state, event.data.type);
        }
      },
    );
  } catch (error) {
    if (error instanceof TransitionError) {
      return refuse(
        409,
        `${id.data} is ${error.from}${typeof input.revision === "number" ? ` (or not at revision ${input.revision})` : ""}; ${error.event} does not apply.`,
      );
    }
    throw error;
  }
  if (!result) return refuse(404, "No such submission.");

  if (result.changed && deps.mailer) {
    const { status } = result;
    const payload = await readPayload(deps, id.data, status.revision);
    const email = payload?.contact?.email;
    const mail = !email
      ? null
      : event.data.type === "request_changes"
        ? changesRequestedMail(
            email,
            id.data,
            event.data.message,
            await input.statusUrl(id.data),
          )
        : event.data.type === "reject"
          ? rejectedMail(email, id.data, event.data.reason)
          : event.data.type === "publish"
            ? publishedMail(email, id.data, event.data.url)
            : null;
    if (mail) {
      try {
        await deps.mailer.send(mail);
      } catch (error) {
        // The status page shows the same; the change itself stands.
        deps.log?.(
          `Emailing ${id.data} about ${event.data.type} failed`,
          error,
        );
      }
    }
  }
  return {
    ok: true,
    value: { status: statusView(result.status), changed: result.changed },
  };
}

/**
 * Deletes a submission's files (plan section 10.2). `originals` removes
 * the uploaded photos once processing has kept what it needs; `contents`
 * removes everything but the status, which holds no personal data; `all`
 * removes the status too.
 */
export async function removeFiles(
  deps: IntakeDependencies,
  input: { submission_id: unknown; scope: unknown },
): Promise<WorkflowOutcome<{ removed: number }>> {
  const id = submissionIdSchema.safeParse(input.submission_id);
  const scope = z.enum(["originals", "contents", "all"]).safeParse(input.scope);
  if (!id.success || !scope.success) {
    return refuse(400, "Give a submission ID and a scope.");
  }
  const status = await readStatus(deps, id.data);
  if (scope.data !== "originals" && status) {
    // Contact data may go only once nothing more will be sent to the person.
    const settled = ["published", "rejected", "withdrawn"].includes(
      status.state,
    );
    if (!settled) {
      return refuse(409, `${id.data} is ${status.state}; it is not settled.`);
    }
  }
  const files = (await deps.store.list(`submissions/${id.data}/`)).map(
    (file) => file.pathname,
  );
  const doomed = files.filter((pathname) =>
    scope.data === "originals"
      ? /\/r\d+\/photos\//.test(pathname)
      : scope.data === "contents"
        ? pathname !== statusPath(id.data)
        : true,
  );
  await deps.store.remove(doomed);
  return { ok: true, value: { removed: doomed.length } };
}

export const pauseSchema = z.strictObject({
  paused: z.boolean(),
  reason: z.string().max(500),
  at: z.string(),
});

/** The circuit breaker: pauses or resumes intake for everyone. */
export async function setPause(
  deps: IntakeDependencies,
  input: { paused: unknown; reason: unknown },
): Promise<WorkflowOutcome<z.infer<typeof pauseSchema>>> {
  if (typeof input.paused !== "boolean" || typeof input.reason !== "string") {
    return refuse(400, "Give paused (true or false) and a reason.");
  }
  const value = {
    paused: input.paused,
    reason: input.reason.slice(0, 500),
    at: deps.now().toISOString(),
  };
  await deps.store.writeJson(pausePath, value, { overwrite: true });
  return { ok: true, value };
}

/** What the store holds, for the capacity workflow. */
export async function storeUsage(deps: IntakeDependencies): Promise<
  WorkflowOutcome<{
    bytes: number;
    files: number;
    photos: { bytes: number; files: number };
    paused: z.infer<typeof pauseSchema> | null;
  }>
> {
  const files = await deps.store.list("");
  const photos = files.filter((file) => /\/r\d+\/photos\//.test(file.pathname));
  const pause = pauseSchema.safeParse(await deps.store.readJson(pausePath));
  return {
    ok: true,
    value: {
      bytes: files.reduce((sum, file) => sum + file.size, 0),
      files: files.length,
      photos: {
        bytes: photos.reduce((sum, file) => sum + file.size, 0),
        files: photos.length,
      },
      paused: pause.success ? pause.data : null,
    },
  };
}
