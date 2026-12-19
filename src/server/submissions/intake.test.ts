// @vitest-environment node
import { generateKeyPairSync } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";
import { collectionTaxaFromSources } from "@/domain/submissions/identification";
import { buildReferenceRanges } from "@/domain/submissions/plausibility";
import { evaluateSubmission } from "@/domain/submissions/rules/registry";
import type { RuleContext } from "@/domain/submissions/rules/types";
import type {
  SubmissionAnswers,
  SubmissionPayload,
} from "@/domain/submissions/schema";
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
import { createTurnstileVerifier } from "./turnstile";
import type { IntakeEnvironment } from "./environment";
import { appJwt } from "./github";
import {
  applyEvent,
  availability,
  authorizeUpload,
  canonicalJson,
  finishSubmission,
  loadRevision,
  payloadPath,
  readStatus,
  requestCode,
  startSubmission,
  statusPath,
  updateStatus,
  verifyCode,
  withdrawSubmission,
} from "./intake";
import type { IntakeDependencies } from "./intake";
import { newKeyFile, rotateKeys, signingKeys, signingKeysPath } from "./keys";
import type { OutgoingMail } from "./mail";
import { createMemoryStore } from "./store";
import {
  applyRetention,
  getSubmission,
  listSubmissions,
  publishDeployed,
  removeOriginals,
  setPause,
  storeUsage,
  workflowEvent,
  workflowUploadAllowed,
} from "./workflow";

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

const memoryStore = createMemoryStore;

const key: TokenKey = { id: "k1", secret: new Uint8Array(32).fill(9) };
const now = new Date("2026-12-07T12:00:00Z");

