import { describe, expect, it } from "vitest";

import {
  constantTimeEqual,
  emailCode,
  isEmailAddress,
  normalizeEmail,
  signToken,
  verifyToken,
} from "./tokens";
import type { TokenKey } from "./tokens";

const key = (id: string, fill: number): TokenKey => ({
  id,
  secret: new Uint8Array(32).fill(fill),
});
const current = key("k2", 7);
const previous = key("k1", 3);
const now = new Date("2026-12-01T12:00:00Z");
const claims = {
  sub: "SUB-7K3Q9XM2A4",
  purpose: "status" as const,
  exp: Math.floor(now.getTime() / 1000) + 3600,
};

describe("status tokens", () => {
  it("round-trips with the current key and keeps older keys working", async () => {
    const token = await signToken(claims, current);
    expect(token).toMatch(/^v1\.k2\.[\w-]+\.[\w-]+$/);
    expect(
      await verifyToken(token, [current, previous], "status", now),
    ).toEqual({ ...claims, keyId: "k2" });
    const older = await signToken(claims, previous);
    expect(
      await verifyToken(older, [current, previous], "status", now),
    ).toEqual({ ...claims, keyId: "k1" });
  });

  it("rejects expired tokens and tokens for another purpose", async () => {
    const token = await signToken(claims, current);
    expect(await verifyToken(token, [current], "email", now)).toBeNull();
    expect(
      await verifyToken(
        token,
        [current],
        "status",
        new Date(now.getTime() + 3600_000),
      ),
    ).toBeNull();
  });

  it("rejects tampering, unknown keys and malformed input without throwing", async () => {
    const token = await signToken(claims, current);
    const [version, keyId, body, signature] = token.split(".") as [
      string,
      string,
      string,
      string,
    ];
    const forgedBody = btoa(
      JSON.stringify({ ...claims, sub: "SUB-0000000000" }),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const flipped = `${signature.slice(0, -2)}${signature.endsWith("AA") ? "BB" : "AA"}`;
    for (const candidate of [
      `${version}.${keyId}.${forgedBody}.${signature}`,
      `${version}.${keyId}.${body}.${flipped}`,
      `${version}.k9.${body}.${signature}`,
      `v2.${keyId}.${body}.${signature}`,
      "v1.k2.%%%.###",
      "",
    ]) {
      expect(
        await verifyToken(candidate, [current, previous], "status", now),
      ).toBeNull();
    }
    expect(await verifyToken(token, [previous], "status", now)).toBeNull();
  });

  it("refuses weak or badly named keys", async () => {
    await expect(
      signToken(claims, { id: "k1", secret: new Uint8Array(16) }),
    ).rejects.toThrow(/32 bytes/);
    await expect(
      signToken(claims, { id: "Key 1", secret: new Uint8Array(32) }),
    ).rejects.toThrow(/key IDs/);
  });
});

describe("email codes", () => {
  const exp = Math.floor(now.getTime() / 1000) + 900;

  it("derives six stable digits from the key, the address and the nonce", async () => {
    const nonce = "n0nce-0123456789abcdef";
    const code = await emailCode(current, "jane@example.org", nonce);
    expect(code).toMatch(/^\d{6}$/);
    expect(await emailCode(current, "jane@example.org", nonce)).toBe(code);
    const others = await Promise.all([
      emailCode(previous, "jane@example.org", nonce),
      emailCode(current, "john@example.org", nonce),
      emailCode(current, "jane@example.org", "another-nonce-0123456"),
    ]);
    // A collision is possible in principle (1 in a million); these inputs have none.
    expect(others).not.toContain(code);
  });

  it("keeps the code out of the challenge token", async () => {
    const nonce = "n0nce-0123456789abcdef";
    const code = await emailCode(current, "jane@example.org", nonce);
    const token = await signToken(
      { purpose: "email-code", email: "jane@example.org", nonce, exp },
      current,
    );
    const body = atob(
      token.split(".")[2]!.replace(/-/g, "+").replace(/_/g, "/"),
    );
    expect(body).not.toContain(code);
    expect(
      await verifyToken(token, [current], "email-code", now),
    ).toMatchObject({ email: "jane@example.org", nonce });
    // A challenge is not a verified address.
    expect(await verifyToken(token, [current], "email", now)).toBeNull();
  });

  it("normalizes and checks addresses and compares codes safely", () => {
    expect(normalizeEmail("  Jane.Doe@Example.ORG ")).toBe(
      "jane.doe@example.org",
    );
    expect(isEmailAddress("jane@example.org")).toBe(true);
    expect(isEmailAddress("jane@example")).toBe(false);
    expect(isEmailAddress("jane doe@example.org")).toBe(false);
    expect(isEmailAddress("jens.æble+skulls@kranie-samling.dk")).toBe(true);
    expect(isEmailAddress("o'brien@example.co.uk")).toBe(true);
    for (const address of [
      "jane@example.org,eve@example.org",
      "jane<eve@example.org>",
      '"jane"@example.org',
      "jane@example.org>",
      "jane(comment)@example.org",
      "jane@exa_mple.org",
      ".jane@example.org",
      "jane@-example.org",
    ]) {
      expect(isEmailAddress(address), address).toBe(false);
    }
    expect(constantTimeEqual("123456", "123456")).toBe(true);
    expect(constantTimeEqual("123456", "123457")).toBe(false);
    expect(constantTimeEqual("12345", "123456")).toBe(false);
  });
});

describe("upload tokens", () => {
  it("carry the declared photos and the checked payload's hash", async () => {
    const claims = {
      purpose: "upload" as const,
      sub: "SUB-7K3Q9XM2A4",
      rev: 1,
      email: "jane@example.org",
      payload: "a".repeat(64),
      photos: [
        {
          view: "lateral" as const,
          pathname: "submissions/SUB-7K3Q9XM2A4/r1/photos/lateral.jpg",
          bytes: 1_200_000,
          media_type: "image/jpeg",
        },
      ],
      exp: Math.floor(now.getTime() / 1000) + 3600,
    };
    const token = await signToken(claims, current);
    expect(await verifyToken(token, [current], "upload", now)).toEqual({
      ...claims,
      keyId: "k2",
    });
    expect(await verifyToken(token, [current], "status", now)).toBeNull();
    await expect(
      signToken({ ...claims, payload: "not a hash" }, current),
    ).rejects.toThrow();
  });
});
