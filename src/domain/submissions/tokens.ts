import { z } from "zod";

import { submissionIdPattern } from "@/domain/content/vocabulary";

/**
 * Signed capability tokens for status links and email confirmation (plan
 * sections 4.7 and 10.1): `v1.{keyId}.{claims}.{signature}`, where the
 * signature is HMAC-SHA-256 over the first three parts. The key ID lets the
 * signing key rotate while older links keep working until they expire.
 *
 * Uses Web Crypto, so the same code runs in route handlers, workflows and
 * tests. The website generates the key and keeps it in its private Blob
 * store, one per environment (Gate 5 setup record).
 */

export const tokenPurposes = ["status", "confirm-email"] as const;
export type TokenPurpose = (typeof tokenPurposes)[number];

export interface TokenKey {
  id: string;
  /** At least 32 bytes of random secret. */
  secret: Uint8Array;
}

const claimsSchema = z.strictObject({
  sub: z.string().regex(submissionIdPattern),
  purpose: z.enum(tokenPurposes),
  /** Expiry, in seconds since the Unix epoch. */
  exp: z.number().int().positive(),
});

export type TokenClaims = z.infer<typeof claimsSchema>;

const keyIdPattern = /^[a-z0-9]{1,16}$/;
const minimumSecretBytes = 32;

export async function signToken(
  claims: TokenClaims,
  key: TokenKey,
): Promise<string> {
  assertKey(key);
  const body = `v1.${key.id}.${encodeBase64Url(
    new TextEncoder().encode(JSON.stringify(claimsSchema.parse(claims))),
  )}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await importKey(key, "sign"),
    new TextEncoder().encode(body),
  );
  return `${body}.${encodeBase64Url(new Uint8Array(signature))}`;
}

/**
 * Returns the claims of a valid, unexpired token for the expected purpose,
 * or null. Never throws on malformed input, so callers answer every bad
 * token the same way.
 */
export async function verifyToken(
  token: string,
  keys: readonly TokenKey[],
  purpose: TokenPurpose,
  now: Date,
): Promise<TokenClaims | null> {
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
    await importKey(key, "verify"),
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
  const claims = claimsSchema.safeParse(json);
  if (!claims.success || claims.data.purpose !== purpose) return null;
  return claims.data.exp * 1000 > now.getTime() ? claims.data : null;
}

function assertKey(key: TokenKey) {
  if (!keyIdPattern.test(key.id)) {
    throw new Error("Token key IDs are 1–16 lower-case letters or digits");
  }
  if (key.secret.length < minimumSecretBytes) {
    throw new Error(`Token keys need at least ${minimumSecretBytes} bytes`);
  }
}

async function importKey(key: TokenKey, usage: "sign" | "verify") {
  return crypto.subtle.importKey(
    "raw",
    key.secret as Uint8Array<ArrayBuffer>,
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  try {
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}
