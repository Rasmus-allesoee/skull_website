import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { compileCollection } from "../../src/domain/content/compiler";
import { parseProfile } from "../../src/domain/content/profile";
import {
  mediaSourceSchema,
  taxonomySnapshotSchema,
} from "../../src/domain/content/schemas";
import type {
  CompiledCollection,
  Diagnostic,
} from "../../src/domain/content/types";
import {
  formatDiagnostics,
  ValidationError,
} from "../../src/domain/content/types";
import { buildCatalogSearchArtifact } from "../../src/domain/search/documents";
import { buildMapProjection } from "../../src/domain/map/projection";
import type { MeasurementReference } from "../../src/domain/methodology/types";
import type { HomeMediaManifest } from "../../src/domain/home/types";
import type { SkullReferences } from "../../src/domain/statistics/types";
import { validatePublicMedia } from "./media";
import type { PreparationGuide } from "../../src/domain/guides/guide";
import { loadPreparationGuide } from "./preparation";
import { loadHomeMedia } from "./home-media";
import {
  loadBirdMeasurementReference,
  loadMeasurementReference,
} from "./measurements";
import { fromRepositoryRoot } from "./paths";
import { buildModels } from "./models";
import { correctionBase } from "../../src/domain/submissions/correctionBase";
import { loadCanonicalRecords } from "./records";
import {
  referenceSources,
  toReferenceCollection,
} from "./reference-collection";
import { loadSkullReferences } from "./skull-references";
import { writeSubmissionArtifacts } from "./submission-artifacts";

export interface ContentBuildResult {
  collection: CompiledCollection;
  searchDocumentCount: number;
  mapRecordCount: number;
  mappedRecordCount: number;
  measurementReference: MeasurementReference;
  birdMeasurementReference: MeasurementReference;
  measurementMediaBytes: number;
  homeMedia: HomeMediaManifest;
  preparationGuide: PreparationGuide;
  skullReferences: SkullReferences;
  warnings: Diagnostic[];
}

