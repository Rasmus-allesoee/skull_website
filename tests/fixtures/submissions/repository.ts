import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { referenceSources } from "../../../scripts/lib/reference-collection";
import { currentPhotoHostOrigin } from "@/config/photos";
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

/**
 * The collection as it stood when the golden ingest cases were written
 * (Gate 2: 15 taxa, 18 specimens). Golden cases ingest against it, so a
 * specimen ingested later, such as the owner's harbour porpoise SPEC-0019,
 * does not shift the IDs their files are named by. Records are never
 * deleted, so this baseline stays reproducible from the repository.
 */
export const goldenBaseline = {
  lastTaxonId: "TAX-0015",
  lastSpecimenId: "SPEC-0018",
} as const;

export interface LoadOptions {
  /** Only the records in `goldenBaseline`. */
  baseline?: boolean;
}

/** IDs are zero-padded, so they compare as text. */
function inBaseline(id: string, last: string, options: LoadOptions) {
  return !options.baseline || id <= last;
}

export function loadTaxonSources(options: LoadOptions = {}): TaxonSource[] {
  return (
    options.baseline
      ? referenceSources().taxa
      : readJsonDirectory("content/taxa")
  )
    .map((json) => taxonSourceSchema.parse(json))
    .filter((taxon) =>
      inBaseline(taxon.taxon_id, goldenBaseline.lastTaxonId, options),
    );
}

export function loadSpecimenSources(
  options: LoadOptions = {},
): SpecimenSource[] {
  return (
    options.baseline
      ? referenceSources().specimens
      : readJsonDirectory("content/specimens")
  )
    .map((json) => specimenSourceSchema.parse(json))
    .filter((specimen) =>
      inBaseline(specimen.specimen_id, goldenBaseline.lastSpecimenId, options),
    );
}

export function loadMediaSources(options: LoadOptions = {}): MediaSource[] {
  return readJsonDirectory("content/media")
    .map((json) => mediaSourceSchema.parse(json))
    .filter((source) =>
      inBaseline(source.specimen_id, goldenBaseline.lastSpecimenId, options),
    );
}

function loadSnapshots(options: LoadOptions): TaxonomySnapshot[] {
  return readJsonDirectory("content/taxonomy/snapshots")
    .map((json) => taxonomySnapshotSchema.parse(json))
    .filter((snapshot) =>
      inBaseline(snapshot.query.taxon_id, goldenBaseline.lastTaxonId, options),
    );
}

function readGenerated<T>(file: string): T {
  return JSON.parse(
    readFileSync(path.join(root, ".generated", file), "utf8"),
  ) as T;
}

/**
 * Compiles the real collection (or its golden baseline) plus ingest output,
 * standing in for the processed photos with media assets synthesized from
 * the new declaration. Throws the compiler's ValidationError when the
 * result would not build.
 */
export function compileWithIngest(
  files: readonly IngestFile[],
  options: LoadOptions = {},
): CompilationResult {
  const taxa = loadTaxonSources(options);
  const specimens = loadSpecimenSources(options);
  const mediaSources = loadMediaSources(options);
  const snapshots = loadSnapshots(options);
  const media = readGenerated<MediaAsset[]>("media-manifest.json").filter(
    (asset) =>
      inBaseline(asset.specimenId, goldenBaseline.lastSpecimenId, options),
  );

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
      // A file on the photo host, as publication records it (ADR 0021).
      publicPath: `${currentPhotoHostOrigin}/specimens/${declaration.specimen_id}/${asset.view}-000000000000/3000.webp`,
    };
  });
}
