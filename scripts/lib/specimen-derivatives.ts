import { mkdir } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { fromRepositoryRoot } from "./paths";

/**
 * The public specimen master: sRGB, metadata stripped, at most 3,200 px on
 * the longest edge, WebP quality 90 with full alpha quality. Used by
 * `pnpm media:process` and `pnpm submissions:ingest`, so both produce
 * identical derivatives.
 */
export async function writeSpecimenMaster(
  input: string | Uint8Array,
  specimenId: string,
  view: string,
): Promise<string> {
  const outputDirectory = fromRepositoryRoot(
    "public",
    "media",
    "specimens",
    specimenId,
  );
  const outputPath = path.join(outputDirectory, `${specimenId}__${view}.webp`);
  await mkdir(outputDirectory, { recursive: true });
  await sharp(input, { failOn: "error" })
    .rotate()
    .toColourspace("srgb")
    .resize({
      width: 3200,
      height: 3200,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 90, alphaQuality: 100, smartSubsample: true })
    .toFile(outputPath);
  return outputPath;
}
