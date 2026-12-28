import { buildContent, printContentError } from "./lib/content";

try {
  // Browser tests build the frozen reference collection
  // (scripts/lib/reference-collection.ts); deployments never set this.
  const testCollection = process.env.SKULL_TEST_COLLECTION;
  if (testCollection !== undefined && testCollection !== "reference") {
    throw new Error(
      `SKULL_TEST_COLLECTION must be "reference" or unset, not "${testCollection}".`,
    );
  }
  const result = await buildContent({
    writeArtifact: true,
    collection: testCollection === "reference" ? "reference" : "live",
  });
  if (testCollection === "reference") {
    console.log(
      "Built the tests' reference collection, for browser tests only.",
    );
  }
  for (const warning of result.warnings) {
    console.warn(`Warning: ${warning.rule}: ${JSON.stringify(warning.value)}`);
  }
  const reviewedProfiles = result.collection.profiles.filter(
    (profile) => profile.reviewStatus === "reviewed",
  ).length;
  console.log(
    `Content build passed: ${result.collection.taxa.length} taxon, ${result.collection.specimens.length} specimen, ${result.collection.media.length} specimen media assets, ${result.searchDocumentCount} search documents, ${result.mapRecordCount} map records (${result.mappedRecordCount} mapped), ${result.collection.comparisonReferences.length} comparison reference, ${result.measurementReference.definitions.length} mammal and ${result.birdMeasurementReference.definitions.length} bird measurement definitions across ${result.measurementReference.occurrenceCount + result.birdMeasurementReference.occurrenceCount} overlays, ${result.preparationGuide.metadata.stages.length} preparation stages with ${result.preparationGuide.metadata.citations.length} references, ${result.skullReferences.groups.length} reference measurement groups from ${result.skullReferences.sources.length} sources, ${reviewedProfiles} reviewed profiles (${result.collection.profiles.length} source).`,
  );
} catch (error) {
  printContentError(error);
}
