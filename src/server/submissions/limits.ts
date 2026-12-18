import { createHmac } from "node:crypto";
import type { TokenKey } from "@/domain/submissions/tokens";
import type { IntakeStore } from "./store";

const hour = 3_600_000;
const digest = (key: TokenKey, address: string) =>
  createHmac("sha256", key.secret)
    .update("intake-limit:" + address)
    .digest("hex");

// A conditional write commits the attempt before returning a result. Never
// rely on process memory for a ceiling shared by multiple deployments.
async function count(
  store: IntakeStore,
  path: string,
  maximum: number,
  close = false,
) {
  for (let attempt = 0; attempt < maximum; attempt++) {
    const read = await store.readVersioned(path);
    const used = read ? Number(read.value) : 0;
    if (!Number.isSafeInteger(used) || used < 0 || used >= maximum)
      return false;
    const result = await store.writeJson(
      path,
      close ? maximum : used + 1,
      read
        ? { overwrite: true, ifVersion: read.version }
        : { overwrite: false },
    );
    if (result === "written") return true;
  }
  return false;
}

export function allowCode(
  store: IntakeStore,
  key: TokenKey,
  email: string,
  now: Date,
) {
  return count(
    store,
    `limits/code/${Math.floor(now.getTime() / hour)}/${digest(key, email)}.json`,
    3,
  );
}

export function allowGuess(
  store: IntakeStore,
  nonce: string,
  correct: boolean,
) {
  return count(store, `limits/guess/${nonce}.json`, 5, correct);
}

// Reserve before issuing upload rights. Only daily Maintenance frees a
// slot, after the upload token expires and no active submission owns it.
export async function reserveSubmission(
  store: IntakeStore,
  key: TokenKey,
  email: string,
  id: string,
) {
  const prefix = `limits/open/${digest(key, email)}/`;
  for (let slot = 0; slot < 5; slot++) {
    const path = prefix + slot + ".json";
    const current = await store.readJson(path);
    if (current === id) return true;
    if (
      current === null &&
      (await store.writeJson(path, id, { overwrite: false })) === "written"
    )
      return true;
  }
  return false;
}

export async function cleanLimits(
  store: IntakeStore,
  now: number,
  active: Set<string>,
) {
  const expired: string[] = [];
  for (const file of await store.list("limits/")) {
    if (now - file.uploadedAt.getTime() < 3 * hour) continue;
    if (file.pathname.startsWith("limits/open/")) {
      const id = await store.readJson(file.pathname);
      if (typeof id !== "string" || active.has(id)) continue;
    }
    expired.push(file.pathname);
  }
  if (expired.length) await store.remove(expired);
}
