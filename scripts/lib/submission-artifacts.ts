import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import type {
  CompiledCollection,
  MediaAsset,
} from "../../src/domain/content/types";
import { parseRulesConfig } from "../../src/domain/submissions/config";
import type { RulesConfig } from "../../src/domain/submissions/config";
import {
  fingerprintGridSize,
  fingerprintSourceEdge,
  photoFingerprint,
} from "../../src/domain/submissions/photo-fingerprint";
import type { PhotoFingerprint } from "../../src/domain/submissions/photo-fingerprint";
import { buildReferenceRanges } from "../../src/domain/submissions/plausibility";
import type { ReferenceRanges } from "../../src/domain/submissions/plausibility";
import type { PublishedPhotoFingerprints } from "../../src/domain/submissions/rules/types";
import { fromRepositoryRoot } from "./paths";

/**
 * Generated inputs for the submission rules (plan sections 5.3 and 5.4):
 * reference ranges from published measurements, and fingerprints of every
 * published photograph. Both are replaceable build output in `.generated/`.
 */
export const referenceRangesFile = "submission-reference-ranges-v1.json";
export const photoFingerprintsFile = "submission-photo-fingerprints-v1.json";

export async function loadRulesConfig(): Promise<RulesConfig> {
  return parseRulesConfig(
    JSON.parse(
      await readFile(
        fromRepositoryRoot("content", "submissions", "rules-config.json"),
        "utf8",
      ),
    ),
  );
}

export async function writeSubmissionArtifacts(
  collection: CompiledCollection,
): Promise<{
  ranges: ReferenceRanges;
  fingerprints: PublishedPhotoFingerprints;
}> {
  const directory = fromRepositoryRoot(".generated");
  await mkdir(directory, { recursive: true });
  const ranges = buildReferenceRanges(collection);
  const fingerprints = await buildPublishedPhotoFingerprints(collection.media);
  await writeFile(
    path.join(directory, referenceRangesFile),
    `${JSON.stringify(ranges, null, 2)}\n`,
    "utf8",
  );
  await writeFile(
    path.join(directory, photoFingerprintsFile),
    `${JSON.stringify(fingerprints, null, 2)}\n`,
    "utf8",
  );
  return { ranges, fingerprints };
}

/** Reads the generated artifacts written by the last content build. */
export async function loadSubmissionArtifacts(): Promise<{
  ranges: ReferenceRanges;
  fingerprints: PublishedPhotoFingerprints;
}> {
  const read = async (file: string) =>
    JSON.parse(await readFile(fromRepositoryRoot(".generated", file), "utf8"));
  return {
    ranges: (await read(referenceRangesFile)) as ReferenceRanges,
    fingerprints: (await read(
      photoFingerprintsFile,
    )) as PublishedPhotoFingerprints,
  };
}

const cacheFile = "submission-photo-fingerprint-cache.json";

/**
 * Fingerprints of published photos, in collection order. Decoding 104
 * photos takes several seconds, so results are cached by each file's
 * SHA-256 and the fingerprint settings; the cache is ignored build output.
 */
export async function buildPublishedPhotoFingerprints(
  media: readonly MediaAsset[],
): Promise<PublishedPhotoFingerprints> {
  const cachePath = fromRepositoryRoot(".generated", cacheFile);
  const settings = `${fingerprintGridSize}:${fingerprintSourceEdge}`;
  let cache: Record<string, PhotoFingerprint> = {};
  try {
    const stored = JSON.parse(await readFile(cachePath, "utf8")) as {
      settings: string;
      entries: Record<string, PhotoFingerprint>;
    };
    if (stored.settings === settings) cache = stored.entries;
  } catch {
    cache = {};
  }

  const nextCache: Record<string, PhotoFingerprint> = {};
  const photos: PublishedPhotoFingerprints["photos"] = [];
  const queue = [...media];
  const results = new Map<MediaAsset, PhotoFingerprint>();
  const worker = async () => {
    for (let asset = queue.shift(); asset; asset = queue.shift()) {
      const bytes = await readFile(
        fromRepositoryRoot(
          "public",
          ...asset.publicPath.split("/").filter(Boolean),
        ),
      );
      const digest = createHash("sha256").update(bytes).digest("hex");
      const fingerprint = cache[digest] ?? (await fingerprintBytes(bytes));
      nextCache[digest] = fingerprint;
      results.set(asset, fingerprint);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  for (const asset of media) {
    const fingerprint = results.get(asset)!;
    photos.push({
      specimen_id: asset.specimenId,
      view: asset.view,
      ...fingerprint,
    });
  }
  await writeFile(
    cachePath,
    `${JSON.stringify({ settings, entries: nextCache })}\n`,
    "utf8",
  );
  return { schema_version: 1, grid_size: fingerprintGridSize, photos };
}

/** Fingerprint of encoded image bytes, downscaled as the browser will. */
export async function fingerprintBytes(
  bytes: Uint8Array,
): Promise<PhotoFingerprint> {
  const { data, info } = await sharp(bytes, { failOn: "error" })
    .rotate()
    .resize({
      width: fingerprintSourceEdge,
      height: fingerprintSourceEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return photoFingerprint({
    data,
    width: info.width,
    height: info.height,
    channels: 4,
  });
}
