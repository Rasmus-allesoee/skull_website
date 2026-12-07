// @vitest-environment node
import { generateKeyPairSync } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";
import { collectionTaxaFromSources } from "@/domain/submissions/identification";
import { buildReferenceRanges } from "@/domain/submissions/plausibility";
import { evaluateSubmission } from "@/domain/submissions/rules/registry";
import type { RuleContext } from "@/domain/submissions/rules/types";
import type { SubmissionAnswers } from "@/domain/submissions/schema";
import { verifyToken } from "@/domain/submissions/tokens";
import type { TokenKey } from "@/domain/submissions/tokens";

import {
  collectionFoxAnswers,
  termsVersion,
} from "../../../tests/fixtures/submissions/answers";
import {
  loadCountryBorders,
  loadSpecimenSources,
  loadTaxonSources,
  rulesConfig,
} from "../../../tests/fixtures/submissions/repository";
import { readIntakeEnvironment } from "./environment";
import type { IntakeEnvironment } from "./environment";
import { appJwt } from "./github";
import {
  authorizeUpload,
  canonicalJson,
  finishSubmission,
  payloadPath,
  readStatus,
  requestCode,
  startSubmission,
  statusPath,
  verifyCode,
} from "./intake";
import type { IntakeDependencies } from "./intake";
import { newKeyFile, signingKeys, signingKeysPath } from "./keys";
import type { OutgoingMail } from "./mail";
import type { IntakeStore } from "./store";

let context: RuleContext;
beforeAll(() => {
  context = {
    config: rulesConfig,
    today: "2026-12-07",
    taxa: collectionTaxaFromSources(loadTaxonSources(), loadSpecimenSources()),
    ranges: buildReferenceRanges(getCollection()),
    borders: loadCountryBorders(),
  };
});

function memoryStore() {
  const files = new Map<
    string,
    { body: string; size?: number; type?: string }
  >();
  const store: IntakeStore & {
    files: typeof files;
    upload: (pathname: string, size: number, type: string) => void;
  } = {
    kind: "blob",
    files,
    upload: (pathname, size, type) =>
      files.set(pathname, { body: "", size, type }),
    async readJson(pathname) {
      const file = files.get(pathname);
      return file ? JSON.parse(file.body) : null;
    },
    async writeJson(pathname, value, { overwrite }) {
      if (!overwrite && files.has(pathname)) return "exists";
      files.set(pathname, { body: JSON.stringify(value) });
      return "written";
    },
    async stat(pathname) {
      const file = files.get(pathname);
      return file
        ? {
            size: file.size ?? file.body.length,
            contentType: file.type ?? "application/json",
          }
        : null;
    },
  };
  return store;
}

const key: TokenKey = { id: "k1", secret: new Uint8Array(32).fill(9) };
const now = new Date("2026-12-07T12:00:00Z");

function setup(overrides: Partial<IntakeEnvironment> = {}) {
  const store = memoryStore();
  const mail: OutgoingMail[] = [];
  const dispatched: [string, number][] = [];
  const environment: IntakeEnvironment = {
    stage: "production",
    access: "open",
    misconfigured: [],
    curatorEmail: "curator@example.org",
    turnstile: { siteKey: "site", secret: "secret" },
    smtp: { user: "sender@example.org", password: "x" },
    intakeRepository: "owner/intake",
    dispatchApp: null,
    store: "blob",
    ...overrides,
  };
  let clock = now;
  const deps: IntakeDependencies = {
    environment,
    store,
    keys: async () => [key],
    turnstile: {
      verify: async ({ token, action }) => token === `pass-${action}`,
    },
    mailer:
      environment.stage === "production"
        ? { send: async (message) => void mail.push(message) }
        : null,
    dispatcher: {
      dispatch: async (id, revision) => void dispatched.push([id, revision]),
    },
    ruleContext: (today) => ({ ...context, today }),
    today: () => "2026-12-07",
    now: () => clock,
    newSubmissionId: () => "SUB-7K3Q9XM2A4",
  };
  return {
    deps,
    store,
    mail,
    dispatched,
    advance: (ms: number) => (clock = new Date(clock.getTime() + ms)),
  };
}

const codeFrom = (mail: OutgoingMail[]) =>
  /\b(\d{6})\b/.exec(mail.at(-1)!.text)![1]!;

async function verifiedEmail(
  deps: IntakeDependencies,
  mail: OutgoingMail[],
  email = "Jane@Example.org",
) {
  const sent = await requestCode(deps, { email, turnstile: "pass-send-code" });
  if (!sent.ok) throw new Error(sent.message);
  const verified = await verifyCode(deps, {
    challenge: sent.value.challenge,
    code: codeFrom(mail),
  });
  if (!verified.ok) throw new Error(verified.message);
  return verified.value.email_token;
}

