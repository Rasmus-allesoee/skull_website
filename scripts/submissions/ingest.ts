import { readFile, rm, rmdir, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import {
  formatDiagnostics,
  ValidationError,
} from "../../src/domain/content/types";
import {
  IngestError,
  ingestProposal,
} from "../../src/domain/submissions/ingest";
import type { IngestResult } from "../../src/domain/submissions/ingest";
import {
  PackageError,
  readSubmissionPackage,
} from "../../src/domain/submissions/package";
import { toProposal } from "../../src/domain/submissions/schema";
import type {
  PhotoAnswer,
  SubmissionPayload,
} from "../../src/domain/submissions/schema";
import { canonicalViews } from "../../src/domain/content/types";
import { retakeTips } from "../../src/domain/submissions/cutout";
import type { CanonicalView } from "../../src/domain/content/types";
import { buildContent } from "../lib/content";
import { cutOutPhotos, cutoutChoices } from "../lib/cutout";
import type { CutoutChoice, PhotoCutout } from "../lib/cutout";
import { validatePublicMedia } from "../lib/media";
import { fromRepositoryRoot } from "../lib/paths";
import { loadCanonicalRecords } from "../lib/records";
import { writeSpecimenMaster } from "../lib/specimen-derivatives";
import {
  analysePhotoBytes,
  loadCountryBorders,
  loadRulesConfig,
  loadSubmissionArtifacts,
} from "../lib/submission-artifacts";

/**
 * `pnpm submissions:ingest <package.zip>` — package mode (plan section 3.1).
 *
 * Reads a submission package, re-checks every photo from its bytes, re-runs
 * every rule, and writes the canonical files and public WebP masters through
 * the same pure ingest function the hosted workflow will use. The new files
 * are validated with the full content build; on failure they are removed
 * again, so a failed ingest leaves the repository as it was.
 *
 * Photos with a background are cut out automatically (`scripts/lib/cutout.ts`,
 * after `pnpm submissions:cutout-setup`). A review sheet of every cut-out is
 * written to .staging/submissions/<submission ID>/review.jpg. Following the
 * owner's policy, a clean cut-out is used as is and an uncertain one on a
 * dark background with a rough edge; a cut-out that needs a new photo stops
 * ingest until the owner chooses, with `--cutout <view>=as-is`, `=rough-edge`
 * or `=reflection-cut`.
 */

const usage =
  "Usage: pnpm submissions:ingest <package.zip> [--source collection|community] [--today YYYY-MM-DD] [--cutout <view>=as-is|rough-edge|reflection-cut] [--dry-run]";

const argumentsList = process.argv.slice(2);
const packagePath = argumentsList.find(
  (argument) => !argument.startsWith("--") && !isFlagValue(argument),
);
const source = readOption("--source") ?? "collection";
const today = readOption("--today") ?? localDate();
const dryRun = argumentsList.includes("--dry-run");
const choices = readCutoutChoices();

if (
  !packagePath ||
  (source !== "collection" && source !== "community") ||
  !/^\d{4}-\d{2}-\d{2}$/.test(today) ||
  !choices
) {
  console.error(usage);
  process.exit(1);
}

const written: string[] = [];
try {
  const pkg = await readSubmissionPackage(
    new Uint8Array(await readFile(packagePath)),
  );
  const config = await loadRulesConfig();
  const verified = await verifyPhotos(
    pkg.payload,
    pkg.photos,
    config.photos.max_megapixels,
  );
  const { payload, cutouts } = await cutOut(verified, pkg.photos, config);
  const { ranges, fingerprints } = await loadSubmissionArtifacts().catch(() => {
    throw new Error(
      "Run pnpm content:build first: the reference ranges and photo fingerprints are missing.",
    );
  });
  const { taxonSources, specimenSources } = await loadCanonicalRecords();

  const proposal = toProposal(payload, {
    record_source: source,
    ...(cutouts.size > 0 && {
      cutouts: Object.fromEntries(
        [...cutouts].map(([view, cutout]) => [view, cutout.method]),
      ),
    }),
  });
  const result = ingestProposal(proposal, {
    today,
    config,
    taxa: [...taxonSources.values()],
    specimens: [...specimenSources.values()],
    ranges,
    publishedPhotos: fingerprints,
    borders: await loadCountryBorders(),
  });
  report(payload, result);
  if (dryRun) {
    for (const file of result.files) {
      console.log(`\n--- ${file.path}\n${file.contents}`);
    }
    console.log("Dry run: nothing was written.");
    process.exit(0);
  }

  for (const file of result.files) {
    const target = fromRepositoryRoot(file.path);
    await writeFile(target, file.contents, { encoding: "utf8", flag: "wx" });
    written.push(target);
  }
  for (const photo of result.photos) {
    written.push(
      await writeSpecimenMaster(
        cutouts.get(photo.view)?.png ?? pkg.photos.get(photo.file)!,
        result.specimenId,
        photo.view,
      ),
    );
  }

  await validatePublicMedia({ writeManifest: true });
  const build = await buildContent({ writeArtifact: true });
  console.log(
    `Ingested ${result.specimenId}${result.newTaxon ? ` and new taxon ${result.taxonId}` : ` into ${result.taxonId}`}. The content build passed with ${build.collection.specimens.length} specimens. Review the changes, then commit them.`,
  );
} catch (error) {
  for (const file of written.reverse()) {
    await rm(file, { force: true });
  }
  // The media folder of a new specimen is new too; remove it once empty.
  for (const directory of new Set(
    written
      .filter((file) =>
        file.includes(`${path.sep}media${path.sep}specimens${path.sep}`),
      )
      .map((file) => path.dirname(file)),
  )) {
    await rmdir(directory).catch(() => undefined);
  }
  if (written.length > 0) {
    console.error(`Removed the ${written.length} file(s) this ingest wrote.`);
  }
  if (error instanceof ValidationError) {
    console.error(formatDiagnostics(error.diagnostics));
  } else if (error instanceof IngestError || error instanceof PackageError) {
    console.error(error.message);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
}

/**
 * Cuts out every photo with a background and re-measures it from its
 * cut-out, so the photo-quality rules see the skull's exact outline and
 * IMG-CUTOUT reports the checks. Stops, before anything is written, when a
 * cut-out needs the owner's choice.
 */
async function cutOut(
  payload: SubmissionPayload,
  photos: Map<string, Uint8Array>,
  config: Awaited<ReturnType<typeof loadRulesConfig>>,
): Promise<{
  payload: SubmissionPayload;
  cutouts: Map<CanonicalView, PhotoCutout>;
}> {
  const answers = payload.answers.photos ?? {};
  const pending = canonicalViews.flatMap((view) => {
    const photo = answers[view];
    return photo && !photo.has_alpha
      ? [{ view, bytes: photos.get(photo.file)!, sha256: photo.sha256 }]
      : [];
  });
  const cutouts = new Map<CanonicalView, PhotoCutout>();
  if (pending.length === 0) return { payload, cutouts };

  const workDirectory = fromRepositoryRoot(
    ".staging",
    "submissions",
    payload.submission_id,
  );
  const results = await cutOutPhotos(pending, {
    workDirectory,
    config: config.photos.cutout,
    checker: config.photos.checker,
    choices: choices!,
  });
  const updated = { ...answers };
  for (const result of results) {
    cutouts.set(result.view, result);
    const photo = answers[result.view]!;
    const analysis = await analysePhotoBytes(result.png);
    updated[result.view] = {
      ...photo,
      fingerprint: analysis.fingerprint,
      subject: analysis.subject,
      quality: analysis.quality,
      cutout: {
        method: result.method,
        outcome: result.assessment.outcome,
        reasons: result.assessment.reasons,
        signals: result.assessment.signals,
      },
    } as never;
  }
  const sheet = path.relative(
    process.cwd(),
    path.join(workDirectory, "review.jpg"),
  );
  console.log(`Cut-outs: review them in ${sheet}`);
  for (const result of results) {
    console.log(
      `  ${result.view}: ${result.assessment.outcome}${result.assessment.reasons.length ? ` (${result.assessment.reasons.join(", ")})` : ""}, using ${result.choice ?? "nothing yet"}${result.trim.status === "trimmed" ? `, trimmed ${(result.trim.removed * 100).toFixed(1)}% (stands or reflections)` : ""}`,
    );
    if (result.assessment.outcome === "retake") {
      for (const reason of result.assessment.reasons) {
        if (reason !== "disagreement")
          console.log(`    Tip: ${retakeTips[reason]}`);
      }
    }
  }
  const undecided = results.filter((result) => result.choice === null);
  if (undecided.length > 0) {
    throw new IngestError(
      `${payload.submission_id}: ${undecided.length} cut-out(s) need a new photo or your choice. Look at ${sheet}, then either replace the photo, or re-run with ${undecided
        .map(
          (result) =>
            `--cutout ${result.view}=${result.assessment.reflection_row !== null ? "reflection-cut" : "as-is"}`,
        )
        .join(" ")} (choices: ${cutoutChoices.join(", ")}).`,
    );
  }
  return {
    payload: { ...payload, answers: { ...payload.answers, photos: updated } },
    cutouts,
  };
}

/**
 * Replaces what the package says about each photo with what its bytes say.
 * A mismatch in type, size or transparency means the package was altered or
 * built by a faulty client, so it is refused. The fingerprint, subject size
 * and quality statistics are always recomputed, because rules never trust
 * client-reported results.
 */
async function verifyPhotos(
  payload: SubmissionPayload,
  photos: Map<string, Uint8Array>,
  maxMegapixels: number,
): Promise<SubmissionPayload> {
  const types: Record<string, string> = {
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    heif: "image/heic",
  };
  const verified = { ...payload.answers.photos };
  for (const [view, photo] of Object.entries(payload.answers.photos ?? {}) as [
    keyof typeof verified,
    PhotoAnswer | undefined,
  ][]) {
    if (!photo) continue;
    const bytes = photos.get(photo.file)!;
    const metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: Math.round(maxMegapixels * 1_000_000),
    }).metadata();
    const actual = {
      media_type: types[metadata.format ?? ""] ?? `image/${metadata.format}`,
      width: metadata.autoOrient?.width ?? metadata.width,
      height: metadata.autoOrient?.height ?? metadata.height,
      has_alpha: Boolean(metadata.hasAlpha),
      frames: metadata.pages ?? 1,
    };
    for (const key of ["media_type", "width", "height", "has_alpha"] as const) {
      if (actual[key] !== photo[key]) {
        throw new PackageError(
          `${photo.file}: the package says ${key} is ${String(photo[key])}, but the file has ${String(actual[key])}.`,
        );
      }
    }
    const analysis = await analysePhotoBytes(bytes);
    verified[view] = {
      ...photo,
      frames: actual.frames,
      fingerprint: analysis.fingerprint,
      subject: analysis.subject,
      quality: analysis.quality,
    } as never;
  }
  return { ...payload, answers: { ...payload.answers, photos: verified } };
}

