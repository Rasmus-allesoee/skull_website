import { resolveSiteUrl } from "@/config/site";

import { latestToday, serverRuleContext } from "./context";
import { readIntakeEnvironment } from "./environment";
import { createGitHubDispatcher } from "./github";
import type { IntakeDependencies, Outcome } from "./intake";
import { signingKeys } from "./keys";
import { createGmailMailer } from "./mail";
import { createBlobStore, createLocalStore } from "./store";
import { createTurnstileVerifier } from "./turnstile";

/**
 * Builds intake's dependencies from the deployment's environment, once per
 * instance, and gives route handlers a few shared HTTP helpers.
 */

let dependencies: IntakeDependencies | null = null;

export function intakeDependencies(): IntakeDependencies {
  if (dependencies) return dependencies;
  const environment = readIntakeEnvironment();
  if (environment.misconfigured.length > 0) {
    console.error(
      `Hosted intake is closed: ${environment.misconfigured.join("; ")}`,
    );
  }
  const store =
    environment.store === "blob" ? createBlobStore() : createLocalStore();
  dependencies = {
    environment,
    store,
    keys: () => signingKeys(store),
    turnstile: createTurnstileVerifier(environment.turnstile.secret),
    mailer: environment.smtp ? createGmailMailer(environment.smtp) : null,
    dispatcher:
      environment.dispatchApp && environment.intakeRepository
        ? createGitHubDispatcher(
            environment.dispatchApp,
            environment.intakeRepository,
          )
        : null,
    ruleContext: serverRuleContext,
    today: latestToday,
    now: () => new Date(),
    log: (message, error) =>
      console.error(
        message,
        error instanceof Error ? error.message : (error ?? ""),
      ),
  };
  return dependencies;
}

const noStore = { "Cache-Control": "no-store" };
const maximumBodyBytes = 1024 * 1024;

/**
 * The JSON body of a same-origin request, or a response refusing it. The
 * intake API accepts only JSON from its own pages (plan section 10.3).
 */
export async function readJsonRequest(
  request: Request,
  { sameSiteOnly = true }: { sameSiteOnly?: boolean } = {},
): Promise<{ body: Record<string, unknown> } | { response: Response }> {
  if (sameSiteOnly && !isSameSite(request)) {
    return {
      response: errorResponse(403, "This request came from another site."),
    };
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return { response: errorResponse(415, "Send JSON.") };
  }
  const text = await request.text();
  if (text.length > maximumBodyBytes) {
    return { response: errorResponse(413, "The request is too large.") };
  }
  try {
    const body = JSON.parse(text) as unknown;
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("not an object");
    }
    return { body: body as Record<string, unknown> };
  } catch {
    return { response: errorResponse(400, "The request is not valid JSON.") };
  }
}

/**
 * Whether a request comes from this site's own pages: a browser's `Origin`
 * must name the host the request was sent to. Requests without an `Origin`
 * (not from a browser page) are left to the JSON and token checks.
 */
export function isSameSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  return [
    request.headers.get("x-forwarded-host"),
    request.headers.get("host"),
    new URL(request.url).host,
  ].includes(host);
}

/**
 * The site's own origin, for links in emails. Production always uses its
 * configured address, so no request header can point a link elsewhere; a
 * preview or local server uses the origin the browser used.
 */
export function siteOrigin(
  request: Request,
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  if (env.VERCEL_ENV === "production") return resolveSiteUrl(env);
  const origin = request.headers.get("origin");
  return origin && isSameSite(request) ? origin : new URL(request.url).origin;
}

export function remoteIp(request: Request): string | undefined {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    undefined
  );
}

function errorResponse(status: number, message: string) {
  return Response.json(
    { error: "invalid", message },
    { status, headers: noStore },
  );
}

export function outcomeResponse<T>(outcome: Outcome<T>): Response {
  if (outcome.ok) return Response.json(outcome.value, { headers: noStore });
  const { status, ...body } = outcome;
  delete (body as { ok?: boolean }).ok;
  return Response.json(body, { status, headers: noStore });
}

/** Runs a handler and answers an unexpected failure without details. */
export async function guarded(handler: () => Promise<Response>) {
  try {
    return await handler();
  } catch (error) {
    console.error(
      "Hosted intake failed",
      error instanceof Error ? (error.stack ?? error.message) : error,
    );
    return Response.json(
      {
        error: "unavailable",
        message:
          "Something went wrong on our side. Your draft is safe in this browser; please try again later.",
      },
      { status: 503, headers: noStore },
    );
  }
}

export { noStore };
