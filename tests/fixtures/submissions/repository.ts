import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { compileCollection } from "@/domain/content/compiler";
import { parseProfile } from "@/domain/content/profile";
import {
  mediaSourceSchema,
  taxonomySnapshotSchema,
} from "@/domain/content/schemas";
import type { MediaSource, TaxonomySnapshot } from "@/domain/content/schemas";
import {
  measurementFields,
  profileForTaxonSource,
  specimenSourceSchema,
  specimenSourceToRaw,
  taxonSourceSchema,
  taxonSourceToRaw,
} from "@/domain/content/sources";
import type {
  MeasurementField,
  SpecimenSource,
  TaxonSource,
} from "@/domain/content/sources";
import type { CompilationResult } from "@/domain/content/compiler";
import type {
  ComparisonReferenceRecord,
  MediaAsset,
} from "@/domain/content/types";

import rulesConfigJson from "../../../content/submissions/rules-config.json";
import {
  bordersByCode,
  countryBordersFileSchema,
} from "@/domain/submissions/borders";
import type { CountryBorders } from "@/domain/submissions/borders";
import { parseRulesConfig } from "@/domain/submissions/config";
import type { IngestFile } from "@/domain/submissions/ingest";

/** Test helpers that read the real repository; never imported by app code. */

/** Vitest runs from the repository root. */
const root = process.cwd();

export const rulesConfig = parseRulesConfig(rulesConfigJson);

/** Every country code's simplified border (LOC-OUTSIDE). */
export function loadCountryBorders(): CountryBorders {
  return bordersByCode(
    countryBordersFileSchema.parse(
      JSON.parse(
        readFileSync(
          path.join(root, "content/submissions/country-borders.json"),
          "utf8",
        ),
      ),
    ),
  );
}

function readJsonDirectory(directory: string): unknown[] {
  const absolute = path.join(root, directory);
  return readdirSync(absolute)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => JSON.parse(readFileSync(path.join(absolute, file), "utf8")));
}

export function loadTaxonSources(): TaxonSource[] {
  return readJsonDirectory("content/taxa").map((json) =>
    taxonSourceSchema.parse(json),
  );
}

export function loadSpecimenSources(): SpecimenSource[] {
  return readJsonDirectory("content/specimens").map((json) =>
    specimenSourceSchema.parse(json),
  );
}

export function loadMediaSources(): MediaSource[] {
  return readJsonDirectory("content/media").map((json) =>
    mediaSourceSchema.parse(json),
  );
}

function loadSnapshots(): TaxonomySnapshot[] {
  return readJsonDirectory("content/taxonomy/snapshots").map((json) =>
    taxonomySnapshotSchema.parse(json),
  );
}

function readGenerated<T>(file: string): T {
  return JSON.parse(
    readFileSync(path.join(root, ".generated", file), "utf8"),
  ) as T;
}

/**
 * Compiles the real collection plus ingest output, standing in for the
 * processed photos with media assets synthesized from the new declaration.
 * Throws the compiler's ValidationError when the result would not build.
 */
export function compileWithIngest(
  files: readonly IngestFile[],
): CompilationResult {
  const taxa = loadTaxonSources();
  const specimens = loadSpecimenSources();
  const mediaSources = loadMediaSources();
  const snapshots = loadSnapshots();
  const media = readGenerated<MediaAsset[]>("media-manifest.json");

  // Media last, so its specimen is already loaded.
  const ordered = [...files].sort(
    (left, right) =>
      Number(left.path.startsWith("content/media/")) -
      Number(right.path.startsWith("content/media/")),
  );
  for (const file of ordered) {
    const json = JSON.parse(file.contents);
    if (file.path.startsWith("content/taxa/"))
      taxa.push(taxonSourceSchema.parse(json));
    else if (file.path.startsWith("content/specimens/"))
      specimens.push(specimenSourceSchema.parse(json));
    else if (file.path.startsWith("content/taxonomy/snapshots/"))
      snapshots.push(taxonomySnapshotSchema.parse(json));
    else if (file.path.startsWith("content/media/")) {
      const declaration = mediaSourceSchema.parse(json);
      mediaSources.push(declaration);
      const specimen = specimens.find(
        (entry) => entry.specimen_id === declaration.specimen_id,
      )!;
      media.push(...synthesizeAssets(declaration, specimen));
    } else throw new Error(`Unexpected ingest file ${file.path}`);
  }

  const taxonById = new Map(taxa.map((taxon) => [taxon.taxon_id, taxon]));
  const profilesDirectory = path.join(root, "content/profiles");
  return compileCollection({
    taxa: taxa.map((taxon) => ({
      data: taxonSourceToRaw(taxon),
      source: `content/taxa/${taxon.taxon_id}.json`,
    })),
    specimens: specimens.map((specimen) => ({
      data: specimenSourceToRaw(
        specimen,
        profileForTaxonSource(taxonById.get(specimen.taxon_id)),
      ),
      source: `content/specimens/${specimen.specimen_id}.json`,
    })),
    profiles: readdirSync(profilesDirectory)
      .filter((file) => file.endsWith(".mdx"))
      .map((file) =>
        parseProfile(
          readFileSync(path.join(profilesDirectory, file), "utf8"),
          `content/profiles/${file}`,
        ),
      ),
    media,
    mediaSources,
    comparisonReferences: readGenerated<ComparisonReferenceRecord[]>(
      "comparison-reference-manifest.json",
    ),
    taxonomySnapshots: snapshots,
  });
}

function synthesizeAssets(
  declaration: MediaSource,
  specimen: SpecimenSource,
): MediaAsset[] {
  const bounds = { x: 100, y: 100, width: 2800, height: 1800 };
  return declaration.assets.map((asset) => {
    const calibration = asset.comparison_calibration;
    return {
      specimenId: declaration.specimen_id,
      view: asset.view,
      width: 3000,
      height: 2000,
      bytes: 1_000_000,
      subjectBounds: bounds,
      orientation: asset.view === "lateral" ? asset.orientation : null,
      comparisonCalibration: calibration
        ? {
            measurementKey: measurementFields[
              calibration.measurement as MeasurementField
            ] as never,
            span: calibration.span as never,
            pixelSpan:
              calibration.span.kind === "subject-bounds-height"
                ? bounds.height
                : bounds.width,
          }
        : null,
      alt: asset.alt,
      credit: specimen.media_credit,
      rights: specimen.media_rights,
      quality: asset.quality ?? "standard",
      cutoutSource: asset.cutout_source,
      cutoutMethod: asset.cutout_method ?? null,
      publicPath: `/media/specimens/${declaration.specimen_id}/${declaration.specimen_id}__${asset.view}.webp`,
    };
  });
}
