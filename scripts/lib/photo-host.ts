import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import {
  currentPhotoHostOrigin,
  photoVariantQuality,
} from "../../src/config/photos";
import {
  expectedVariantWidths,
  photoFilesSchema,
  photoFileUrl,
} from "../../src/domain/content/photoFiles";
import type {
  PhotoFile,
  PhotoFiles,
} from "../../src/domain/content/photoFiles";
import type { CanonicalView, Diagnostic } from "../../src/domain/content/types";
import {
  canonicalViews,
  formatDiagnostics,
  ValidationError,
} from "../../src/domain/content/types";
import {
  fingerprintGridSize,
  fingerprintSourceEdge,
} from "../../src/domain/submissions/photo-fingerprint";
import { boundsThresholdFor, inspectTransparentWebp } from "./media";
import { fromRepositoryRoot } from "./paths";
import { photoFolderName } from "./photo-folder";
import { outgoingPhotosDirectory } from "./specimen-derivatives";
import { fingerprintBytes } from "./submission-artifacts";

/**
 * Specimen photographs on the free static host (ADR 0021).
 *
 * A published photo is its master (as `writeSpecimenMaster` writes it) and
 * fixed WebP variants, in an immutable folder named after the master's
 * SHA-256 and the variant settings (`photo-folder.ts`). The private archive
 * repository holds exactly what the host
 * serves; every deployment is made from it and verified on the host before
 * any page refers to the files.
 */

/** The Cloudflare Worker that serves the photos: static assets only. */
export const photoHostName = "skull-collection-media";
/** The free plan allows 20,000 files per Worker version; keep a margin. */
export const maxPhotoHostFiles = 19_000;

/** `content/media-files/`: what was published, one file per specimen. */
export const photoFilesDirectory = fromRepositoryRoot("content", "media-files");

/**
 * A working copy of the private archive repository. The publish workflow
 * checks it out elsewhere and says so with `MEDIA_ARCHIVE_DIR`.
 */
export function photoArchiveDirectory(): string {
  return process.env.MEDIA_ARCHIVE_DIR
    ? path.resolve(process.env.MEDIA_ARCHIVE_DIR)
    : fromRepositoryRoot(".staging", "media-archive");
}

/** The settings a fingerprint was made with; a change needs new ones. */
export const fingerprintSettings = `${fingerprintGridSize}:${fingerprintSourceEdge}`;

const headers = [
  "/*",
  "  Access-Control-Allow-Origin: *",
  "  Access-Control-Expose-Headers: Content-Length, ETag",
  "  Timing-Allow-Origin: *",
  "  Cache-Control: public, max-age=31536000, immutable",
  "  Cross-Origin-Resource-Policy: cross-origin",
  "  X-Content-Type-Options: nosniff",
  "",
].join("\n");

const archiveConfig = {
  name: photoHostName,
  compatibility_date: "2026-12-01",
  workers_dev: true,
  assets: { directory: "./public", not_found_handling: "none" },
};

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * The archive's fixed files. The Worker serves `public/` as static assets
 * only: no script, so no billable requests and nothing that runs.
 */
export async function initPhotoArchive(archive = photoArchiveDirectory()) {
  await mkdir(path.join(archive, "public"), { recursive: true });
  await writeFile(
    path.join(archive, "wrangler.json"),
    `${JSON.stringify(archiveConfig, null, 2)}\n`,
  );
  await writeFile(path.join(archive, "public", "_headers"), headers);
  await writeFile(path.join(archive, ".gitignore"), ".wrangler/\n");
  await writeFile(
    path.join(archive, "README.md"),
    [
      "# Skull Collection photographs",
      "",
      "The published specimen photographs, exactly as the static host",
      `\`${photoHostName}\` serves them (ADR 0021 in the website repository).`,
      "",
      "Do not edit this repository by hand. The website's `pnpm media:publish`",
      "and the review repository's publish workflow add photos here, deploy",
      "the host from it and verify every file. A takedown deletes a photo's",
      "folder here, redeploys, and removes its record from the website.",
      "",
    ].join("\n"),
  );
}

