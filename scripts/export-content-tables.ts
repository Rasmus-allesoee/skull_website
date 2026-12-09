import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { specimenHeaders, taxonHeaders } from "../src/domain/content/schemas";
import { serializeContentTable } from "../src/domain/content/table";
import { printContentError } from "./lib/content";
import { fromRepositoryRoot } from "./lib/paths";
import { loadCanonicalRecords } from "./lib/records";

try {
  const { taxa, specimens } = await loadCanonicalRecords();
  const directory = fromRepositoryRoot(".generated", "tables");
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, "taxa.csv"),
    serializeContentTable(
      taxonHeaders,
      taxa.map((row) => row.data),
    ),
    "utf8",
  );
  await writeFile(
    path.join(directory, "specimens.csv"),
    serializeContentTable(
      specimenHeaders,
      specimens.map((row) => row.data),
    ),
    "utf8",
  );
  console.log(
    `Wrote read-only tables for ${taxa.length} taxa and ${specimens.length} specimens to .generated/tables/. Edit the JSON records, not these files.`,
  );
} catch (error) {
  printContentError(error);
}
