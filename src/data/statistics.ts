import { readFileSync } from "node:fs";
import path from "node:path";

import type { SkullReferences } from "@/domain/statistics/types";

let references: SkullReferences | undefined;

/** The compiled reference measurements that `pnpm content:build` writes. */
export function getSkullReferences(): SkullReferences {
  references ??= JSON.parse(
    readFileSync(
      path.join(process.cwd(), ".generated", "skull-references-v1.json"),
      "utf8",
    ),
  ) as SkullReferences;
  return references;
}