/** Checks the archive is the reviewed static-assets-only Worker. */
export async function assertPhotoArchive(archive = photoArchiveDirectory()) {
  let config: unknown;
  try {
    config = JSON.parse(
      await readFile(path.join(archive, "wrangler.json"), "utf8"),
    );
  } catch {
    throw new Error(
      `No photo archive at ${archive}. Clone it with pnpm media:publish --setup, or set MEDIA_ARCHIVE_DIR.`,
    );
  }
  if (JSON.stringify(config) !== JSON.stringify(archiveConfig)) {
    throw new Error(
      "The archive's wrangler.json is not the reviewed static-assets-only configuration; scripts and bindings are forbidden.",
    );
  }
  if (
    (await readFile(path.join(archive, "public", "_headers"), "utf8")) !==
    headers
  ) {
    throw new Error("The archive's _headers file is not the reviewed one.");
  }
}

/** Every file the host would serve, relative to `public/`. */
export async function listArchiveFiles(
  archive = photoArchiveDirectory(),
): Promise<string[]> {
  const root = path.join(archive, "public");
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(root, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
    )
    .sort();
}

export async function readPhotoFiles(
  specimenId: string,
  recordsDirectory = photoFilesDirectory,
): Promise<PhotoFiles | null> {
  try {
    return photoFilesSchema.parse(
      JSON.parse(
        await readFile(
          path.join(recordsDirectory, `${specimenId}.json`),
          "utf8",
        ),
      ),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeIfMissing(target: string, bytes: Uint8Array) {
  try {
    const existing = await readFile(target);
    if (sha256(existing) !== sha256(bytes)) {
      throw new Error(
        `${target} already exists with other bytes; published files never change.`,
      );
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: "wx" });
  }
}

async function readIfPresent(target: string): Promise<Buffer | null> {
  try {
    return await readFile(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** A variant exactly as publication writes it. */
export async function writePhotoVariant(
  master: Uint8Array,
  width: number,
): Promise<{ data: Buffer; height: number }> {
  const { data, info } = await sharp(master, { failOn: "error" })
    .resize({ width, withoutEnlargement: true })
    .webp({
      quality: photoVariantQuality,
      alphaQuality: 100,
      smartSubsample: true,
    })
    .toBuffer({ resolveWithObject: true });
  return { data, height: info.height };
}

/**
 * Checks masters, writes them and their variants into the archive and
 * records them in `content/media-files/{SPEC-ID}.json`. Views not given keep
 * their record. A folder that already exists is reused as it is, so a
 * published file never changes.
 */
export async function preparePhotos(
  specimenId: string,
  masters: readonly { view: CanonicalView; file: string }[],
  archive = photoArchiveDirectory(),
  recordsDirectory = photoFilesDirectory,
): Promise<PhotoFiles> {
  await assertPhotoArchive(archive);
  const diagnostics: Diagnostic[] = [];
  const prepared: PhotoFile[] = [];
  for (const { view, file } of masters) {
    const label = path.relative(fromRepositoryRoot(), file);
    const inspected = await inspectTransparentWebp({
      absolutePath: file,
      relativePath: label,
      key: specimenId,
      diagnostics,
      includeHitPath: true,
      boundsThreshold: boundsThresholdFor(specimenId, view),
      missingSuggestion: "Write the master again, then prepare the photos.",
    });
    if (!inspected?.hitPath) continue;
    const bytes = await readFile(file);
    const digest = sha256(bytes);
    const folder = `specimens/${specimenId}/${photoFolderName(view, digest)}`;
    const folderPath = path.join(archive, "public", ...folder.split("/"));
    await writeIfMissing(
      path.join(folderPath, `${inspected.width}.webp`),
      bytes,
    );
    const variants: PhotoFile["variants"] = [];
    for (const width of expectedVariantWidths(inspected.width)) {
      const target = path.join(folderPath, `${width}.webp`);
      const existing = await readIfPresent(target);
      const data = existing ?? (await writePhotoVariant(bytes, width)).data;
      if (!existing) await writeIfMissing(target, data);
      const metadata = await sharp(data).metadata();
      variants.push({
        width,
        height: metadata.height!,
        bytes: data.length,
        sha256: sha256(data),
      });
    }
    const fingerprint = await fingerprintBytes(bytes);
    prepared.push({
      view,
      path: folder,
      width: inspected.width,
      height: inspected.height,
      bytes: bytes.length,
      sha256: digest,
      subject_bounds: inspected.subjectBounds,
      hit_path: inspected.hitPath,
      fingerprint: { settings: fingerprintSettings, ...fingerprint },
      variants,
    });
  }
  if (diagnostics.length > 0) {
    throw new ValidationError("A photo is not ready to publish", diagnostics);
  }

  const existing = await readPhotoFiles(specimenId, recordsDirectory);
  const views = new Set(prepared.map((photo) => photo.view));
  const record: PhotoFiles = photoFilesSchema.parse({
    schema_version: 1,
    specimen_id: specimenId,
    origin: existing?.origin ?? currentPhotoHostOrigin,
    photos: [
      ...(existing?.photos.filter((photo) => !views.has(photo.view)) ?? []),
      ...prepared,
    ].sort(
      (a, b) => canonicalViews.indexOf(a.view) - canonicalViews.indexOf(b.view),
    ),
  });
  await mkdir(recordsDirectory, { recursive: true });
  await writeFile(
    path.join(recordsDirectory, `${specimenId}.json`),
    `${JSON.stringify(record, null, 2)}\n`,
  );
  return record;
}

/** The masters waiting in `.staging/photos/outgoing/{SPEC-ID}/`. */
export async function outgoingMasters(
  specimenId: string,
  directory = path.join(outgoingPhotosDirectory, specimenId),
): Promise<{ view: CanonicalView; file: string }[]> {
  const pattern = new RegExp(
    `^${specimenId}__(${canonicalViews.join("|")})\\.webp$`,
  );
  let files: string[];
  try {
    files = await readdir(directory);
  } catch {
    return [];
  }
  return files
    .flatMap((file) => {
      const match = pattern.exec(file);
      return match
        ? [
            {
              view: match[1] as CanonicalView,
              file: path.join(directory, file),
            },
          ]
        : [];
    })
    .sort(
      (a, b) => canonicalViews.indexOf(a.view) - canonicalViews.indexOf(b.view),
    );
}

/** Checks every recorded file is in the archive with its recorded bytes. */
export async function checkArchiveHasPhotos(
  records: readonly PhotoFiles[],
  archive = photoArchiveDirectory(),
) {
  const problems: string[] = [];
  for (const record of records) {
    for (const photo of record.photos) {
      for (const file of [
        { width: photo.width, sha256: photo.sha256 },
        ...photo.variants,
      ]) {
        const target = path.join(
          archive,
          "public",
          ...photo.path.split("/"),
          `${file.width}.webp`,
        );
        const bytes = await readIfPresent(target);
        if (!bytes || sha256(bytes) !== file.sha256) {
          problems.push(`${photo.path}/${file.width}.webp`);
        }
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `The archive is missing or has other bytes for ${problems.length} recorded file(s): ${problems.slice(0, 5).join(", ")}`,
    );
  }
}

/**
 * Uploads the archive with `wrangler deploy` (static assets only). Wrangler
 * uploads only files the host does not have yet.
 */
export async function deployPhotoHost(options: {
  archive?: string;
  dryRun?: boolean;
}) {
  const archive = options.archive ?? photoArchiveDirectory();
  await assertPhotoArchive(archive);
  const files = await listArchiveFiles(archive);
  if (files.length > maxPhotoHostFiles) {
    throw new Error(
      `The host would serve ${files.length} files; the free plan allows 20,000 per Worker version. Add the next host (ADR 0021) before publishing more.`,
    );
  }
  for (const file of files) {
    if (file === "_headers") continue;
    if (
      !/^specimens\/SPEC-\d{4,}\/[a-z-]+-[0-9a-f]{12}\/\d+\.webp$/.test(file)
    ) {
      throw new Error(`Unexpected file in the archive: ${file}`);
    }
    if (
      (await stat(path.join(archive, "public", file))).size >
      25 * 1024 * 1024
    ) {
      throw new Error(`${file} is over the 25 MiB per-file limit.`);
    }
  }
  const outdir = path.join(archive, ".wrangler", "dry-run");
  await run(
    "pnpm",
    [
      "exec",
      "wrangler",
      "deploy",
      "--config",
      path.join(archive, "wrangler.json"),
      ...(options.dryRun ? ["--dry-run", "--outdir", outdir] : []),
    ],
    { WRANGLER_SEND_METRICS: "false" },
  );
  return { files: files.length };
}

async function run(
  command: string,
  args: string[],
  env: Record<string, string> = {},
  cwd = fromRepositoryRoot(),
) {
  const child = spawn(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${command} ${args[0]} exited with ${code}`)),
    );
  });
}

/** Commits and pushes the archive's new or removed files, if any. */
export async function commitPhotoArchive(
  message: string,
  archive = photoArchiveDirectory(),
) {
  await run("git", ["add", "-A"], {}, archive);
  const changed = await new Promise<boolean>((resolve, reject) => {
    const child = spawn("git", ["diff", "--cached", "--quiet"], {
      cwd: archive,
    });
    child.once("error", reject);
    child.once("exit", (code) => resolve(code === 1));
  });
  if (!changed) return false;
  await run("git", ["commit", "-q", "-m", message], {}, archive);
  await run("git", ["push", "-q", "origin", "HEAD"], {}, archive);
  return true;
}

interface HostCheck {
  url: string;
  problem: string;
}

/**
 * Fetches every recorded file from its host and checks its bytes, type,
 * CORS and caching, and that a missing path is a real 404. New files can
 * take a few seconds to appear after a deployment, so a 404 is retried.
 */
export async function verifyPhotos(
  records: readonly PhotoFiles[],
  options: { attempts?: number } = {},
): Promise<{ files: number }> {
  const attempts = options.attempts ?? 12;
  const files = records.flatMap((record) =>
    record.photos.flatMap((photo) =>
      [{ width: photo.width, sha256: photo.sha256 }, ...photo.variants].map(
        (file) => ({
          url: photoFileUrl(record.origin, photo, file.width),
          sha256: file.sha256,
        }),
      ),
    ),
  );
  const problems: HostCheck[] = [];
  const queue = [...files];
  const check = async (file: { url: string; sha256: string }) => {
    for (let attempt = 1; ; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(file.url, { cache: "no-store" });
      } catch (error) {
        if (attempt < attempts) {
          await new Promise((resolve) => setTimeout(resolve, 5000));
          continue;
        }
        return `unreachable (${error instanceof Error ? error.message : error})`;
      }
      if (response.status === 404 && attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        continue;
      }
      if (response.status !== 200) return `HTTP ${response.status}`;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (sha256(bytes) !== file.sha256) return "other bytes than recorded";
      if (response.headers.get("content-type") !== "image/webp")
        return `type ${response.headers.get("content-type")}`;
      if (response.headers.get("access-control-allow-origin") !== "*")
        return "no CORS header";
      if (!response.headers.get("cache-control")?.includes("immutable"))
        return "not cached as immutable";
      return null;
    }
  };
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        const problem = await check(file);
        if (problem) problems.push({ url: file.url, problem });
      }
    }),
  );
  for (const origin of new Set(records.map((record) => record.origin))) {
    const missing = await fetch(
      `${origin}/specimens/SPEC-0000/lateral-000000000000/1.webp`,
      { cache: "no-store" },
    );
    if (missing.status !== 404) {
      problems.push({
        url: origin,
        problem: `a missing file answered ${missing.status}`,
      });
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `${problems.length} of ${files.length} file(s) failed on the host:\n${problems
        .slice(0, 10)
        .map((entry) => `  ${entry.url}: ${entry.problem}`)
        .join("\n")}`,
    );
  }
  return { files: files.length };
}

export function printPhotoHostError(error: unknown): never {
  if (error instanceof ValidationError) {
    console.error(error.message);
    console.error(formatDiagnostics(error.diagnostics));
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
}
