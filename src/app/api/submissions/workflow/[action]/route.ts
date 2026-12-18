import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned } from "@vercel/blob/client";
import type { HandleUploadPresignedBody } from "@vercel/blob/client";

import { siteConfig } from "@/config/site";
import { getCollection } from "@/data/collection";
import { rotateKeys } from "@/server/submissions/keys";
import { issueStatusUrl } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  noStore,
  readJsonRequest,
  siteOrigin,
} from "@/server/submissions/runtime";
import {
  applyRetention,
  getSubmission,
  listSubmissions,
  maximumWorkflowUploadBytes,
  publishDeployed,
  removeOriginals,
  setPause,
  storeUsage,
  workflowEvent,
  workflowUploadAllowed,
} from "@/server/submissions/workflow";
import type { WorkflowOutcome } from "@/server/submissions/workflow";
import {
  bearerToken,
  verifyWorkflowToken,
} from "@/server/submissions/workflowAuth";

/**
 * The workflow API: only the intake repository's own workflows, on its
 * default branch, proven by GitHub's OIDC token (`workflowAuth.ts`). They
 * call it from GitHub Actions, so there is no browser and no same-site
 * check; the token is the only key.
 */

const refuse = (status: number, message: string) =>
  Response.json({ error: "refused", message }, { status, headers: noStore });

const respond = <T>(outcome: WorkflowOutcome<T>) =>
  outcome.ok
    ? Response.json(outcome.value, { headers: noStore })
    : refuse(outcome.status, outcome.message);

const types: Record<string, string> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  json: "application/json",
};

export function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  return guarded(async () => {
    const deps = intakeDependencies();
    const repository = deps.environment.intakeRepository;
    if (!repository) return refuse(503, "No intake repository is configured.");
    const { action } = await context.params;
    const identity = await verifyWorkflowToken(bearerToken(request), {
      repository,
      ...(action === "rotate-keys" || action === "pause"
        ? { workflowFile: "maintenance.yml" }
        : {}),
    });
    if (!identity) return refuse(401, "A valid workflow token is required.");

    const read = await readJsonRequest(request, { sameSiteOnly: false });
    if ("response" in read) return read.response;
    const body = read.body;

    switch (action) {
      case "list":
        return respond(await listSubmissions(deps));
      case "get":
        return respond(
          await getSubmission(deps, {
            submission_id: body.submission_id,
            revision: body.revision,
          }),
        );
      case "event": {
        const origin = siteOrigin(request);
        return respond(
          await workflowEvent(deps, {
            submission_id: body.submission_id,
            revision: body.revision,
            event: body.event,
            statusUrl: (id) => issueStatusUrl(deps, id, origin),
          }),
        );
      }
      case "remove-originals":
        return respond(
          await removeOriginals(deps, { submission_id: body.submission_id }),
        );
      case "retention":
        return respond(await applyRetention(deps));
      case "publish-deployed":
        return respond(
          await publishDeployed(deps, getCollection(), siteConfig.url),
        );
      case "rotate-keys":
        if (typeof body.revoke !== "boolean")
          return refuse(400, "Choose whether to revoke old keys.");
        return Response.json(await rotateKeys(deps.store, body.revoke), {
          headers: noStore,
        });
      case "pause":
        return respond(
          await setPause(deps, { paused: body.paused, reason: body.reason }),
        );
      case "usage":
        return respond(await storeUsage(deps));
      case "upload": {
        if (deps.store.kind !== "blob") {
          return refuse(404, "Uploads go to the local store.");
        }
        const result = await handleUploadPresigned({
          body: body as unknown as HandleUploadPresignedBody,
          request,
          getSignedToken: async (pathname) => {
            if (!workflowUploadAllowed(pathname)) {
              throw new Error(`Processing may not write ${pathname}`);
            }
            const type = types[pathname.split(".").pop() ?? ""]!;
            const constraints = {
              allowedContentTypes: [type],
              maximumSizeInBytes: maximumWorkflowUploadBytes,
            };
            return {
              token: await issueSignedToken({
                pathname,
                operations: ["put"],
                ...constraints,
                validUntil: Date.now() + 3_600_000,
              }),
              urlOptions: {
                ...constraints,
                addRandomSuffix: false,
                allowOverwrite: true,
              },
            };
          },
        });
        return Response.json(result, { headers: noStore });
      }
      default:
        return refuse(404, `Unknown action ${action}.`);
    }
  });
}
