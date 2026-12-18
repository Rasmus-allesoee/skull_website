import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type {
  ListedSubmission,
  RetentionAction,
  WorkflowFile,
  WorkflowPhoto,
} from "../../src/server/submissions/workflow";
import type { StatusView } from "../../src/server/submissions/intake";
import type { SubmissionPayload } from "../../src/domain/submissions/schema";
import type { StoredStatus } from "../../src/server/submissions/intake";

/**
 * How the private review repository's workflows reach the intake store: the
 * website's workflow API (`src/app/api/submissions/workflow/`), signed in
 * with the job's short-lived GitHub OIDC token (plan section 3.4). The same
 * token passes Vercel's Trusted Sources check on a protected preview.
 *
 * `localIntakeClient` calls the same functions in-process on the ignored
 * local store, so the commands can be tried without GitHub or Vercel.
 */

export type SubmissionEventInput =
  | { type: "start_processing" }
  | { type: "processing_succeeded" }
  | { type: "fail"; reason: string }
  | { type: "retry" }
  | { type: "approve" }
  | { type: "request_changes"; message: string }
  | { type: "reject"; reason: string }
  | { type: "start_ingest" }
  | { type: "publish"; url: string };

export interface IntakeSubmission {
  status: StatusView;
  record_source: StoredStatus["record_source"];
  payload: Omit<SubmissionPayload, "contact">;
  has_curator_note: boolean;
  photos: WorkflowPhoto[];
  candidates: WorkflowFile[];
}

export interface IntakeClient {
  list(): Promise<{ submissions: ListedSubmission[] }>;
  get(submissionId: string, revision?: number): Promise<IntakeSubmission>;
  event(
    submissionId: string,
    event: SubmissionEventInput,
    revision?: number,
  ): Promise<{ status: StatusView; changed: boolean }>;
  removeOriginals(submissionId: string): Promise<{ removed: number }>;
  rotateKeys(revoke: boolean): Promise<{ active: string; retained: number }>;
  retention(): Promise<{ actions: RetentionAction[] }>;
  /** Marks submissions published whose specimen the live site has. */
  publishDeployed(): Promise<{
    published: { submission_id: string; url: string }[];
  }>;
  pause(
    paused: boolean,
    reason: string,
  ): Promise<{ paused: boolean; reason: string; at: string }>;
  usage(): Promise<{
    bytes: number;
    files: number;
    photos: { bytes: number; files: number };
    paused: { paused: boolean; reason: string; at: string } | null;
  }>;
  /** Writes one of processing's outputs (`workflowUploadAllowed`). */
  upload(
    pathname: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void>;
  download(file: Pick<WorkflowFile, "pathname" | "url">): Promise<Uint8Array>;
}

export class IntakeApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "IntakeApiError";
  }
}

/** A fresh GitHub Actions OIDC token, with GitHub's default audience. */
async function actionsToken(): Promise<string> {
  const given = process.env.INTAKE_WORKFLOW_TOKEN;
  if (given) return given;
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const bearer = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !bearer) {
    throw new Error(
      "No workflow token: run inside GitHub Actions with `permissions: id-token: write`, or use --local.",
    );
  }
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${bearer}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`OIDC token request: ${response.status}`);
  const { value } = (await response.json()) as { value?: string };
  if (!value) throw new Error("OIDC token request returned no token.");
  return value;
}

