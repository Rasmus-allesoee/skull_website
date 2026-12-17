import { copyFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import {
  imageLoaderSizes,
  localVariantPrefix,
  photoVariantQuality,
} from "../../src/config/photos";
import { fromRepositoryRoot } from "./paths";

/**
 * Build-time variants of the site's own images under `public/media/`
 * (ADR 0021): `public/_img/{width}/media/…`, one for every width the image
 * loader asks for. A width at or above the image's own is a copy. Specimen
 * photos live on their host, and the 3D posters are never resized.
 * The output is ignored and rebuilt only when a source is newer.
 */
const skipped = new Set(["specimens", "models"]);

export async function writeLocalImageVariants(): Promise<{
  sources: number;
  written: number;
}> {
  const sourceRoot = fromRepositoryRoot("public", "media");
  const outputRoot = fromRepositoryRoot(
    "public",
    ...localVariantPrefix.split("/").filter(Boolean),
  );
  const widths = [
    ...imageLoaderSizes.imageSizes,
    ...imageLoaderSizes.deviceSizes,
  ];
  const entries = await readdir(sourceRoot, {
    recursive: true,
    withFileTypes: true,
  });
  const sources = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith(".webp") &&
        !skipped.has(
          path.relative(sourceRoot, entry.parentPath).split(path.sep)[0] ?? "",
        ),
    )
    .map((entry) => path.join(entry.parentPath, entry.name));

  const expected = new Set<string>();
  let written = 0;
  for (const source of sources) {
    const relative = path.relative(fromRepositoryRoot("public"), source);
    const sourceStats = await stat(source);
    let sourceWidth: number | null = null;
    for (const width of widths) {
      const target = path.join(outputRoot, String(width), relative);
      expected.add(target);
      const current = await stat(target).catch(() => null);
      if (current && current.mtimeMs >= sourceStats.mtimeMs) continue;
      sourceWidth ??= (await sharp(source).metadata()).width ?? 0;
      await mkdir(path.dirname(target), { recursive: true });
      if (width >= sourceWidth) {
        await copyFile(source, target);
      } else {
        await sharp(source, { failOn: "error" })
          .resize({ width })
          .webp({
            quality: photoVariantQuality,
            alphaQuality: 100,
            smartSubsample: true,
          })
          .toFile(target);
      }
      written += 1;
    }
  }

  // Variants of images that no longer exist.
  const outputs = await readdir(outputRoot, {
    recursive: true,
    withFileTypes: true,
  }).catch(() => []);
  for (const entry of outputs) {
    const file = path.join(entry.parentPath, entry.name);
    if (entry.isFile() && !expected.has(file)) await rm(file);
  }
  return { sources: sources.length, written };
}
