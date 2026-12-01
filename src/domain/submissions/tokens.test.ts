import { describe, expect, it } from "vitest";

import { signToken, verifyToken } from "./tokens";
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
    ).toEqual(claims);
    const older = await signToken(claims, previous);
    expect(
      await verifyToken(older, [current, previous], "status", now),
    ).toEqual(claims);
  });

  it("rejects expired tokens and tokens for another purpose", async () => {
    const token = await signToken(claims, current);
    expect(
      await verifyToken(token, [current], "confirm-email", now),
    ).toBeNull();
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