export function httpIntakeClient(siteUrl: string): IntakeClient {
  const base = new URL(siteUrl);
  // Tokens last minutes; a long cut-out run asks again.
  let cached: { token: string; at: number } | null = null;
  const headers = async () => {
    if (!cached || Date.now() - cached.at > 120_000) {
      cached = { token: await actionsToken(), at: Date.now() };
    }
    return {
      Authorization: `Bearer ${cached.token}`,
      // Vercel's Trusted Sources: lets the token through Deployment
      // Protection on a preview. Production ignores it.
      "x-vercel-trusted-oidc-idp-token": cached.token,
    };
  };
  const call = async <T>(action: string, body: object = {}): Promise<T> => {
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(
        new URL(`/api/submissions/workflow/${action}`, base),
        {
          method: "POST",
          headers: {
            ...(await headers()),
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(60_000),
        },
      );
      if (response.ok) return (await response.json()) as T;
      const text = await response.text();
      // A cold start or a brief outage: try again a few times.
      if (response.status >= 500 && attempt < 4) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 5_000));
        continue;
      }
      let message = text.slice(0, 300);
      try {
        message = (JSON.parse(text) as { message?: string }).message ?? message;
      } catch {
        // Not JSON: a protection or error page.
      }
      throw new IntakeApiError(
        response.status,
        `${action}: ${response.status} ${message}`,
      );
    }
  };
  return {
    list: () => call("list"),
    get: (submission_id, revision) =>
      call("get", { submission_id, ...(revision ? { revision } : {}) }),
    event: (submission_id, event, revision) =>
      call("event", {
        submission_id,
        event,
        ...(revision ? { revision } : {}),
      }),
    removeOriginals: (submission_id) =>
      call("remove-originals", { submission_id }),
    rotateKeys: (revoke) => call("rotate-keys", { revoke }),
    retention: () => call("retention"),
    publishDeployed: () => call("publish-deployed"),
    pause: (paused, reason) => call("pause", { paused, reason }),
    usage: () => call("usage"),
    async upload(pathname, bytes, contentType) {
      const { uploadPresigned } = await import("@vercel/blob/client");
      await uploadPresigned(
        pathname,
        new Blob([bytes as Uint8Array<ArrayBuffer>], { type: contentType }),
        {
          access: "private",
          handleUploadUrl: new URL(
            "/api/submissions/workflow/upload",
            base,
          ).toString(),
          headers: await headers(),
          contentType,
        },
      );
    },
    async download(file) {
      if (!file.url) throw new Error(`${file.pathname} has no download link.`);
      const response = await fetch(file.url, {
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        throw new Error(`Downloading ${file.pathname}: ${response.status}`);
      }
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

/**
 * The same operations on the ignored local store (`.staging/intake-local`),
 * in-process, for trying the workflow commands against a local hosted
 * submission.
 */
export async function localIntakeClient(): Promise<IntakeClient> {
  const { intakeDependencies } =
    await import("../../src/server/submissions/runtime");
  const workflow = await import("../../src/server/submissions/workflow");
  const { issueStatusUrl } =
    await import("../../src/server/submissions/intake");
  const { localStorePath } = await import("../../src/server/submissions/store");
  const deps = intakeDependencies();
  if (deps.store.kind !== "local") {
    throw new Error("--local needs the local store: unset BLOB_STORE_ID.");
  }
  const unwrap = <T>(
    action: string,
    outcome:
      { ok: true; value: T } | { ok: false; status: number; message: string },
  ): T => {
    if (outcome.ok) return outcome.value;
    throw new IntakeApiError(
      outcome.status,
      `${action}: ${outcome.status} ${outcome.message}`,
    );
  };
  return {
    list: async () => unwrap("list", await workflow.listSubmissions(deps)),
    get: async (submission_id, revision) =>
      unwrap(
        "get",
        await workflow.getSubmission(deps, { submission_id, revision }),
      ),
    event: async (submission_id, event, revision) =>
      unwrap(
        "event",
        await workflow.workflowEvent(deps, {
          submission_id,
          revision,
          event,
          statusUrl: (id) => issueStatusUrl(deps, id, "http://127.0.0.1:3000"),
        }),
      ),
    removeOriginals: async (submission_id) =>
      unwrap(
        "remove-originals",
        await workflow.removeOriginals(deps, { submission_id }),
      ),
    rotateKeys: async (revoke) =>
      (await import("../../src/server/submissions/keys")).rotateKeys(
        deps.store,
        revoke,
      ),
    retention: async () =>
      unwrap("retention", await workflow.applyRetention(deps)),
    publishDeployed: async () => {
      const { getCollection } = await import("../../src/data/collection");
      return unwrap(
        "publish-deployed",
        await workflow.publishDeployed(
          deps,
          getCollection(),
          "http://127.0.0.1:3000",
        ),
      );
    },
    pause: async (paused, reason) =>
      unwrap("pause", await workflow.setPause(deps, { paused, reason })),
    usage: async () => unwrap("usage", await workflow.storeUsage(deps)),
    async upload(pathname, bytes) {
      if (!workflow.workflowUploadAllowed(pathname)) {
        throw new IntakeApiError(403, `Processing may not write ${pathname}`);
      }
      const file = localStorePath(pathname);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, bytes);
    },
    async download(file) {
      const read = await deps.store.readBytes(file.pathname);
      if (!read) throw new Error(`${file.pathname} is missing.`);
      return read.bytes;
    },
  };
}
