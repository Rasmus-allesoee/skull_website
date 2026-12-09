import { z } from "zod";

import { canonicalViews } from "@/domain/content/types";
import { submissionIdPattern } from "@/domain/content/vocabulary";

/**
 * Signed capability tokens for hosted intake (plan sections 3.2, 4.7 and
 * 10.1): `v1.{keyId}.{claims}.{signature}`, where the signature is
 * HMAC-SHA-256 over the first three parts. The key ID lets the signing key
 * rotate while older tokens keep working until they expire.
 *
 * - `email-code` — a pending email check. It holds no code: the six digits
 *   are derived from the key, the address and a nonce ({@link emailCode}),
 *   so nobody can read or guess them offline.
 * - `email` — a verified address, which the browser keeps so the owner and
 *   repeat contributors verify once (owner decision Q7).
 * - `upload` — permission to upload the declared photos of one submission
 *   and then finish it with exactly the payload that was checked.
 * - `status` — the status link, carried in the URL fragment.
 *
 * Uses Web Crypto, so the same code runs in route handlers, workflows and
 * tests. The website generates the key and keeps it in its private Blob
 * store, one per environment (Gate 5 setup record).
 */

const submissionId = z.string().regex(submissionIdPattern);
const email = z.string().min(3).max(320);
/** Expiry, in seconds since the Unix epoch. */
const exp = z.number().int().positive();

const claimSchemas = {
  status: z.strictObject({
    purpose: z.literal("status"),
    sub: submissionId,
    exp,
  }),
  "email-code": z.strictObject({
    purpose: z.literal("email-code"),
    email,
    nonce: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
    exp,
  }),
  email: z.strictObject({
    purpose: z.literal("email"),
    email,
    exp,
  }),
  upload: z.strictObject({
    purpose: z.literal("upload"),
    sub: submissionId,
    rev: z.number().int().positive(),
    email,
    /** SHA-256 of the checked payload; finishing needs the same payload. */
    payload: z.string().regex(/^[0-9a-f]{64}$/),
    photos: z
      .array(
        z.strictObject({
          view: z.enum(canonicalViews),
          pathname: z.string().max(200),
          bytes: z.number().int().positive(),
          media_type: z.string().max(100),
        }),
      )
      .max(canonicalViews.length),
    exp,
  }),
} as const;

export type TokenPurpose = keyof typeof claimSchemas;
export const tokenPurposes = Object.keys(claimSchemas) as TokenPurpose[];
export type TokenClaimsFor<P extends TokenPurpose> = z.infer<
  (typeof claimSchemas)[P]
>;
export type TokenClaims = {
  [P in TokenPurpose]: TokenClaimsFor<P>;
}[TokenPurpose];

export interface TokenKey {
  id: string;
  /** At least 32 bytes of random secret. */
  secret: Uint8Array;
}

const keyIdPattern = /^[a-z0-9]{1,16}$/;
const minimumSecretBytes = 32;

export async function signToken(
  claims: TokenClaims,
  key: TokenKey,
): Promise<string> {
  assertKey(key);
  const parsed = claimSchemas[claims.purpose].parse(claims);
  const body = `v1.${key.id}.${encodeBase64Url(
    new TextEncoder().encode(JSON.stringify(parsed)),
  )}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await importKey(key.secret, "sign"),
    new TextEncoder().encode(body),
  );
  return `${body}.${encodeBase64Url(new Uint8Array(signature))}`;
}

/**
 * Returns the claims of a valid, unexpired token for the expected purpose,
 * with the ID of the key that signed it, or null. Never throws on malformed
 * input, so callers answer every bad token the same way.
 */
export async function verifyToken<P extends TokenPurpose>(
  token: string,
  keys: readonly TokenKey[],
  purpose: P,
  now: Date,
): Promise<(TokenClaimsFor<P> & { keyId: string }) | null> {
  if (typeof token !== "string" || token.length > 8192) return null;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  const [, keyId, encodedClaims, encodedSignature] = parts as [
    string,
    string,
    string,
    string,
  ];
  const key = keys.find((candidate) => candidate.id === keyId);
  if (!key) return null;

  const signature = decodeBase64Url(encodedSignature);
  const claimsBytes = decodeBase64Url(encodedClaims);
  if (!signature || !claimsBytes) return null;
  const valid = await crypto.subtle.verify(
    "HMAC",
    await importKey(key.secret, "verify"),
    signature,
    new TextEncoder().encode(`v1.${keyId}.${encodedClaims}`),
  );
  if (!valid) return null;

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(claimsBytes));
  } catch {
    return null;
  }
  const claims = claimSchemas[purpose].safeParse(json);
  if (!claims.success) return null;
  return claims.data.exp * 1000 > now.getTime()
    ? ({ ...claims.data, keyId } as unknown as TokenClaimsFor<P> & {
        keyId: string;
      })
    : null;
}

/**
 * The six-digit code for a pending email check. It is derived rather than
 * stored, so checking it needs no storage and a challenge token reveals
 * nothing about it.
 */
export async function emailCode(
  key: TokenKey,
  address: string,
  nonce: string,
): Promise<string> {
  assertKey(key);
  const digest = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      await importKey(key.secret, "sign"),
      new TextEncoder().encode(`email-code\n${address}\n${nonce}`),
    ),
  );
  const value =
    ((digest[0]! << 24) |
      (digest[1]! << 16) |
      (digest[2]! << 8) |
      digest[3]!) >>>
    0;
  return String(value % 1_000_000).padStart(6, "0");
}

/** Compares two short strings in time independent of where they differ. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

/** Lower-cases and trims an address, so one inbox has one form. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * A plausible address, as the form's CONTACT rule checks it. The local part
 * allows RFC 5322's unquoted characters and letters in any script; the
 * domain allows letters, digits and hyphens in dot-separated labels. Display
 * names, lists, comments and quoting (`<>`, `,`, `;`, `()`, `"`) are refused,
 * so the mailer can only ever read one recipient from it.
 */
const emailPattern =
  /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(?:\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}]{2,63}$/u;

export function isEmailAddress(value: string): boolean {
  return value.length <= 320 && emailPattern.test(value);
}

function assertKey(key: TokenKey) {
  if (!keyIdPattern.test(key.id)) {
    throw new Error("Token key IDs are 1–16 lower-case letters or digits");
  }
  if (key.secret.length < minimumSecretBytes) {
    throw new Error(`Token keys need at least ${minimumSecretBytes} bytes`);
  }
}

async function importKey(secret: Uint8Array, usage: "sign" | "verify") {
  return crypto.subtle.importKey(
    "raw",
    secret as Uint8Array<ArrayBuffer>,
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

export function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  try {
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}
