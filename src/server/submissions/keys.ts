import { z } from "zod";

import { decodeBase64Url, encodeBase64Url } from "@/domain/submissions/tokens";
import type { TokenKey } from "@/domain/submissions/tokens";

import type { IntakeStore } from "./store";

/**
 * The website's own token keys (Gate 5 setup record). The first request
 * that needs one creates 32 random bytes and keeps them in the private
 * store, so no signing key is configured anywhere and each environment's
 * store has its own. The first key signs; every listed key verifies, so a
 * rotation adds a key in front and keeps older links working until they
 * expire.
 */

export const signingKeysPath = "keys/signing.json";

const keyFileSchema = z.strictObject({
  keys: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9]{1,16}$/),
        secret: z.string().regex(/^[A-Za-z0-9_-]{43,}$/),
        created: z.iso.datetime(),
      }),
    )
    .min(1),
});

export type SigningKeyFile = z.infer<typeof keyFileSchema>;

export function newKeyFile(now: Date, id = "k1"): SigningKeyFile {
  return {
    keys: [
      {
        id,
        secret: encodeBase64Url(crypto.getRandomValues(new Uint8Array(32))),
        created: now.toISOString(),
      },
    ],
  };
}

function toKeys(file: SigningKeyFile): TokenKey[] {
  return file.keys.map((key) => {
    const secret = decodeBase64Url(key.secret);
    if (!secret || secret.length < 32) {
      throw new Error(`Signing key ${key.id} is malformed`);
    }
    return { id: key.id, secret };
  });
}

// Bound the lifetime of cached verification keys after an emergency reset.
const cache = new WeakMap<
  IntakeStore,
  { until: number; keys: Promise<TokenKey[]> }
>();

export async function rotateKeys(store: IntakeStore, revoke: boolean) {
  const previous = await store.readVersioned(signingKeysPath);
  const next = newKeyFile(
    new Date(),
    crypto.randomUUID().replaceAll("-", "").slice(0, 16),
  );
  if (previous && !revoke)
    next.keys.push(...keyFileSchema.parse(previous.value).keys);
  const result = await store.writeJson(
    signingKeysPath,
    next,
    previous
      ? { overwrite: true, ifVersion: previous.version }
      : { overwrite: false },
  );
  if (result !== "written")
    throw new Error("Signing keys changed during rotation");
  cache.delete(store);
  return { active: next.keys[0]!.id, retained: next.keys.length - 1 };
}

/** The store's keys, created on first use and cached for this instance. */
export function signingKeys(
  store: IntakeStore,
  now: () => Date = () => new Date(),
): Promise<TokenKey[]> {
  const cached = cache.get(store);
  let keys = cached && cached.until > Date.now() ? cached.keys : undefined;
  if (!keys) {
    keys = (async () => {
      const existing = await store.readJson(signingKeysPath);
      if (existing !== null) return toKeys(keyFileSchema.parse(existing));
      // Two instances may race; the store keeps whichever file came first.
      await store.writeJson(signingKeysPath, newKeyFile(now()), {
        overwrite: false,
      });
      const stored = await store.readJson(signingKeysPath);
      return toKeys(keyFileSchema.parse(stored));
    })();
    keys.catch(() => cache.delete(store));
    cache.set(store, { keys, until: Date.now() + 60_000 });
  }
  return keys;
}
