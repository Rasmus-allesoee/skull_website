import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ParsedRow } from "../../src/domain/content/csv";
import type { RawSpecimen, RawTaxon } from "../../src/domain/content/schemas";
import {
  rawSpecimenSchema,
  rawTaxonSchema,
} from "../../src/domain/content/schemas";
import {
  profileForTaxonSource,
  serializeSpecimenSource,
  serializeTaxonSource,
  specimenSourceSchema,
  specimenSourceToRaw,
  taxonSourceSchema,
  taxonSourceToRaw,
} from "../../src/domain/content/sources";
import type {
  SpecimenSource,
  TaxonSource,
} from "../../src/domain/content/sources";
import type { Diagnostic } from "../../src/domain/content/types";
import { ValidationError } from "../../src/domain/content/types";
import { fromRepositoryRoot } from "./paths";

export const taxonRecordDirectory = "content/taxa";
export const specimenRecordDirectory = "content/specimens";

export interface CanonicalRecords {
  /** Flat canonical field maps, one per file, in ID order. */
  taxa: ParsedRow<RawTaxon>[];
  specimens: ParsedRow<RawSpecimen>[];
  /** The validated per-record sources, keyed by ID. */
  taxonSources: Map<string, TaxonSource>;
  specimenSources: Map<string, SpecimenSource>;
}

/**
 * Loads every `content/taxa/TAX-*.json` and `content/specimens/SPEC-*.json`
 * file, validates it against the schema-8 source contract and converts it to
 * the flat field map the compiler consumes. All problems are reported together.
 */
export async function loadCanonicalRecords(): Promise<CanonicalRecords> {
  const diagnostics: Diagnostic[] = [];
  const taxonFiles = await readRecordFiles(
    taxonRecordDirectory,
    taxonSourceSchema,
    "taxon_id",
    diagnostics,
  );
  const specimenFiles = await readRecordFiles(
    specimenRecordDirectory,
    specimenSourceSchema,
    "specimen_id",
    diagnostics,
  );
  if (diagnostics.length > 0) {
    throw new ValidationError(
      "Canonical record validation failed",
      diagnostics,
    );
  }

  const taxonSources = new Map(
    taxonFiles.map(({ data }) => [data.taxon_id, data]),
  );
  const specimenSources = new Map(
    specimenFiles.map(({ data }) => [data.specimen_id, data]),
  );

  const taxa = taxonFiles.map(({ data, source }) => ({
    data: rawTaxonSchema.parse(taxonSourceToRaw(data)),
    source,
  }));
  const specimens = specimenFiles.map(({ data, source }) => ({
    data: rawSpecimenSchema.parse(
      specimenSourceToRaw(
        data,
        profileForTaxonSource(taxonSources.get(data.taxon_id)),
      ),
    ),
    source,
  }));

  return { taxa, specimens, taxonSources, specimenSources };
}

export async function writeTaxonRecord(source: TaxonSource): Promise<string> {
  const relativePath = `${taxonRecordDirectory}/${source.taxon_id}.json`;
  await writeFile(
    fromRepositoryRoot(relativePath),
    serializeTaxonSource(taxonSourceSchema.parse(source)),
    "utf8",
  );
  return relativePath;
}

export async function writeSpecimenRecord(
  source: SpecimenSource,
): Promise<string> {
  const relativePath = `${specimenRecordDirectory}/${source.specimen_id}.json`;
  await writeFile(
    fromRepositoryRoot(relativePath),
    serializeSpecimenSource(specimenSourceSchema.parse(source)),
    "utf8",
  );
  return relativePath;
}

async function readRecordFiles<T extends Record<string, unknown>>(
  relativeDirectory: string,
  schema: {
    safeParse: (input: unknown) =>
      | { success: true; data: T }
      | {
          success: false;
          error: { issues: { path: PropertyKey[]; message: string }[] };
        };
  },
  idField: keyof T & string,
  diagnostics: Diagnostic[],
): Promise<{ data: T; source: string }[]> {
  const directory = fromRepositoryRoot(relativeDirectory);
  const entries = (await readdir(directory)).sort();
  const records: { data: T; source: string }[] = [];

  for (const file of entries) {
    const source = `${relativeDirectory}/${file}`;
    if (!file.endsWith(".json")) {
      if (!file.startsWith(".")) {
        diagnostics.push({
          source,
          rule: "Only per-record JSON files belong in this directory",
          suggestion: "Move or remove the file.",
        });
      }
      continue;
    }

    let json: unknown;
    try {
      json = JSON.parse(await readFile(path.join(directory, file), "utf8"));
    } catch (error) {
      diagnostics.push({
        source,
        rule: error instanceof Error ? error.message : "Invalid JSON",
        suggestion: "Correct the JSON syntax and retry.",
      });
      continue;
    }

    const result = schema.safeParse(json);
    if (!result.success) {
      for (const issue of result.error.issues) {
        diagnostics.push({
          source,
          field: issue.path.map(String).join(".") || undefined,
          rule: issue.message,
          suggestion:
            "Follow the per-record source contract in docs/content_data_model.md.",
        });
      }
      continue;
    }

    const id = result.data[idField];
    if (file !== `${String(id)}.json`) {
      diagnostics.push({
        source,
        field: idField,
        value: id,
        rule: "Record filename must equal its immutable ID",
        suggestion: `Rename the file to ${String(id)}.json.`,
      });
      continue;
    }
    records.push({ data: result.data, source });
  }

  return records;
}
