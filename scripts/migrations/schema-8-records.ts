/**
 * One-time migration from the schema-7 CSVs to schema-8 per-record JSON files
 * (ADR 0017, submission plan Gate 1). It reads both CSVs from a Git revision,
 * so it stays reproducible after the CSVs are deleted:
 *
 *   node --import tsx scripts/migrations/schema-8-records.ts --from cd05c9f
 *
 * Schema-8 values for existing records: every specimen is a `collection`
 * record identified by the curator, and inherits the identification confidence
 * that schema 7 stored on its taxon. Nothing else is inferred.
 */
import { execFileSync } from "node:child_process";

import { parse } from "csv-parse/sync";

import type { RawSpecimen, RawTaxon } from "../../src/domain/content/schemas";
import {
  rawSpecimenSchema,
  rawTaxonSchema,
  specimenHeaders,
  taxonHeaders,
} from "../../src/domain/content/schemas";
import {
  profileForTaxonSource,
  rawSpecimenToSource,
  rawTaxonToSourceChecked,
} from "../../src/domain/content/sources";
import { fromRepositoryRoot } from "../lib/paths";
import { writeSpecimenRecord, writeTaxonRecord } from "../lib/records";

const schema7TaxonHeaders = [
  ...taxonHeaders.slice(0, 5),
  "identification_confidence",
  ...taxonHeaders.slice(5),
];
const schema8SpecimenFields = new Set([
  "coordinate_generalization",
  "record_source",
  "submission_id",
  "identification_confidence",
  "identified_by",
  "contributor_credit",
]);
const schema7SpecimenHeaders = specimenHeaders.filter(
  (header) => !schema8SpecimenFields.has(header),
);

const revisionIndex = process.argv.indexOf("--from");
const revision =
  revisionIndex > 0 ? process.argv[revisionIndex + 1] : undefined;
if (!revision) {
  console.error(
    "Usage: node --import tsx scripts/migrations/schema-8-records.ts --from <revision>",
  );
  process.exit(1);
}

const taxonRows = readCsvAt(
  revision,
  "content/taxa/taxa.csv",
  schema7TaxonHeaders,
);
const specimenRows = readCsvAt(
  revision,
  "content/specimens/specimens.csv",
  schema7SpecimenHeaders,
);

const confidenceByTaxon = new Map<string, string>();
const taxonSources = new Map<
  string,
  ReturnType<typeof rawTaxonToSourceChecked>
>();
for (const row of taxonRows) {
  confidenceByTaxon.set(row.taxon_id!, row.identification_confidence!);
  const raw: RawTaxon = rawTaxonSchema.parse(
    Object.fromEntries(taxonHeaders.map((header) => [header, row[header]])),
  );
  const source = rawTaxonToSourceChecked(raw);
  taxonSources.set(source.taxon_id, source);
  console.log(`Wrote ${await writeTaxonRecord(source)}`);
}

for (const row of specimenRows) {
  const confidence = confidenceByTaxon.get(row.taxon_id!);
  if (!confidence) {
    throw new Error(
      `${row.specimen_id} links to unknown taxon ${row.taxon_id}`,
    );
  }
  const raw: RawSpecimen = rawSpecimenSchema.parse({
    ...Object.fromEntries(
      specimenHeaders.map((header) => [header, row[header] ?? ""]),
    ),
    record_source: "collection",
    submission_id: "",
    identification_confidence: confidence,
    identified_by: "curator",
    contributor_credit: "",
  });
  const source = rawSpecimenToSource(
    raw,
    profileForTaxonSource(taxonSources.get(raw.taxon_id)),
  );
  console.log(`Wrote ${await writeSpecimenRecord(source)}`);
}

console.log(
  `Migrated ${taxonRows.length} taxa and ${specimenRows.length} specimens from ${revision}.`,
);

function readCsvAt(
  rev: string,
  relativePath: string,
  expectedHeaders: readonly string[],
): Record<string, string>[] {
  const text = execFileSync("git", ["show", `${rev}:${relativePath}`], {
    cwd: fromRepositoryRoot(),
    encoding: "utf8",
  });
  const [header, ...rows] = parse(text, {
    bom: true,
    skip_empty_lines: true,
  }) as string[][];
  if (header?.join(",") !== expectedHeaders.join(",")) {
    throw new Error(
      `${relativePath} at ${rev} does not have the schema-7 header.`,
    );
  }
  return rows.map((cells) =>
    Object.fromEntries(
      expectedHeaders.map((name, index) => [name, (cells[index] ?? "").trim()]),
    ),
  );
}
