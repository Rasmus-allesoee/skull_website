import { siteConfig } from "@/config/site";
import { getCollection } from "@/data/collection";
import {
  guarded,
  intakeDependencies,
  noStore,
} from "@/server/submissions/runtime";
import { publishDeployed } from "@/server/submissions/workflow";
import {
  bearerToken,
  verifyWorkflowToken,
} from "@/server/submissions/workflowAuth";

/**
 * Called by the public repository's `published.yml` when Vercel reports a
 * production deployment (plan section 8.3, step 7). Only that workflow, on
 * the default branch, may call it, and it publishes only submissions whose
 * specimen this deployment contains. Public Actions minutes are free, so
 * nothing waits for a deployment in the private repository.
 */
export function POST(request: Request) {
  return guarded(async () => {
    const deps = intakeDependencies();
    const repository = deps.environment.publicRepository;
    const identity =
      repository &&
      (await verifyWorkflowToken(bearerToken(request), {
        repository,
        workflowFile: "published.yml",
      }));
    if (!identity) {
      return Response.json(
        { error: "refused", message: "A valid workflow token is required." },
        { status: 401, headers: noStore },
      );
    }
    const outcome = await publishDeployed(
      deps,
      getCollection(),
      siteConfig.url,
    );
    return outcome.ok
      ? Response.json(outcome.value, { headers: noStore })
      : Response.json(
          { error: "refused", message: outcome.message },
          { status: outcome.status, headers: noStore },
        );
  });
}
