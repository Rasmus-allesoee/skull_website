import { writeFile } from "node:fs/promises";

import { classifyTaxonomyMatch } from "../src/domain/content/compiler";
import { taxonomySnapshotSchema } from "../src/domain/content/schemas";
import {
  gbifMatchEndpoint,
  gbifMatchResponseSchema,
  gbifMatchUrl,
  gbifRankFor,
  mapGbifMatch,
} from "../src/domain/taxonomy/gbif";
import type { GbifMatchQuery } from "../src/domain/taxonomy/gbif";
import { fromRepositoryRoot } from "./lib/paths";
import { loadCanonicalRecords } from "./lib/records";

const taxonId = readArgument("--taxon-id");
const dryRun = process.argv.includes("--dry-run");
if (!taxonId) {
  console.error(
    "Usage: pnpm taxonomy:refresh -- --taxon-id TAX-0001 [--dry-run]",
  );
  process.exit(1);
}

try {
  const { taxa } = await loadCanonicalRecords();
  const taxon = taxa.find((row) => row.data.taxon_id === taxonId);
  if (!taxon) throw new Error(`No taxon found for ${taxonId}.`);

  // Rank, kingdom and class hints keep homonyms in other groups out of the
  // match; GBIF v1 had no class hint and matched names alone.
  const query: GbifMatchQuery = {
    scientificName: taxon.data.scientific_name,
    taxonRank: gbifRankFor(taxon.data.taxon_rank),
    kingdom: "Animalia",
    className: taxon.data.class_name || undefined,
  };
  const response = await fetch(gbifMatchUrl(query), {
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`GBIF returned ${response.status} ${response.statusText}.`);
  }
  const match = mapGbifMatch(
    gbifMatchResponseSchema.parse(await response.json()),
  );
  const date = new Date().toISOString().slice(0, 10);
  const snapshotId = `GBIF-${date}-${taxonId}`;
  const snapshot = taxonomySnapshotSchema.parse({
    schema_version: 2,
    snapshot_id: snapshotId,
    provider: "GBIF Species Match API v2",
    endpoint: gbifMatchEndpoint,
    queried_on: date,
    query: {
      taxon_id: taxonId,
      scientific_name: query.scientificName,
      taxon_rank: query.taxonRank,
      kingdom: query.kingdom,
      ...(query.className ? { class: query.className } : {}),
    },
    match,
    review: {
      state: "pending",
      reviewed_on: "",
      notes: "",
    },
  });
  const classification = classifyTaxonomyMatch(snapshot.match);

  if (dryRun) {
    console.log(JSON.stringify(snapshot, null, 2));
    console.log(
      `Dry run: ${classification}; no source file or curated taxon field was changed.`,
    );
  } else {
    const output = fromRepositoryRoot(
      "content",
      "taxonomy",
      "snapshots",
      `${snapshotId}.json`,
    );
    await writeFile(output, `${JSON.stringify(snapshot, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
    console.log(
      `Wrote pending snapshot ${snapshotId} (${classification}). Review is required before linking or accepting it; the taxon record was not changed.`,
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

function readArgument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}
