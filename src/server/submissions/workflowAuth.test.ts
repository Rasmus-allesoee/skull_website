// @vitest-environment node
import { generateKeyPairSync, sign } from "node:crypto";

import { describe, expect, it } from "vitest";

import { encodeBase64Url } from "@/domain/submissions/tokens";

import { githubActionsIssuer, verifyWorkflowToken } from "./workflowAuth";

/** A stand-in for GitHub's signing key and its JWKS endpoint. */
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const kid = "test-key";
const jwks = { keys: [{ ...publicKey.export({ format: "jwk" }), kid }] };
const fetchJwks = (async () =>
  new Response(JSON.stringify(jwks))) as unknown as typeof fetch;

const now = Date.parse("2026-12-07T12:00:00Z");
const repository = "Owner/intake";

function token(
  overrides: Record<string, unknown> = {},
  header: Record<string, unknown> = {},
) {
  const encode = (value: object) =>
    encodeBase64Url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = `${encode({ alg: "RS256", typ: "JWT", kid, ...header })}.${encode(
    {
      iss: githubActionsIssuer,
      aud: "https://github.com/Owner",
      exp: now / 1000 + 300,
      nbf: now / 1000 - 10,
      repository,
      ref: "refs/heads/main",
      job_workflow_ref: `${repository}/.github/workflows/prepare.yml@refs/heads/main`,
      workflow: "prepare",
      run_id: "42",
      ...overrides,
    },
  )}`;
  const signature = sign(
    "RSA-SHA256",
    new TextEncoder().encode(unsigned),
    privateKey,
  );
  return `${unsigned}.${encodeBase64Url(new Uint8Array(signature))}`;
}

const check = (value: string | null) =>
  verifyWorkflowToken(value, { repository }, { now, fetchImpl: fetchJwks });

describe("workflow tokens", () => {
  it("accept a job of the intake repository's default branch", async () => {
    expect(await check(token())).toEqual({
      repository,
      workflow: "prepare",
      runId: "42",
    });
  });

  it("refuse other repositories, branches, audiences, issuers and expired tokens", async () => {
    for (const overrides of [
      { repository: "Owner/other" },
      { ref: "refs/heads/feature" },
      { ref: "refs/pull/3/merge" },
      {
        job_workflow_ref: "Owner/other/.github/workflows/x.yml@refs/heads/main",
      },
      {
        job_workflow_ref: `${repository}/.github/workflows/prepare.yml@refs/pull/3/merge`,
      },
      { aud: "https://github.com/Someone" },
      { iss: "https://example.org" },
      { exp: now / 1000 - 1 },
    ]) {
      expect(await check(token(overrides))).toBeNull();
    }
  });

  it("can accept one workflow file only", async () => {
    const published = (value: string) =>
      verifyWorkflowToken(
        value,
        { repository, workflowFile: "published.yml" },
        { now, fetchImpl: fetchJwks },
      );
    expect(
      await published(
        token({
          job_workflow_ref: `${repository}/.github/workflows/published.yml@refs/heads/main`,
        }),
      ),
    ).not.toBeNull();
    for (const workflow of [
      "prepare.yml",
      "published.yml.bak",
      "x/published.yml",
    ]) {
      expect(
        await published(
          token({
            job_workflow_ref: `${repository}/.github/workflows/${workflow}@refs/heads/main`,
          }),
        ),
      ).toBeNull();
    }
  });

  it("refuse a forged signature, another algorithm and garbage", async () => {
    const forged = token().replace(/\.[^.]+$/, ".AAAA");
    expect(await check(forged)).toBeNull();
    expect(await check(token({}, { alg: "HS256" }))).toBeNull();
    expect(await check(token({}, { kid: "unknown" }))).toBeNull();
    expect(await check("a.b.c")).toBeNull();
    expect(await check(null)).toBeNull();
  });
});
