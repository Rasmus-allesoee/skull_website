import { validatePublicMedia, printValidationError } from "./lib/media";
import { loadMeasurementReference } from "./lib/measurements";
import { loadPreparationMedia } from "./lib/preparation";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import {
  photoExamples,
  qualityExamples,
} from "../src/domain/submissions/photoViews";
import { fromRepositoryRoot } from "./lib/paths";
import { loadHomeMedia } from "./lib/home-media";

try {
  const result = await validatePublicMedia({ writeManifest: true });
  const methodology = await loadMeasurementReference();
  const preparation = await loadPreparationMedia();
  console.log(
    `Preparation media: ${preparation.length} validated derivatives.`,
  );
  const examples = [
    ...Object.values(photoExamples),
    ...Object.values(qualityExamples),
  ];
  let exampleBytes = 0;
  for (const src of examples) {
    const file = await readFile(fromRepositoryRoot("public", src.slice(1)));
    const meta = await sharp(file, { failOn: "error" }).metadata();
    if (
      meta.format !== "webp" ||
      meta.width !== 762 ||
      meta.height !== 508 ||
      meta.exif ||
      meta.icc ||
      meta.iptc ||
      meta.xmp ||
      (meta.pages ?? 1) !== 1
    ) {
      throw new Error(
        src +
          ": expected a single metadata-free 762 × 508 WebP photo illustration.",
      );
    }
    exampleBytes += file.length;
  }
  const homeMedia = await loadHomeMedia();
  const homeMediaBytes = homeMedia.assets.reduce(
    (total, asset) => total + asset.bytes,
    0,
  );
  console.log(
    `Media validation passed: ${result.assets.length} specimen photos published to their host and recorded in content/media-files/ (ADR 0021); committed: ${result.comparisonReferences.length} comparison reference, ${methodology.reference.diagrams.length} methodology images, ${homeMedia.assets.length} Home assets, ${examples.length} photo guide examples and ${preparation.length} preparation assets, ${((result.totalBytes + exampleBytes + methodology.publicMediaBytes + homeMediaBytes + preparation.reduce((total, asset) => total + asset.bytes, 0)) / 1024 / 1024).toFixed(2)} MiB, no EXIF/IPTC/XMP metadata.`,
  );
} catch (error) {
  printValidationError(error);
}
