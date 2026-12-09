import { createPublicKey, verify } from "node:crypto";
import type { JsonWebKey } from "node:crypto";

import { decodeBase64Url } from "@/domain/submissions/tokens";

/**
 * Who may call the workflow API (plan section 3.4): a GitHub Actions job in
 * the intake repository, on its default branch, proven by the short-lived
 * OIDC token GitHub issues to that job. No secret is shared: the website
 * checks GitHub's signature against GitHub's published keys.
 *
 * The audience is GitHub's default for `core.getIDToken()`,
 * `https://github.com/<owner>`, which Vercel's Trusted Sources also expects,
 * so one token passes a protected preview and authenticates here.
 */

export const githubActionsIssuer =
  "https://token.actions.githubusercontent.com";
const jwksUrl = `${githubActionsIssuer}/.well-known/jwks`;

export interface WorkflowIdentity {
  repository: string;
  workflow: string;
  runId: string;
}

type Jwks = { keys: (JsonWebKey & { kid?: string })[] };

let cachedKeys: { keys: Jwks; at: number } | null = null;

async function githubKeys(fetchImpl: typeof fetch, now: number, kid: string) {
  const fresh = cachedKeys && now - cachedKeys.at < 3_600_000;
  if (fresh && cachedKeys!.keys.keys.some((key) => key.kid === kid)) {
    return cachedKeys!.keys;
  }
  const response = await fetchImpl(jwksUrl, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`GitHub JWKS: ${response.status}`);
  const keys = (await response.json()) as Jwks;
  cachedKeys = { keys, at: now };
  return keys;
}

const bytes = (segment: string) => {
  const decoded = decodeBase64Url(segment);
  if (!decoded) throw new Error("Not base64url");
  return decoded;
};

const parse = (segment: string) =>
  JSON.parse(new TextDecoder().decode(bytes(segment))) as Record<
    string,
    unknown
  >;

/**
 * The verified identity of a workflow token, or null. Every check must
 * pass: GitHub's RS256 signature, issuer, audience, expiry, the intake
 * repository, its default branch, and a workflow file in that repository.
 */
export async function verifyWorkflowToken(
  token: string | null,
  expected: {
    repository: string;
    /** One workflow file only, such as `published.yml`. */
    workflowFile?: string;
  },
  options: { now?: number; fetchImpl?: typeof fetch } = {},
): Promise<WorkflowIdentity | null> {
  if (!token || token.length > 8192) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerPart, claimsPart, signaturePart] = parts as [
    string,
    string,
    string,
  ];
  const now = options.now ?? Date.now();
  try {
    const header = parse(headerPart);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
    const keys = await githubKeys(options.fetchImpl ?? fetch, now, header.kid);
    const jwk = keys.keys.find((key) => key.kid === header.kid);
    if (!jwk) return null;
    const valid = verify(
      "RSA-SHA256",
      new TextEncoder().encode(`${headerPart}.${claimsPart}`),
      createPublicKey({ key: jwk, format: "jwk" }),
      bytes(signaturePart),
    );
    if (!valid) return null;

    const claims = parse(claimsPart);
    const seconds = Math.floor(now / 1000);
    const [owner] = expected.repository.split("/");
    const workflowRef = String(claims.job_workflow_ref ?? "");
    if (
      claims.iss !== githubActionsIssuer ||
      claims.aud !== `https://github.com/${owner}` ||
      typeof claims.exp !== "number" ||
      claims.exp < seconds ||
      (typeof claims.nbf === "number" && claims.nbf > seconds + 60) ||
      claims.repository !== expected.repository ||
      claims.ref !== "refs/heads/main" ||
      !workflowRef.startsWith(
        `${expected.repository}/.github/workflows/${expected.workflowFile ?? ""}`,
      ) ||
      !workflowRef.endsWith("@refs/heads/main") ||
      (expected.workflowFile !== undefined &&
        workflowRef !==
          `${expected.repository}/.github/workflows/${expected.workflowFile}@refs/heads/main`)
    ) {
      return null;
    }
    return {
      repository: expected.repository,
      workflow: String(claims.workflow ?? ""),
      runId: String(claims.run_id ?? ""),
    };
  } catch {
    return null;
  }
}

/** The workflow token from `Authorization: Bearer …`. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1]! : null;
}