/** The fox answers with every warning acknowledged, as the form sends them. */
function submission(answers: SubmissionAnswers = collectionFoxAnswers()) {
  const evaluation = evaluateSubmission(
    {
      answers,
      mode: "hosted",
      termsVersion,
      contactEmail: "jane@example.org",
    },
    context,
  );
  expect(evaluation.blocking).toEqual([]);
  return {
    answers,
    acknowledgements: evaluation.unacknowledged.map(({ rule, field }) => ({
      rule,
      ...(field ? { field } : {}),
    })),
    terms_version: termsVersion,
  };
}

describe("email codes", () => {
  it("sends a code, verifies it, and returns a verified-email token", async () => {
    const { deps, mail } = setup();
    const sent = await requestCode(deps, {
      email: " Jane@Example.org ",
      turnstile: "pass-send-code",
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(sent.value.code).toBeUndefined();
    expect(mail).toHaveLength(1);
    expect(mail[0]!.to).toBe("jane@example.org");
    expect(mail[0]!.subject).toMatch(/^\d{6} is your Skull Collection code$/);

    const wrong = await verifyCode(deps, {
      challenge: sent.value.challenge,
      code: codeFrom(mail) === "000000" ? "111111" : "000000",
    });
    expect(wrong).toMatchObject({ ok: false, error: "wrong-code" });

    const verified = await verifyCode(deps, {
      challenge: sent.value.challenge,
      code: ` ${codeFrom(mail).slice(0, 3)} ${codeFrom(mail).slice(3)} `,
    });
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.value.email).toBe("jane@example.org");
    expect(
      await verifyToken(verified.value.email_token, [key], "email", now),
    ).toMatchObject({ email: "jane@example.org" });
  });

  it("refuses a failed bot check, a bad address and an expired code", async () => {
    const { deps, mail, advance } = setup();
    expect(
      await requestCode(deps, { email: "jane@example.org", turnstile: "nope" }),
    ).toMatchObject({ ok: false, error: "bot-check" });
    expect(
      await requestCode(deps, { email: "jane", turnstile: "pass-send-code" }),
    ).toMatchObject({ ok: false, error: "invalid" });
    const sent = await requestCode(deps, {
      email: "jane@example.org",
      turnstile: "pass-send-code",
    });
    if (!sent.ok) throw new Error(sent.message);
    advance(11 * 60_000);
    expect(
      await verifyCode(deps, {
        challenge: sent.value.challenge,
        code: codeFrom(mail),
      }),
    ).toMatchObject({ ok: false, error: "expired" });
  });

  it("shows the code on the page outside production", async () => {
    const { deps } = setup({ stage: "preview" });
    const sent = await requestCode(deps, {
      email: "jane@example.org",
      turnstile: "pass-send-code",
    });
    expect(sent.ok && sent.value.code).toMatch(/^\d{6}$/);
  });

  it("admits only the curator in the private beta, and nobody when closed", async () => {
    const owner = setup({ access: "owner" });
    expect(
      await requestCode(owner.deps, {
        email: "jane@example.org",
        turnstile: "pass-send-code",
      }),
    ).toMatchObject({ ok: false, error: "not-allowed" });
    expect(
      (
        await requestCode(owner.deps, {
          email: "Curator@example.org",
          turnstile: "pass-send-code",
        })
      ).ok,
    ).toBe(true);
    const closed = setup({ access: "closed" });
    expect(
      await requestCode(closed.deps, {
        email: "curator@example.org",
        turnstile: "pass-send-code",
      }),
    ).toMatchObject({ ok: false, status: 503, error: "closed" });
  });
});

describe("a submission from start to status", () => {
  it("checks, uploads, stores, emails a receipt and dispatches", async () => {
    const { deps, store, mail, dispatched } = setup();
    const emailToken = await verifiedEmail(deps, mail);

    const started = await startSubmission(deps, {
      email_token: emailToken,
      turnstile: "pass-submit",
      submission: { ...submission(), curator_note: "Found with a friend." },
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const { payload, upload_token, uploads } = started.value;
    expect(payload).toMatchObject({
      submission_id: "SUB-7K3Q9XM2A4",
      revision: 1,
      mode: "hosted",
      submitted_on: "2026-12-07",
      terms_version: termsVersion,
      contact: {
        email: "jane@example.org",
        curator_note: "Found with a friend.",
      },
    });
    expect(payload.answers.photos?.lateral?.file).toBe(
      "submissions/SUB-7K3Q9XM2A4/r1/photos/lateral.png",
    );
    expect(uploads.map((entry) => entry.view)).toEqual([
      "lateral",
      "frontal",
      "dorsal",
      "mandible-dorsal",
    ]);

    // Upload links are for declared photos only.
    expect(
      await authorizeUpload(deps, {
        upload_token,
        pathname: uploads[0]!.pathname,
      }),
    ).toMatchObject({ ok: true, value: { bytes: uploads[0]!.bytes } });
    expect(
      await authorizeUpload(deps, {
        upload_token,
        pathname: "submissions/SUB-7K3Q9XM2A4/r1/photos/ventral.png",
      }),
    ).toMatchObject({ ok: false, status: 403 });

    // Finishing before every photo arrived names the missing ones.
    store.upload(uploads[0]!.pathname, uploads[0]!.bytes, "image/png");
    const early = await finishSubmission(deps, {
      upload_token,
      payload,
      origin: "https://example.org",
    });
    expect(early).toMatchObject({
      ok: false,
      error: "upload-missing",
      views: ["frontal", "dorsal", "mandible-dorsal"],
    });

    for (const upload of uploads) {
      store.upload(upload.pathname, upload.bytes, upload.media_type);
    }
    // A payload changed after the check is refused.
    const tampered = structuredClone(payload);
    tampered.answers.credit!.name = "Someone else";
    expect(
      await finishSubmission(deps, {
        upload_token,
        payload: tampered,
        origin: "https://example.org",
      }),
    ).toMatchObject({ ok: false, error: "changed" });

    // The browser echoes the payload as JSON, in any key order.
    const echoed = JSON.parse(JSON.stringify(payload));
    const finished = await finishSubmission(deps, {
      upload_token,
      payload: echoed,
      origin: "https://example.org",
    });
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;
    expect(finished.value.status_url).toBe(
      `https://example.org/contribute/status#${finished.value.status_token}`,
    );
    expect(await store.readJson(payloadPath("SUB-7K3Q9XM2A4", 1))).toEqual(
      JSON.parse(JSON.stringify(payload)),
    );
    expect(await store.readJson(statusPath("SUB-7K3Q9XM2A4"))).toMatchObject({
      state: "received",
      record_source: "community",
    });
    expect(mail.at(-1)).toMatchObject({
      to: "jane@example.org",
      subject: "We received your skull (SUB-7K3Q9XM2A4)",
    });
    expect(mail.at(-1)!.text).toContain(finished.value.status_url);
    expect(dispatched).toEqual([["SUB-7K3Q9XM2A4", 1]]);

    // A retried finish is answered the same way and changes nothing.
    const again = await finishSubmission(deps, {
      upload_token,
      payload: echoed,
      origin: "https://example.org",
    });
    expect(again.ok).toBe(true);
    expect(dispatched).toHaveLength(1);

    const status = await readStatus(deps, {
      status_token: finished.value.status_token,
    });
    expect(status).toMatchObject({
      ok: true,
      value: {
        submission_id: "SUB-7K3Q9XM2A4",
        state: "received",
        label: "Received",
      },
    });
    expect(
      await readStatus(deps, {
        status_token: `${finished.value.status_token}x`,
      }),
    ).toMatchObject({ ok: false, error: "not-found" });
  });

  it("marks the curator's own submissions as the collection's", async () => {
    const { deps, store, mail } = setup();
    const emailToken = await verifiedEmail(deps, mail, "curator@example.org");
    const started = await startSubmission(deps, {
      email_token: emailToken,
      turnstile: "pass-submit",
      submission: submission(),
    });
    if (!started.ok) throw new Error(started.message);
    for (const upload of started.value.uploads) {
      store.upload(upload.pathname, upload.bytes, upload.media_type);
    }
    await finishSubmission(deps, {
      upload_token: started.value.upload_token,
      payload: started.value.payload,
      origin: "https://example.org",
    });
    expect(await store.readJson(statusPath("SUB-7K3Q9XM2A4"))).toMatchObject({
      record_source: "collection",
    });
  });

  it("refuses without a verified email, a bot check or acknowledged warnings, and on blocking problems", async () => {
    const { deps, mail } = setup();
    const emailToken = await verifiedEmail(deps, mail);
    const valid = submission();
    expect(
      await startSubmission(deps, {
        email_token: "v1.k1.x.y",
        turnstile: "pass-submit",
        submission: valid,
      }),
    ).toMatchObject({ ok: false, status: 401, error: "verify-email" });
    expect(
      await startSubmission(deps, {
        email_token: emailToken,
        turnstile: "pass-send-code",
        submission: valid,
      }),
    ).toMatchObject({ ok: false, error: "bot-check" });

    const blocked = submission();
    blocked.answers.consents = {
      ...blocked.answers.consents,
      not_human: false,
    };
    const refused = await startSubmission(deps, {
      email_token: emailToken,
      turnstile: "pass-submit",
      submission: blocked,
    });
    expect(refused).toMatchObject({ ok: false, status: 422, error: "blocked" });
    expect(!refused.ok && refused.findings?.length).toBeGreaterThan(0);

    if (valid.acknowledgements.length > 0) {
      expect(
        await startSubmission(deps, {
          email_token: emailToken,
          turnstile: "pass-submit",
          submission: { ...valid, acknowledgements: [] },
        }),
      ).toMatchObject({ ok: false, error: "blocked" });
    }

    expect(
      await startSubmission(deps, {
        email_token: emailToken,
        turnstile: "pass-submit",
        submission: { ...valid, contact: { email: "x@example.org" } },
      }),
    ).toMatchObject({ ok: false, error: "invalid" });
  });
});

describe("configuration and helpers", () => {
  it("closes production intake when a secret is missing", () => {
    const environment = readIntakeEnvironment({
      VERCEL_ENV: "production",
      SUBMISSIONS_OPEN: "open",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
      TURNSTILE_SECRET_KEY: "secret",
      SMTP_USER: "sender@example.org",
      SMTP_PASSWORD: "abcd efgh ijkl mnop",
      INTAKE_REPOSITORY: "owner/intake",
      INTAKE_DISPATCH_APP_ID: "1",
      BLOB_STORE_ID: "store_1",
    });
    expect(environment.access).toBe("closed");
    expect(environment.misconfigured).toEqual([
      "INTAKE_DISPATCH_APP_KEY is not set",
    ]);
    expect(environment.smtp?.password).toBe("abcdefghijklmnop");
  });

  it("uses test keys and the local store outside Vercel, and stays closed by default", () => {
    const local = readIntakeEnvironment({});
    expect(local).toMatchObject({
      stage: "local",
      access: "closed",
      store: "local",
      turnstile: { siteKey: "1x00000000000000000000AA" },
      smtp: null,
    });
    expect(readIntakeEnvironment({ SUBMISSIONS_OPEN: "open" }).access).toBe(
      "open",
    );
    expect(readIntakeEnvironment({ SUBMISSIONS_OPEN: "yes" }).access).toBe(
      "closed",
    );
    expect(
      readIntakeEnvironment({ VERCEL_ENV: "preview", SUBMISSIONS_OPEN: "open" })
        .access,
    ).toBe("closed");
  });

  it("hashes payloads independently of key order", () => {
    expect(
      canonicalJson({ b: 1, a: { d: [2, { f: 1, e: 0 }], c: undefined } }),
    ).toBe('{"a":{"d":[2,{"e":0,"f":1}]},"b":1}');
  });

  it("creates the signing key once and keeps it", async () => {
    const store = memoryStore();
    const first = await signingKeys(store, () => now);
    expect(first).toHaveLength(1);
    expect(first[0]!.secret).toHaveLength(32);
    const stored = await store.readJson(signingKeysPath);
    // Another instance reads the same key instead of making its own.
    const other = memoryStore();
    other.files.set(signingKeysPath, { body: JSON.stringify(stored) });
    expect((await signingKeys(other))[0]!.secret).toEqual(first[0]!.secret);
    expect(newKeyFile(now).keys[0]!.secret).not.toBe(
      (stored as ReturnType<typeof newKeyFile>).keys[0]!.secret,
    );
  });

  it("signs GitHub App JWTs with RS256", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const jwt = appJwt(
      "6100762",
      privateKey.export({ type: "pkcs1", format: "pem" }).toString(),
      now,
    );
    const [header, claims, signature] = jwt.split(".") as [
      string,
      string,
      string,
    ];
    const decode = (part: string) =>
      JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decode(claims)).toEqual({
      iss: "6100762",
      iat: Math.floor(now.getTime() / 1000) - 60,
      exp: Math.floor(now.getTime() / 1000) + 540,
    });
    const { createVerify } = await import("node:crypto");
    expect(
      createVerify("RSA-SHA256")
        .update(`${header}.${claims}`)
        .verify(publicKey, Buffer.from(signature, "base64url")),
    ).toBe(true);
  });
});
