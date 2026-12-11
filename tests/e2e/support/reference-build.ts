import { readFileSync } from "node:fs";
import path from "node:path";

import type { CompiledCollection } from "../../../src/domain/content/types";
import { isReferenceOnly } from "../../../scripts/lib/reference-collection";

/**
 * Browser tests run on the tests' frozen reference collection, so a newly
 * published specimen never changes them (scripts/lib/reference-collection.ts).
 * Stops the run before it starts when the build holds later records.
 */
export default function requireReferenceBuild() {
  const file = path.join(process.cwd(), ".generated", "collection.json");
  let collection: CompiledCollection;
  try {
    collection = JSON.parse(readFileSync(file, "utf8")) as CompiledCollection;
  } catch {
    throw new Error("Browser tests need a build: run `pnpm build:e2e` first.");
  }
  if (!isReferenceOnly(collection)) {
    throw new Error(
      "Browser tests run on the reference collection, but this build has records published after it. Run `pnpm build:e2e` first; `pnpm build` makes the live site.",
    );
  }
}