function report(payload: SubmissionPayload, result: IngestResult) {
  console.log(
    `${payload.submission_id} (revision ${payload.revision}), ruleset ${result.evaluation.ruleset}`,
  );
  if (payload.ruleset !== result.evaluation.ruleset) {
    console.log(
      `  The form checked it with ${payload.ruleset}; it was re-checked now.`,
    );
  }
  for (const finding of [
    ...result.evaluation.warnings,
    ...result.evaluation.tips,
  ]) {
    const state =
      finding.severity !== "warn"
        ? ""
        : result.evaluation.unacknowledged.includes(finding)
          ? " (not acknowledged)"
          : " (acknowledged)";
    console.log(
      `  ${finding.severity} ${finding.rule}${finding.field ? ` ${finding.field}` : ""}: ${finding.message}${state}`,
    );
  }
  for (const file of result.files) console.log(`  write ${file.path}`);
  for (const photo of result.photos) {
    console.log(
      `  write public/media/specimens/${result.specimenId}/${photo.target}.webp (from ${path.basename(photo.file)})`,
    );
  }
}

/** `--cutout lateral=rough-edge`, repeatable; null when one is malformed. */
function readCutoutChoices(): Partial<
  Record<CanonicalView, CutoutChoice>
> | null {
  const result: Partial<Record<CanonicalView, CutoutChoice>> = {};
  for (const [index, argument] of argumentsList.entries()) {
    if (argument !== "--cutout") continue;
    const [view, choice] = (argumentsList[index + 1] ?? "").split("=");
    if (
      !canonicalViews.includes(view as CanonicalView) ||
      !cutoutChoices.includes(choice as CutoutChoice)
    ) {
      return null;
    }
    result[view as CanonicalView] = choice as CutoutChoice;
  }
  return result;
}

function readOption(name: string) {
  const index = argumentsList.indexOf(name);
  return index < 0 ? undefined : argumentsList[index + 1];
}

function isFlagValue(argument: string) {
  const index = argumentsList.indexOf(argument);
  return (
    index > 0 &&
    ["--source", "--today", "--cutout"].includes(argumentsList[index - 1]!)
  );
}

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
