import { readFileSync } from "node:fs";
import path from "node:path";

import { getCollection } from "@/data/collection";
import { getMeasurementReference } from "@/data/measurements";
import { measurementDefinitions } from "@/domain/content/types";
import { methodologyDefinitionNumbers } from "@/domain/methodology/links";
import type { MethodologyDefinitions } from "@/domain/methodology/links";
import { parseRulesConfig } from "@/domain/submissions/config";
import { collectionTaxaFromCollection } from "@/domain/submissions/identification";
import type { PickerTaxon } from "@/domain/submissions/identification";
import type { ReferenceRanges } from "@/domain/submissions/plausibility";
import type { PublishedPhotoFingerprints } from "@/domain/submissions/rules/types";

/**
 * Build-time inputs for the submission form: the reviewed thresholds, the
 * collection's taxa with their search names, the generated reference ranges
 * and published-photo fingerprints, and the reviewed measurement
 * definitions. They are embedded in the static page, so the form checks
 * everything offline except name searches and map tiles.
 */
export function getSubmissionFormData() {
  const collection = getCollection();
  const summaries = collectionTaxaFromCollection(collection);
  const taxa = new Map(collection.taxa.map((taxon) => [taxon.taxonId, taxon]));
  const lateral = new Map(
    collection.media
      .filter((asset) => asset.view === "lateral")
      .map((asset) => [asset.specimenId, asset]),
  );
  const pickerTaxa: PickerTaxon[] = summaries.map((taxon) => {
    const record = taxa.get(taxon.taxonId);
    const photo = record ? lateral.get(record.defaultSpecimenId) : undefined;
    return {
      ...taxon,
      danishName: record?.names.danish ?? null,
      aliases: record?.names.aliases ?? [],
      thumbnail: photo
        ? {
            src: photo.publicPath,
            width: photo.width,
            height: photo.height,
            subject: photo.subjectBounds,
          }
        : null,
    };
  });

  const read = (...segments: string[]) =>
    JSON.parse(readFileSync(path.join(process.cwd(), ...segments), "utf8"));
  const config = parseRulesConfig(
    read("content", "submissions", "rules-config.json"),
  );
  const ranges = read(
    ".generated",
    "submission-reference-ranges-v1.json",
  ) as ReferenceRanges;
  const publishedPhotos = read(
    ".generated",
    "submission-photo-fingerprints-v1.json",
  ) as PublishedPhotoFingerprints;

  const reference = getMeasurementReference();
  const methodologyDefinitions: MethodologyDefinitions = {};
  for (const [key, number] of Object.entries(methodologyDefinitionNumbers)) {
    const definition = reference.definitions.find(
      (entry) => entry.number === number,
    );
    if (definition && key in measurementDefinitions) {
      methodologyDefinitions[key as keyof typeof measurementDefinitions] =
        definition.description;
    }
  }

  return {
    config,
    pickerTaxa,
    ranges,
    publishedPhotos,
    methodologyDefinitions,
    methodologyDiagrams: reference.diagrams,
  };
}
