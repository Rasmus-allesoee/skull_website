import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView, CompiledCollection } from "@/domain/content/types";
import { submissionIdPattern } from "@/domain/content/vocabulary";
import { submissionPayloadSchema } from "@/domain/submissions/schema";
import type { SubmissionPayload } from "@/domain/submissions/schema";
import { cleanLimits } from "./limits";
import {
  terminalStates,
  transition,
  TransitionError,
} from "@/domain/submissions/state";
import { z } from "zod";

import {
  applyEvent,
  updateStatus,
  dispatch,
  pausePath,
  payloadPath,
  statusPath,
  statusView,
  storedStatusSchema,
} from "./intake";
import type { IntakeDependencies, StoredStatus } from "./intake";
import type { StoredFile } from "./store";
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
  /** Failures since the current revision arrived, so sweeps stop retrying. */
  failures: number;
  record_source: StoredStatus["record_source"];
  updated_at: string;
}

/** `fail` events since the current revision began. */
export function failuresSinceRevision(status: StoredStatus): number {
  let failures = 0;
  for (const entry of [...status.history].reverse()) {
    if (entry.event === "revise") break;
    if (entry.event === "fail") failures += 1;
  }
  return failures;
}

/** Every submission's status, for sweeps, retention and capacity. */
export async function listSubmissions(
  deps: IntakeDependencies,
): Promise<WorkflowOutcome<{ submissions: ListedSubmission[] }>> {
  const files = await deps.store.list("submissions/");
  const submissions: ListedSubmission[] = [];
  const paths = files.filter((file) =>
    /^submissions\/SUB-[0-9A-Z]{10}\/status\.json$/.test(file.pathname),
  );
  // Bound simultaneous Blob requests while preserving the store's listing order.
  const batchSize = 8;
  for (let offset = 0; offset < paths.length; offset += batchSize) {
    const batch = paths.slice(offset, offset + batchSize);
    const statuses = await Promise.all(
      batch.map((file) => deps.store.readJson(file.pathname)),
    );
    for (const value of statuses) {
      const status = storedStatusSchema.safeParse(value);
      if (!status.success) continue;
      submissions.push({
        submission_id: status.data.submissionId,
        state: status.data.state,
        revision: status.data.revision,
        failed_from: status.data.failedFrom,
        failures: failuresSinceRevision(status.data as StoredStatus),
        record_source: status.data.record_source,
        updated_at: status.data.updatedAt,
      });
    }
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

export interface WorkflowFile {
  pathname: string;
  size: number;
  /** A short-lived download link, when the store can make one. */
  url: string | null;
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
    /** What processing kept from this and earlier revisions. */
    candidates: WorkflowFile[];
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
  const candidates: WorkflowFile[] = [];
  for (const file of await deps.store.list(`submissions/${id.data}/`)) {
    const kept = /\/r(\d+)\/candidates\//.exec(file.pathname);
    if (!kept || Number(kept[1]) > revision) continue;
    candidates.push({
      pathname: file.pathname,
      size: file.size,
      url: deps.store.downloadUrl
        ? await deps.store.downloadUrl(file.pathname, 30 * 60_000)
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
      candidates,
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
 * Deletes a revision's uploaded photos once processing has kept its
 * candidates (plan section 10.2: originals go as soon as final candidates
 * exist). Everything else is deleted on schedule by {@link applyRetention}.
 */
export async function removeOriginals(
  deps: IntakeDependencies,
  input: { submission_id: unknown },
): Promise<WorkflowOutcome<{ removed: number }>> {
  const id = submissionIdSchema.safeParse(input.submission_id);
  if (!id.success) return refuse(400, "Give a submission ID.");
  const doomed = (await deps.store.list(`submissions/${id.data}/`))
    .map((file) => file.pathname)
    .filter((pathname) => /\/r\d+\/photos\//.test(pathname));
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

/**
 * Marks submissions published once the deployment serving this request
 * contains their specimen (plan section 8.3, step 7). The public
 * repository's `published.yml` calls it when Vercel reports a production
 * deployment, and the daily sweep calls it as a fallback. It acts only on
 * what this deployment itself contains, so a caller cannot publish anything
 * that is not live.
 */
export async function publishDeployed(
  deps: IntakeDependencies,
  collection: Pick<CompiledCollection, "specimens" | "taxa">,
  origin: string,
): Promise<
  WorkflowOutcome<{ published: { submission_id: string; url: string }[] }>
> {
  const listed = await listSubmissions(deps);
  if (!listed.ok) return listed;
  const published: { submission_id: string; url: string }[] = [];
  for (const submission of listed.value.submissions) {
    if (submission.state !== "ingesting") continue;
    const specimen = collection.specimens.find(
      (entry) =>
        entry.publicationStatus === "published" &&
        (entry.submissionId === submission.submission_id ||
          entry.correctionIds?.includes(submission.submission_id)),
    );
    const taxon =
      specimen &&
      collection.taxa.find((entry) => entry.taxonId === specimen.taxonId);
    if (!specimen || !taxon) continue;
    const url = `${origin}/species/${taxon.slug}/specimens/${specimen.specimenId}`;
    const result = await workflowEvent(deps, {
      submission_id: submission.submission_id,
      event: { type: "publish", url },
      statusUrl: async () => origin,
    });
    if (result.ok && result.value.changed) {
      published.push({ submission_id: submission.submission_id, url });
    }
  }
  return { ok: true, value: { published } };
}

/** How long each kind of data is kept (plan section 10.2), in days. */
export const retentionDays = {
  /** Photos uploaded for a submission or revision that was never finished. */
  changes: 90,
  unfinished: 2,
  /** Photos and candidates after rejection or withdrawal. */
  media: 7,
  /** The private note to the curator after the decision. */
  note: 30,
  /** Contact data and the status after publication or rejection (P4). */
  contact: 365,
} as const;

export interface RetentionAction {
  submission_id: string;
  action: "expired" | "unfinished" | "media" | "note" | "contents" | "all";
  files: number;
}

const mediaFile = /\/r\d+\/(?:photos|candidates|previews)\//;
const payloadFile = /\/r\d+\/submission\.json$/;
const retentionMarker = (submissionId: string) =>
  `submissions/${submissionId}/retention.json`;

/**
 * Enforces the retention periods (plan section 10.2), for the scheduled
 * retention workflow. One listing of the store decides everything, so a
 * daily run costs one advanced Blob operation per thousand files.
 *
 * - Uploads of a submission or revision that was never finished go after
 *   two days.
 * - Photos and candidates go at publication, and seven days after rejection
 *   or withdrawal.
 * - A withdrawn submission's details go after seven days, as its status
 *   page says.
 * - The private note to the curator goes 30 days after the decision.
 * - Contact data and the status itself go 12 months after the decision.
 */
export async function applyRetention(
  deps: IntakeDependencies,
): Promise<WorkflowOutcome<{ actions: RetentionAction[] }>> {
  const now = deps.now().getTime();
  const days = (from: number) => (now - from) / 86_400_000;
  const active = new Set<string>();
  const bySubmission = new Map<string, StoredFile[]>();
  for (const file of await deps.store.list("submissions/")) {
    const id = /^submissions\/(SUB-[0-9A-Z]{10})\//.exec(file.pathname)?.[1];
    if (!id) continue;
    bySubmission.set(id, [...(bySubmission.get(id) ?? []), file]);
  }

  const actions: RetentionAction[] = [];
  const removeAll = async (
    submissionId: string,
    action: RetentionAction["action"],
    files: StoredFile[],
  ) => {
    if (files.length === 0) return;
    await deps.store.remove(files.map((file) => file.pathname));
    actions.push({ submission_id: submissionId, action, files: files.length });
  };

  for (const [id, files] of bySubmission) {
    const hasStatus = files.some((file) => file.pathname === statusPath(id));
    const status = hasStatus ? await readStatus(deps, id) : null;
    if (hasStatus && !status)
      throw new Error("Unreadable submission status: " + id);
    if (!status) {
      // Photos from a start that never finished.
      if (
        files.every(
          (file) => days(file.uploadedAt.getTime()) >= retentionDays.unfinished,
        )
      ) {
        await removeAll(id, "unfinished", files);
      }
      continue;
    }
    const unfinished = files.filter((file) => {
      const revision = /\/r(\d+)\//.exec(file.pathname)?.[1];
      return (
        revision !== undefined &&
        Number(revision) > status.revision &&
        days(file.uploadedAt.getTime()) >= retentionDays.unfinished
      );
    });
    await removeAll(id, "unfinished", unfinished);
    const remaining = files.filter((file) => !unfinished.includes(file));

    if (!terminalStates.includes(status.state)) {
      if (
        status.state === "changes_requested" &&
        days(Date.parse(status.updatedAt)) >= retentionDays.changes
      ) {
        const result = await updateStatus(deps.store, id, (current) => {
          if (
            current.state !== "changes_requested" ||
            current.revision !== status.revision ||
            current.updatedAt !== status.updatedAt
          )
            return current;
          return {
            ...transition(
              current,
              { type: "withdraw" },
              new Date(now).toISOString(),
            ).status,
            record_source: current.record_source,
            message: "Closed after 90 days without a revision.",
          };
        });
        if (result?.changed) {
          await dispatch(deps, "submission-withdrawn", id, status.revision);
          actions.push({ submission_id: id, action: "expired", files: 0 });
          continue;
        }
      }
      active.add(id);
      continue;
    }
    const age = days(new Date(status.updatedAt).getTime());
    if (age >= retentionDays.contact) {
      await removeAll(id, "all", remaining);
      continue;
    }
    const media = remaining.filter((file) => mediaFile.test(file.pathname));
    if (status.state === "published" || age >= retentionDays.media) {
      await removeAll(id, "media", media);
    }
    const payloads = remaining.filter((file) =>
      payloadFile.test(file.pathname),
    );
    if (status.state === "withdrawn") {
      if (age >= retentionDays.media) {
        await removeAll(id, "contents", [
          ...payloads,
          ...remaining.filter((file) => file.pathname === retentionMarker(id)),
        ]);
      }
      continue;
    }
    const noted = remaining.some(
      (file) => file.pathname === retentionMarker(id),
    );
    if (age >= retentionDays.note && !noted) {
      let redacted = 0;
      for (const file of payloads) {
        const payload = (await deps.store.readJson(file.pathname)) as {
          contact?: { curator_note?: string };
        } | null;
        if (!payload?.contact?.curator_note) continue;
        const contact = { ...payload.contact };
        delete contact.curator_note;
        await deps.store.writeJson(
          file.pathname,
          { ...payload, contact },
          { overwrite: true },
        );
        redacted += 1;
      }
      await deps.store.writeJson(
        retentionMarker(id),
        { note_removed_at: deps.now().toISOString() },
        { overwrite: true },
      );
      actions.push({ submission_id: id, action: "note", files: redacted });
    }
  }
  await cleanLimits(deps.store, now, active);
  return { ok: true, value: { actions } };
}
