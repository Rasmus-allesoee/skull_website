import { createPrivateKey, createSign } from "node:crypto";

import { encodeBase64Url } from "@/domain/submissions/tokens";

/**
 * Starts processing in the private review repository (plan section 3.2)
 * with the dispatch GitHub App, whose only permission is Contents on the two
 * intake repositories. The website sends a submission ID and revision,
 * nothing else; the workflow fetches the rest from the store.
 */

/**
 * `submission-received` starts processing of a revision;
 * `submission-withdrawn` closes the review and deletes the files.
 */
export type DispatchEvent = "submission-received" | "submission-withdrawn";

export interface Dispatcher {
  dispatch(
    event: DispatchEvent,
    submissionId: string,
    revision: number,
  ): Promise<void>;
}

const api = "https://api.github.com";
const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "skull-collection-intake",
};

/** An app JWT: RS256, issued a minute early for clock skew, valid 9 minutes. */
export function appJwt(
  appId: string,
  privateKeyPem: string,
  now: Date,
): string {
  const issued = Math.floor(now.getTime() / 1000) - 60;
  const encode = (value: object) =>
    encodeBase64Url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iat: issued,
    exp: issued + 600,
    iss: appId,
  })}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(createPrivateKey(privateKeyPem));
  return `${unsigned}.${encodeBase64Url(new Uint8Array(signature))}`;
}

export function createGitHubDispatcher(
  app: { id: string; privateKey: string },
  repository: string,
  fetchImpl: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Dispatcher {
  let cached: { token: string; expires: number } | null = null;

  const request = async (
    path: string,
    init: RequestInit & { token: string; scheme: "Bearer" | "token" },
  ) => {
    const response = await fetchImpl(`${api}${path}`, {
      ...init,
      headers: {
        ...headers,
        Authorization: `${init.scheme} ${init.token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(
        `GitHub ${init.method ?? "GET"} ${path}: ${response.status}`,
      );
    }
    return response;
  };

  const installationToken = async () => {
    if (cached && cached.expires > now().getTime() + 60_000)
      return cached.token;
    const jwt = appJwt(app.id, app.privateKey, now());
    const installation = (await (
      await request(`/repos/${repository}/installation`, {
        token: jwt,
        scheme: "Bearer",
      })
    ).json()) as { id: number };
    const issued = (await (
      await request(`/app/installations/${installation.id}/access_tokens`, {
        method: "POST",
        token: jwt,
        scheme: "Bearer",
        // Narrowed to the one repository and the one permission it needs.
        body: JSON.stringify({
          repositories: [repository.split("/")[1]],
          permissions: { contents: "write" },
        }),
      })
    ).json()) as { token: string; expires_at: string };
    cached = { token: issued.token, expires: Date.parse(issued.expires_at) };
    return issued.token;
  };

  return {
    async dispatch(event, submissionId, revision) {
      await request(`/repos/${repository}/dispatches`, {
        method: "POST",
        token: await installationToken(),
        scheme: "token",
        body: JSON.stringify({
          event_type: event,
          client_payload: { submission_id: submissionId, revision },
        }),
      });
    },
  };
}
