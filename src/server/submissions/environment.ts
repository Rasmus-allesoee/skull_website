/**
 * Hosted intake's settings, read from the deployment's environment (Gate 5
 * setup record). Everything fails closed: production without a required
 * secret reports intake as closed instead of running half-configured.
 *
 * Outside production, Cloudflare's published Turnstile test keys stand in,
 * email codes are shown on the page instead of sent, and dispatches are
 * skipped when no GitHub App key is set, so preview deployments and local
 * tests need no secrets.
 */

export type IntakeStage = "production" | "preview" | "local";
/** Who may submit: nobody, the curator only (private beta), or everyone. */
export type IntakeAccess = "closed" | "owner" | "open";

export interface IntakeEnvironment {
  stage: IntakeStage;
  access: IntakeAccess;
  /** Why intake is closed although `SUBMISSIONS_OPEN` asks otherwise. */
  misconfigured: string[];
  curatorEmail: string | null;
  turnstile: { siteKey: string; secret: string };
  smtp: { user: string; password: string } | null;
  intakeRepository: string | null;
  /**
   * The public repository this deployment was built from (Vercel's system
   * variables), whose `published.yml` reports production deployments.
   */
  publicRepository: string | null;
  dispatchApp: { id: string; privateKey: string } | null;
  /** Vercel Blob when a store is connected; a local folder otherwise. */
  store: "blob" | "local";
}

/** Cloudflare's published test keys: every token passes. */
export const turnstileTestKeys = {
  siteKey: "1x00000000000000000000AA",
  secret: "1x0000000000000000000000000000000AA",
} as const;

const accessValues: readonly IntakeAccess[] = ["closed", "owner", "open"];

export function readIntakeEnvironment(
  env: Record<string, string | undefined> = process.env,
): IntakeEnvironment {
  const stage: IntakeStage =
    env.VERCEL_ENV === "production"
      ? "production"
      : env.VERCEL_ENV
        ? "preview"
        : "local";
  const requested = (env.SUBMISSIONS_OPEN ?? "closed").trim() as IntakeAccess;
  const misconfigured: string[] = [];
  if (!accessValues.includes(requested)) {
    misconfigured.push("SUBMISSIONS_OPEN must be closed, owner or open");
  }

  const value = (name: string) => {
    const text = env[name]?.trim();
    return text ? text : null;
  };
  const curatorEmail = value("CURATOR_EMAIL")?.toLowerCase() ?? null;
  const siteKey = value("NEXT_PUBLIC_TURNSTILE_SITE_KEY");
  const secret = value("TURNSTILE_SECRET_KEY");
  const smtpUser = value("SMTP_USER");
  // Google shows app passwords in groups of four; the spaces are not part of it.
  const smtpPassword = env.SMTP_PASSWORD?.replace(/\s+/g, "") || null;
  const intakeRepository = value("INTAKE_REPOSITORY");
  const appId = value("INTAKE_DISPATCH_APP_ID");
  const appKey = value("INTAKE_DISPATCH_APP_KEY");
  const storeConnected = Boolean(value("BLOB_STORE_ID"));

  if (stage === "production") {
    const required: [string, unknown][] = [
      ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", siteKey],
      ["TURNSTILE_SECRET_KEY", secret],
      ["SMTP_USER", smtpUser],
      ["SMTP_PASSWORD", smtpPassword],
      ["INTAKE_REPOSITORY", intakeRepository],
      ["INTAKE_DISPATCH_APP_ID", appId],
      ["INTAKE_DISPATCH_APP_KEY", appKey],
      ["BLOB_STORE_ID", storeConnected],
    ];
    if (requested === "owner") required.push(["CURATOR_EMAIL", curatorEmail]);
    for (const [name, present] of required) {
      if (!present) misconfigured.push(`${name} is not set`);
    }
    // Cloudflare's test secret passes every token without a check.
    if (
      siteKey === turnstileTestKeys.siteKey ||
      secret === turnstileTestKeys.secret
    ) {
      misconfigured.push("Turnstile's test keys are not allowed in production");
    }
  }
  if (
    intakeRepository &&
    !/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(intakeRepository)
  ) {
    misconfigured.push("INTAKE_REPOSITORY must be owner/name");
  }
  if (stage !== "local" && !storeConnected) {
    misconfigured.push("BLOB_STORE_ID is not set");
  }

  const access: IntakeAccess =
    misconfigured.length > 0 || !accessValues.includes(requested)
      ? "closed"
      : requested;
  const testKeys = stage !== "production" && (!siteKey || !secret);
  return {
    stage,
    access,
    misconfigured,
    curatorEmail,
    turnstile: testKeys
      ? { ...turnstileTestKeys }
      : { siteKey: siteKey ?? "", secret: secret ?? "" },
    smtp:
      smtpUser && smtpPassword
        ? { user: smtpUser, password: smtpPassword }
        : null,
    intakeRepository,
    publicRepository:
      value("VERCEL_GIT_REPO_OWNER") && value("VERCEL_GIT_REPO_SLUG")
        ? `${value("VERCEL_GIT_REPO_OWNER")}/${value("VERCEL_GIT_REPO_SLUG")}`
        : null,
    dispatchApp: appId && appKey ? { id: appId, privateKey: appKey } : null,
    store: storeConnected ? "blob" : "local",
  };
}

/** Whether an address may submit under the current access setting. */
export function mayContribute(
  environment: IntakeEnvironment,
  email: string,
): boolean {
  switch (environment.access) {
    case "closed":
      return false;
    case "owner":
      return email === environment.curatorEmail;
    case "open":
      return true;
  }
}