export async function buildContent(options?: {
  writeArtifact?: boolean;
  /**
   * `reference` builds only the tests' frozen collection, for browser tests
   * (`scripts/lib/reference-collection.ts`). Never for a deployment.
   */
  collection?: "live" | "reference";
}): Promise<ContentBuildResult> {
  const { taxa, specimens, specimenSources } = await loadCanonicalRecords();
  const profiles = await loadProfiles();
  const mediaSources = await loadValidatedJsonDirectory(
    "content/media",
    mediaSourceSchema,
  );
  const taxonomySnapshots = await loadValidatedJsonDirectory(
    "content/taxonomy/snapshots",
    taxonomySnapshotSchema,
  );
  const { assets, photoFiles, comparisonReferences } =
    await validatePublicMedia({
      writeManifest: true,
    });
  const {
    reference: measurementReference,
    publicMediaBytes: measurementMediaBytes,
  } = await loadMeasurementReference();
  const homeMedia = await loadHomeMedia();
  const preparationGuide = await loadPreparationGuide();
  const compiled = compileCollection({
    taxa,
    specimens,
    profiles,
    media: assets,
    mediaSources,
    comparisonReferences,
    taxonomySnapshots,
  });
  const result =
    options?.collection === "reference"
      ? { ...compiled, collection: toReferenceCollection(compiled.collection) }
      : compiled;
  const birdMeasurementReference = await loadBirdMeasurementReference(
    result.collection,
  );
  const skullReferences = await loadSkullReferences(
    new Set(compiled.collection.taxa.map((taxon) => taxon.taxonId)),
  );
  const searchArtifact = buildCatalogSearchArtifact(result.collection);
  const mapProjection = buildMapProjection(result.collection);
  await buildModels(result.collection, options?.writeArtifact ?? false);

  if (options?.writeArtifact) {
    const generatedDirectory = fromRepositoryRoot(".generated");
    const publicGeneratedDirectory = fromRepositoryRoot("public", "generated");
    await mkdir(generatedDirectory, { recursive: true });
    await mkdir(publicGeneratedDirectory, { recursive: true });
    await writeFile(
      path.join(generatedDirectory, "collection.json"),
      `${JSON.stringify(result.collection, null, 2)}\n`,
      "utf8",
    );
    await writeFile(
      path.join(generatedDirectory, "preparation-guide-v1.json"),
      `${JSON.stringify(preparationGuide, null, 2)}\n`,
      "utf8",
    );
    const serializedSearchArtifact = `${JSON.stringify(searchArtifact, null, 2)}\n`;
    await writeFile(
      path.join(generatedDirectory, "search-documents.json"),
      serializedSearchArtifact,
      "utf8",
    );
    await writeFile(
      path.join(publicGeneratedDirectory, "catalog-search-v1.json"),
      serializedSearchArtifact,
      "utf8",
    );
    await writeFile(
      path.join(generatedDirectory, "map-records-v2.json"),
      `${JSON.stringify(mapProjection, null, 2)}\n`,
      "utf8",
    );
    await writeFile(
      path.join(generatedDirectory, "measurement-reference-v1.json"),
      `${JSON.stringify(measurementReference, null, 2)}\n`,
      "utf8",
    );
    await writeFile(
      path.join(generatedDirectory, "bird-measurement-reference-v1.json"),
      `${JSON.stringify(birdMeasurementReference, null, 2)}\n`,
      "utf8",
    );
    await writeFile(
      path.join(generatedDirectory, "skull-references-v1.json"),
      `${JSON.stringify(skullReferences)}\n`,
      "utf8",
    );
    await writeFile(
      path.join(generatedDirectory, "home-media-v1.json"),
      `${JSON.stringify(homeMedia, null, 2)}\n`,
      "utf8",
    );
    const correctionSources =
      options?.collection === "reference"
        ? new Map(referenceSources().specimens.map((s) => [s.specimen_id, s]))
        : specimenSources;
    const bases = result.collection.specimens
      .filter((s) => s.publicationStatus === "published")
      .map((s) => correctionBase(correctionSources.get(s.specimenId)!));
    await writeFile(
      path.join(generatedDirectory, "correction-bases.json"),
      JSON.stringify(
        Object.fromEntries(bases.map((base) => [base.specimen_id, base])),
      ),
    );
    await writeSubmissionArtifacts(result.collection, photoFiles);
  }

  return {
    ...result,
    searchDocumentCount: searchArtifact.documents.length,
    mapRecordCount: mapProjection.records.length,
    mappedRecordCount: mapProjection.geoJson.features.length,
    measurementReference,
    birdMeasurementReference,
    measurementMediaBytes,
    homeMedia,
    preparationGuide,
    skullReferences,
  };
}

async function loadProfiles() {
  const directory = fromRepositoryRoot("content", "profiles");
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".mdx"))
    .sort();
  return Promise.all(
    files.map(async (file) =>
      parseProfile(
        await readFile(path.join(directory, file), "utf8"),
        `content/profiles/${file}`,
      ),
    ),
  );
}

async function loadValidatedJsonDirectory<T>(
  relativeDirectory: string,
  schema: {
    safeParse: (input: unknown) =>
      | { success: true; data: T }
      | {
          success: false;
          error: { issues: { path: PropertyKey[]; message: string }[] };
        };
  },
): Promise<T[]> {
  const directory = fromRepositoryRoot(relativeDirectory);
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".json"))
    .sort();
  const diagnostics: Diagnostic[] = [];
  const values: T[] = [];

  for (const file of files) {
    const source = `${relativeDirectory}/${file}`;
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
    if (result.success) {
      values.push(result.data);
    } else {
      for (const issue of result.error.issues) {
        diagnostics.push({
          source,
          field: issue.path.map(String).join("."),
          rule: issue.message,
          suggestion: "Use the documented reviewed source schema.",
        });
      }
    }
  }

  if (diagnostics.length > 0) {
    throw new ValidationError("JSON source validation failed", diagnostics);
  }
  return values;
}

export function printContentError(error: unknown): never {
  if (error instanceof ValidationError) {
    console.error(formatDiagnostics(error.diagnostics));
    process.exit(1);
  }
  throw error;
}
