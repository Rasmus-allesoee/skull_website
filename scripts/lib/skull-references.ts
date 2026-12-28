import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import type { Diagnostic } from "../../src/domain/content/types";
import { ValidationError } from "../../src/domain/content/types";
import { compileSkullReferences } from "../../src/domain/statistics/compile";
import {
  skullReferenceSchema,
  type SkullReferenceSource,
} from "../../src/domain/statistics/schema";
import type { SkullReferences } from "../../src/domain/statistics/types";
import { fromRepositoryRoot } from "./paths";

/** Reads and validates every published source of reference measurements. */
export async function loadSkullReferences(
  taxonIds: ReadonlySet<string>,
): Promise<SkullReferences> {
  const directory = fromRepositoryRoot("content", "skull-references");
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".json"))
    .sort();
  const diagnostics: Diagnostic[] = [];
  const sources: SkullReferenceSource[] = [];
  for (const file of files) {
    const source = `content/skull-references/${file}`;
    const parsed = skullReferenceSchema.safeParse(
      JSON.parse(await readFile(path.join(directory, file), "utf8")),
    );
    if (!parsed.success)
      diagnostics.push(
        ...parsed.error.issues.map((issue) => ({
          source,
          field: issue.path.join("."),
          rule: issue.message,
          suggestion: "See docs/content_data_model.md section 21.",
        })),
      );
    else if (file !== `${parsed.data.reference_id}.json`)
      diagnostics.push({
        source,
        field: "reference_id",
        value: parsed.data.reference_id,
        rule: "The file name must match the reference ID",
        suggestion: `Rename the file to ${parsed.data.reference_id}.json.`,
      });
    else sources.push(parsed.data);
  }
  if (diagnostics.length)
    throw new ValidationError("Skull reference validation failed", diagnostics);
  return compileSkullReferences(sources, taxonIds);
}