function setup(overrides: Partial<IntakeEnvironment> = {}) {
  let clock = now;
  const store = memoryStore(() => clock);
  const mail: OutgoingMail[] = [];
  const dispatched: [string, string, number][] = [];
  const environment: IntakeEnvironment = {
    stage: "production",
    access: "open",
    misconfigured: [],
    curatorEmail: "curator@example.org",
    turnstile: { siteKey: "site", secret: "secret" },
    smtp: { user: "sender@example.org", password: "x" },
    intakeRepository: "owner/intake",
    publicRepository: "owner/website",
    dispatchApp: null,
    store: "blob",
    ...overrides,
  };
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
      dispatch: async (event, id, revision) =>
        void dispatched.push([event, id, revision]),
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
    store.put(uploads[0]!.pathname, uploads[0]!.bytes, "image/png");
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
      store.put(upload.pathname, upload.bytes, upload.media_type);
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
    expect(mail.at(-2)).toMatchObject({
      to: "jane@example.org",
      subject: "We received your skull (SUB-7K3Q9XM2A4)",
    });
    expect(mail.at(-2)!.text).toContain(finished.value.status_url);
    // The private note reaches the curator by email, never the review repository.
    expect(mail.at(-1)).toMatchObject({
      to: "curator@example.org",
      subject: "Private note with SUB-7K3Q9XM2A4 (revision 1)",
    });
    expect(mail.at(-1)!.text).toContain("Found with a friend.");
    expect(dispatched).toEqual([["submission-received", "SUB-7K3Q9XM2A4", 1]]);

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
      store.put(upload.pathname, upload.bytes, upload.media_type);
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

/** Sends the fox through start and finish; returns the status token. */
async function sent(
  context: ReturnType<typeof setup>,
  email = "jane@example.org",
  curatorNote?: string,
) {
  const { deps, store, mail } = context;
  const emailToken = await verifiedEmail(deps, mail, email);
  const started = await startSubmission(deps, {
    email_token: emailToken,
    turnstile: "pass-submit",
    submission: {
      ...submission(),
      ...(curatorNote ? { curator_note: curatorNote } : {}),
    },
  });
  if (!started.ok) throw new Error(started.message);
  for (const upload of started.value.uploads) {
    store.put(upload.pathname, upload.bytes, upload.media_type);
  }
  const finished = await finishSubmission(deps, {
    upload_token: started.value.upload_token,
    payload: started.value.payload,
    origin: "https://example.org",
  });
  if (!finished.ok) throw new Error(finished.message);
  return { emailToken, statusToken: finished.value.status_token };
}

/** The review workflow's moves, as the website's workflow API makes them. */
async function requestChanges(
  deps: IntakeDependencies,
  message = "Please retake the lateral photo.",
) {
  const at = deps.now().toISOString();
  await applyEvent(
    deps.store,
    "SUB-7K3Q9XM2A4",
    { type: "start_processing" },
    at,
  );
  await applyEvent(
    deps.store,
    "SUB-7K3Q9XM2A4",
    { type: "processing_succeeded" },
    at,
  );
  await applyEvent(
    deps.store,
    "SUB-7K3Q9XM2A4",
    { type: "request_changes", message },
    at,
  );
}

describe("withdrawal and revisions", () => {
  it("withdraws with the status link, once, and tells the review repository", async () => {
    const context = setup();
    const { statusToken } = await sent(context);
    const withdrawn = await withdrawSubmission(context.deps, {
      status_token: statusToken,
    });
    expect(withdrawn).toMatchObject({
      ok: true,
      value: { state: "withdrawn", label: "Withdrawn", can_withdraw: false },
    });
    expect(context.dispatched.at(-1)).toEqual([
      "submission-withdrawn",
      "SUB-7K3Q9XM2A4",
      1,
    ]);
    // Asking again changes nothing and dispatches nothing more.
    expect(
      await withdrawSubmission(context.deps, { status_token: statusToken }),
    ).toMatchObject({ ok: true, value: { state: "withdrawn" } });
    expect(context.dispatched).toHaveLength(2);
    expect(
      await withdrawSubmission(context.deps, { status_token: "v1.k1.x.y" }),
    ).toMatchObject({ ok: false, error: "not-found" });
  });

  it("refuses to withdraw once publishing has started", async () => {
    const context = setup();
    const { statusToken } = await sent(context);
    const at = context.deps.now().toISOString();
    for (const type of [
      "start_processing",
      "processing_succeeded",
      "approve",
      "start_ingest",
    ] as const) {
      await applyEvent(context.store, "SUB-7K3Q9XM2A4", { type }, at);
    }
    expect(
      await withdrawSubmission(context.deps, { status_token: statusToken }),
    ).toMatchObject({ ok: false, status: 409, error: "too-late" });
    expect(
      await readStatus(context.deps, { status_token: statusToken }),
    ).toMatchObject({ ok: true, value: { state: "ingesting" } });
  });

  it("sends the answers back for changes and stores the next revision, carrying unchanged photos", async () => {
    const context = setup();
    const { deps, store, mail, dispatched } = context;
    const { emailToken, statusToken } = await sent(context);

    // Not waiting for changes yet.
    expect(
      await loadRevision(deps, { status_token: statusToken }),
    ).toMatchObject({ ok: false, error: "too-late" });

    await requestChanges(deps);
    expect(await readStatus(deps, { status_token: statusToken })).toMatchObject(
      {
        ok: true,
        value: {
          state: "changes_requested",
          message: "Please retake the lateral photo.",
          can_revise: true,
        },
      },
    );
    const loaded = await loadRevision(deps, { status_token: statusToken });
    expect(loaded).toMatchObject({
      ok: true,
      value: {
        submission_id: "SUB-7K3Q9XM2A4",
        revision: 2,
        message: "Please retake the lateral photo.",
      },
    });
    if (!loaded.ok) return;
    expect(JSON.stringify(loaded.value)).not.toContain("jane@example.org");

    // A new lateral photo; the other three are unchanged.
    const answers = structuredClone(loaded.value.answers);
    answers.photos!.lateral = {
      ...answers.photos!.lateral!,
      sha256: "f".repeat(64),
      bytes: answers.photos!.lateral!.bytes + 1,
    };
    const revised = submission(answers);
    expect(
      await startSubmission(deps, {
        email_token: await verifiedEmail(deps, mail, "other@example.org"),
        turnstile: "pass-submit",
        submission: revised,
        revise_token: statusToken,
      }),
    ).toMatchObject({ ok: false, error: "verify-email" });
    const started = await startSubmission(deps, {
      email_token: emailToken,
      turnstile: "pass-submit",
      submission: revised,
      revise_token: statusToken,
    });
    if (!started.ok) throw new Error(started.message);
    expect(started.value.submission_id).toBe("SUB-7K3Q9XM2A4");
    expect(started.value.payload.revision).toBe(2);
    const competing = await startSubmission(deps, {
      email_token: emailToken,
      turnstile: "pass-submit",
      submission: {
        ...revised,
        curator_note: "A different edit from a second tab.",
      },
      revise_token: statusToken,
    });
    if (!competing.ok) throw new Error(competing.message);
    expect(started.value.uploads.map((upload) => upload.pathname)).toEqual([
      "submissions/SUB-7K3Q9XM2A4/r2/photos/lateral.png",
    ]);
    expect(started.value.payload.answers.photos?.dorsal?.file).toBe(
      "submissions/SUB-7K3Q9XM2A4/r1/photos/dorsal.png",
    );

    store.put(
      started.value.uploads[0]!.pathname,
      started.value.uploads[0]!.bytes,
      "image/png",
    );
    const finished = await finishSubmission(deps, {
      upload_token: started.value.upload_token,
      payload: started.value.payload,
      origin: "https://example.org",
    });
    expect(finished.ok).toBe(true);
    expect(await store.readJson(statusPath("SUB-7K3Q9XM2A4"))).toMatchObject({
      state: "processing",
      revision: 2,
      message: null,
      record_source: "community",
    });
    expect(
      await store.readJson(payloadPath("SUB-7K3Q9XM2A4", 2)),
    ).toMatchObject({ revision: 2 });
    expect(mail.at(-1)).toMatchObject({
      subject: "We received your changes (SUB-7K3Q9XM2A4)",
    });
    expect(dispatched.at(-1)).toEqual([
      "submission-received",
      "SUB-7K3Q9XM2A4",
      2,
    ]);

    // A retried finish is safe, and a second revision cannot start now.
    expect(
      await finishSubmission(deps, {
        upload_token: competing.value.upload_token,
        payload: competing.value.payload,
        origin: "https://example.org",
      }),
    ).toMatchObject({ ok: false, status: 409, error: "changed" });
    expect(
      (
        await finishSubmission(deps, {
          upload_token: started.value.upload_token,
          payload: started.value.payload,
          origin: "https://example.org",
        })
      ).ok,
    ).toBe(true);
    expect(dispatched.filter(([, , revision]) => revision === 2)).toHaveLength(
      1,
    );
    expect(
      await startSubmission(deps, {
        email_token: emailToken,
        turnstile: "pass-submit",
        submission: revised,
        revise_token: statusToken,
      }),
    ).toMatchObject({ ok: false, error: "too-late" });
  });

  it("keeps both of two concurrent status changes", async () => {
    const context = setup();
    await sent(context);
    const { store } = context;
    // Another writer changes the status between this read and write.
    let interfered = false;
    const result = await updateStatus(store, "SUB-7K3Q9XM2A4", (current) => {
      if (!interfered) {
        interfered = true;
        store.put(
          statusPath("SUB-7K3Q9XM2A4"),
          new TextEncoder().encode(
            JSON.stringify({ ...current, message: "from the other writer" }),
          ),
          "application/json",
        );
      }
      return { ...current, state: "processing" };
    });
    expect(result).toMatchObject({
      changed: true,
      status: { state: "processing", message: "from the other writer" },
    });
  });
});

describe("the workflow API", () => {
  const statusUrl = async (id: string) =>
    `https://example.org/contribute/status#token-for-${id}`;

  it("lists submissions and gives a revision without contact data", async () => {
    const context = setup();
    await sent(context);
    expect(await listSubmissions(context.deps)).toMatchObject({
      ok: true,
      value: {
        submissions: [
          {
            submission_id: "SUB-7K3Q9XM2A4",
            state: "received",
            revision: 1,
            record_source: "community",
          },
        ],
      },
    });
    const got = await getSubmission(context.deps, {
      submission_id: "SUB-7K3Q9XM2A4",
    });
    expect(got.ok).toBe(true);
    if (!got.ok) return;
    expect(JSON.stringify(got.value)).not.toContain("jane@example.org");
    expect(got.value.payload).not.toHaveProperty("contact");
    expect(got.value.photos.map((photo) => photo.view)).toEqual([
      "lateral",
      "frontal",
      "dorsal",
      "mandible-dorsal",
    ]);
    expect(got.value.photos[0]).toMatchObject({
      pathname: "submissions/SUB-7K3Q9XM2A4/r1/photos/lateral.png",
      from_revision: 1,
      stored: true,
    });
    expect(
      await getSubmission(context.deps, { submission_id: "nonsense" }),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("moves a submission through review and emails the contributor on decisions only", async () => {
    const context = setup();
    await sent(context);
    const { deps, mail } = context;
    const before = mail.length;
    for (const event of [
      { type: "start_processing" },
      { type: "processing_succeeded" },
    ]) {
      expect(
        await workflowEvent(deps, {
          submission_id: "SUB-7K3Q9XM2A4",
          event,
          statusUrl,
        }),
      ).toMatchObject({ ok: true, value: { changed: true } });
    }
    expect(mail).toHaveLength(before);
    expect(
      await workflowEvent(deps, {
        submission_id: "SUB-7K3Q9XM2A4",
        revision: 1,
        event: {
          type: "request_changes",
          message: "Retake the lateral photo.",
        },
        statusUrl,
      }),
    ).toMatchObject({
      ok: true,
      value: { status: { state: "changes_requested" }, changed: true },
    });
    expect(mail.at(-1)).toMatchObject({
      to: "jane@example.org",
      subject: "Please change your submission (SUB-7K3Q9XM2A4)",
    });
    expect(mail.at(-1)!.text).toContain("Retake the lateral photo.");
    expect(mail.at(-1)!.text).toContain("token-for-SUB-7K3Q9XM2A4");

    // A stale revision, a disallowed event and a contributor's event are refused.
    expect(
      await workflowEvent(deps, {
        submission_id: "SUB-7K3Q9XM2A4",
        revision: 2,
        event: { type: "reject", reason: "No." },
        statusUrl,
      }),
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      await workflowEvent(deps, {
        submission_id: "SUB-7K3Q9XM2A4",
        event: { type: "approve" },
        statusUrl,
      }),
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      await workflowEvent(deps, {
        submission_id: "SUB-7K3Q9XM2A4",
        event: { type: "withdraw" },
        statusUrl,
      }),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("deletes originals at once and everything else on schedule", async () => {
    const context = setup();
    await sent(context, "jane@example.org", "Found with a friend.");
    const { deps, store } = context;
    const id = "SUB-7K3Q9XM2A4";
    expect(await removeOriginals(deps, { submission_id: id })).toMatchObject({
      ok: true,
      value: { removed: 4 },
    });
    store.put(
      `submissions/${id}/r1/candidates/lateral.as-is.webp`,
      10,
      "image/webp",
    );
    const afterRemoval = await getSubmission(deps, { submission_id: id });
    expect(
      afterRemoval.ok &&
        afterRemoval.value.photos.every((photo) => !photo.stored),
    ).toBe(true);
    expect(
      afterRemoval.ok &&
        afterRemoval.value.candidates.map((file) => file.pathname),
    ).toEqual([`submissions/${id}/r1/candidates/lateral.as-is.webp`]);

    // A start that never finished leaves photos without a status.
    store.put(
      "submissions/SUB-AAAAAAAAAA/r1/photos/lateral.png",
      10,
      "image/png",
    );
    // Nothing is due while the submission is open.
    expect(await applyRetention(deps)).toEqual({
      ok: true,
      value: { actions: [] },
    });

    // Rejected: candidates after 7 days, the note after 30, everything after a year.
    for (const event of [
      { type: "start_processing" },
      { type: "processing_succeeded" },
      { type: "reject", reason: "Not a skull." },
    ] as const) {
      await applyEvent(store, id, event, deps.now().toISOString());
    }
    context.advance(3 * 86_400_000);
    expect(
      (await applyRetention(deps)).ok &&
        (await store.list("submissions/SUB-AAAAAAAAAA/")),
    ).toEqual([]);
    context.advance(5 * 86_400_000);
    expect(await applyRetention(deps)).toMatchObject({
      value: { actions: [{ submission_id: id, action: "media", files: 1 }] },
    });
    context.advance(30 * 86_400_000);
    expect(await applyRetention(deps)).toMatchObject({
      value: { actions: [{ submission_id: id, action: "note", files: 1 }] },
    });
    const payload = (await store.readJson(
      payloadPath(id, 1),
    )) as SubmissionPayload;
    expect(payload.contact).toEqual({ email: "jane@example.org" });
    // The note is removed once; later runs leave the payload alone.
    expect(await applyRetention(deps)).toEqual({
      ok: true,
      value: { actions: [] },
    });
    context.advance(365 * 86_400_000);
    expect(await applyRetention(deps)).toMatchObject({
      value: { actions: [{ submission_id: id, action: "all", files: 3 }] },
    });
    expect(await store.list("submissions/")).toEqual([]);
  });

  it.each(["original", "correction"])(
    "marks a %s published only when this deployment holds its specimen",
    async (kind) => {
      const context = setup();
      await sent(context);
      const { deps, store, mail } = context;
      const id = "SUB-7K3Q9XM2A4";
      const collection = {
        taxa: [{ taxonId: "TAX-0003", slug: "red-fox" }],
        specimens: [
          {
            specimenId: "SPEC-0042",
            taxonId: "TAX-0003",
            publicationStatus: "published",
            ...(kind === "original"
              ? { submissionId: id }
              : { submissionId: null, correctionIds: [id] }),
          },
        ],
      } as unknown as Parameters<typeof publishDeployed>[1];
      for (const type of [
        "start_processing",
        "processing_succeeded",
        "approve",
      ] as const) {
        await applyEvent(store, id, { type }, deps.now().toISOString());
      }
      // Approved but not yet ingesting: nothing to publish.
      expect(
        await publishDeployed(deps, collection, "https://example.org"),
      ).toEqual({ ok: true, value: { published: [] } });
      await applyEvent(
        store,
        id,
        { type: "start_ingest" },
        deps.now().toISOString(),
      );
      expect(
        await publishDeployed(
          deps,
          { ...collection, specimens: [] },
          "https://example.org",
        ),
      ).toEqual({ ok: true, value: { published: [] } });
      const before = mail.length;
      expect(
        await publishDeployed(deps, collection, "https://example.org"),
      ).toEqual({
        ok: true,
        value: {
          published: [
            {
              submission_id: id,
              url: "https://example.org/species/red-fox/specimens/SPEC-0042",
            },
          ],
        },
      });
      expect(mail.length).toBe(before + 1);
      expect(mail.at(-1)!.text).toContain(
        "https://example.org/species/red-fox/specimens/SPEC-0042",
      );
      // A second report changes nothing and sends nothing.
      expect(
        await publishDeployed(deps, collection, "https://example.org"),
      ).toEqual({ ok: true, value: { published: [] } });
      expect(mail.length).toBe(before + 1);
    },
  );

  it("deletes a withdrawn submission's details after seven days", async () => {
    const context = setup();
    await sent(context);
    const { deps, store } = context;
    const id = "SUB-7K3Q9XM2A4";
    await applyEvent(store, id, { type: "withdraw" }, deps.now().toISOString());
    context.advance(7 * 86_400_000);
    expect(await applyRetention(deps)).toMatchObject({
      value: {
        actions: [
          { submission_id: id, action: "media", files: 4 },
          { submission_id: id, action: "contents", files: 1 },
        ],
      },
    });
    expect(
      (await store.list("submissions/")).map((file) => file.pathname),
    ).toEqual([statusPath(id)]);
  });

  it("pauses intake for everyone and reports the store's size", async () => {
    const context = setup();
    await sent(context);
    const { deps } = context;
    expect(await storeUsage(deps)).toMatchObject({
      ok: true,
      value: { photos: { files: 4 }, paused: null },
    });
    await setPause(deps, { paused: true, reason: "Blob operations at 70%" });
    // The pause is read at most once a minute per instance.
    context.advance(61_000);
    expect((await availability(deps)).access).toBe("closed");
    expect(
      await requestCode(deps, {
        email: "jane@example.org",
        turnstile: "pass-send-code",
      }),
    ).toMatchObject({ ok: false, error: "closed" });
    await setPause(deps, { paused: false, reason: "Resumed" });
    context.advance(61_000);
    expect((await availability(deps)).access).toBe("open");
  });

  it("lets processing write only its own outputs", () => {
    expect(
      workflowUploadAllowed(
        "submissions/SUB-7K3Q9XM2A4/r2/candidates/lateral.webp",
      ),
    ).toBe(true);
    expect(
      workflowUploadAllowed("submissions/SUB-7K3Q9XM2A4/r1/previews/sheet.jpg"),
    ).toBe(true);
    for (const pathname of [
      "submissions/SUB-7K3Q9XM2A4/status.json",
      "submissions/SUB-7K3Q9XM2A4/r1/submission.json",
      "submissions/SUB-7K3Q9XM2A4/r1/photos/lateral.png",
      "submissions/SUB-7K3Q9XM2A4/r1/candidates/../status.json",
      "keys/signing.json",
      "control/intake.json",
    ]) {
      expect(workflowUploadAllowed(pathname)).toBe(false);
    }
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

  it("refuses Turnstile's test keys in production", () => {
    const environment = readIntakeEnvironment({
      VERCEL_ENV: "production",
      SUBMISSIONS_OPEN: "open",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
      TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
      SMTP_USER: "sender@example.org",
      SMTP_PASSWORD: "abcdefghijklmnop",
      INTAKE_REPOSITORY: "owner/intake",
      INTAKE_DISPATCH_APP_ID: "1",
      INTAKE_DISPATCH_APP_KEY: "key",
      BLOB_STORE_ID: "store_1",
    });
    expect(environment.access).toBe("closed");
    expect(environment.misconfigured).toEqual([
      "Turnstile's test keys are not allowed in production",
    ]);
  });

  it("accepts a real Turnstile token only for the action it was made for", async () => {
    const answer = (body: object) =>
      createTurnstileVerifier("real-secret", async () => Response.json(body));
    const check = (body: object) =>
      answer(body).verify({ token: "token", action: "submit" });
    expect(await check({ success: true, action: "submit" })).toBe(true);
    expect(await check({ success: true, action: "send-code" })).toBe(false);
    expect(await check({ success: true })).toBe(false);
    expect(await check({ success: false, action: "submit" })).toBe(false);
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
    await other.writeJson(signingKeysPath, stored, { overwrite: true });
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

describe("public intake safeguards", () => {
  it("bounds competing requests, consumes a correct code once and ages out counters", async () => {
    const { deps, store, mail, advance } = setup();
    const send = () =>
      requestCode(deps, {
        email: "Jane@example.org",
        turnstile: "pass-send-code",
      });
    const requests = await Promise.all(Array.from({ length: 6 }, send));
    expect(requests.filter((r) => r.ok)).toHaveLength(3);
    const first = requests[0]!;
    if (!first.ok) throw new Error(first.message);
    const guess = () =>
      verifyCode(deps, { challenge: first.value.challenge, code: "invalid" });
    const attempts = await Promise.all(Array.from({ length: 10 }, guess));
    expect(
      attempts.filter((r) => !r.ok && r.error === "wrong-code"),
    ).toHaveLength(5);
    expect(await guess()).toMatchObject({ status: 429 });
    advance(3600000);
    const fresh = await send();
    if (!fresh.ok) throw new Error(fresh.message);
    const confirm = () =>
      verifyCode(deps, {
        challenge: fresh.value.challenge,
        code: codeFrom(mail),
      });
    expect(
      (await Promise.all([confirm(), confirm()])).filter((r) => r.ok),
    ).toHaveLength(1);
    expect(JSON.stringify(await store.list("limits/"))).not.toContain(
      "example.org",
    );
    advance(3 * 3600000);
    await applyRetention(deps);
    expect(await store.list("limits/")).toEqual([]);
  });

  it("reserves five uploads per address and releases abandoned slots while retaining active ones", async () => {
    const ctx = setup();
    const { deps, advance, store } = ctx;
    const { emailToken } = await sent(ctx);
    let next = 0;
    deps.newSubmissionId = () => "SUB-AAAAAAAAA" + next++;
    const start = () =>
      startSubmission(deps, {
        email_token: emailToken,
        turnstile: "pass-submit",
        submission: submission(),
      });
    const results = await Promise.all(Array.from({ length: 7 }, start));
    expect(results.filter((r) => r.ok)).toHaveLength(4);
    expect(await start()).toMatchObject({ status: 429 });
    advance(4 * 3600000);
    await applyRetention(deps);
    expect(await store.list("limits/open/")).toHaveLength(1);
    expect((await start()).ok).toBe(true);
  });

  it("closes unanswered requests at 90 days and clears contact after seven more", async () => {
    const ctx = setup();
    const { deps, advance, store, dispatched } = ctx;
    await sent(ctx);
    await requestChanges(deps);
    const day = 86400000;
    advance(90 * day - 1);
    await applyRetention(deps);
    const path = statusPath("SUB-7K3Q9XM2A4");
    expect(await store.readJson(path)).toMatchObject({
      state: "changes_requested",
    });
    advance(1);
    await applyRetention(deps);
    expect(await store.readJson(path)).toMatchObject({ state: "withdrawn" });
    expect(dispatched.at(-1)?.[0]).toBe("submission-withdrawn");
    advance(7 * day);
    await applyRetention(deps);
    expect(await store.list("limits/")).toEqual([]);
    expect(await store.readJson(payloadPath("SUB-7K3Q9XM2A4", 1))).toBeNull();
  });

  it("preserves a concurrent revision during expiry", async () => {
    const ctx = setup();
    const { deps, advance, store } = ctx;
    await sent(ctx);
    await requestChanges(deps);
    advance(91 * 86400000);
    const read = store.readVersioned;
    store.readVersioned = async (path) => {
      store.readVersioned = read;
      await applyEvent(
        store,
        "SUB-7K3Q9XM2A4",
        { type: "revise" },
        deps.now().toISOString(),
      );
      return read(path);
    };
    await applyRetention(deps);
    expect(await store.readJson(statusPath("SUB-7K3Q9XM2A4"))).toMatchObject({
      state: "processing",
      revision: 2,
    });
  });

  it("fails closed on unreadable pause state", async () => {
    const { deps, store } = setup();
    store.readJson = async () => {
      throw new Error("offline");
    };
    expect((await availability(deps)).access).toBe("closed");
  });

  it("preserves old links on rotation and revokes them on reset", async () => {
    const { store } = setup();
    const first = await signingKeys(store);
    const rotated = await rotateKeys(store, false);
    expect((await signingKeys(store)).map((k) => k.id)).toEqual([
      rotated.active,
      first[0]!.id,
    ]);
    const reset = await rotateKeys(store, true);
    expect((await signingKeys(store)).map((k) => k.id)).toEqual([reset.active]);
  });
});
