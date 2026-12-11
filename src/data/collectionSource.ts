import { readFileSync } from "node:fs";
import path from "node:path";

import type { CompiledCollection } from "@/domain/content/types";

/**
 * Reads the compiled collection that `pnpm content:build` writes. This is the
 * only place that reads it, so unit tests can swap in their frozen reference
 * collection (`scripts/lib/reference-collection.ts`) for every loader at once.
 */
export function readCompiledCollection(): CompiledCollection {
  return JSON.parse(
    readFileSync(
      path.join(process.cwd(), ".generated", "collection.json"),
      "utf8",
    ),
  ) as CompiledCollection;
}
