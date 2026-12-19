import { readFile, rmdir } from "node:fs/promises";
import path from "node:path";
import { correctionMedia, IngestWrites } from "../lib/ingest-files";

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
import type { SubmissionPayload } from "../../src/domain/submissions/schema";
import { canonicalViews } from "../../src/domain/content/types";
import { retakeTips } from "../../src/domain/submissions/cutout";
import type { CanonicalView } from "../../src/domain/content/types";
import { buildContent } from "../lib/content";
import { cutoutChoices } from "../lib/cutout";
import type { CutoutChoice } from "../lib/cutout";
import { validatePublicMedia } from "../lib/media";
import { fromRepositoryRoot } from "../lib/paths";
import { loadCanonicalRecords } from "../lib/records";
import { outgoingMasters, preparePhotos } from "../lib/photo-host";
import {
  outgoingPhotosDirectory,
  writeSpecimenMaster,
} from "../lib/specimen-derivatives";
import { checkTaxonWithGbif } from "../../src/server/submissions/gbifCheck";
import { cutOutSubmission, verifyPhotos } from "../lib/submission-processing";
import {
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

const writes = new IngestWrites();
const written = writes.paths;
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

  const unchecked = toProposal(payload, {
    record_source: source,
    ...(cutouts.size > 0 && {
      cutouts: Object.fromEntries(
        [...cutouts].map(([view, cutout]) => [view, cutout.method]),
      ),
    }),
  });
  // A community package's identification and Red List status come from
  // GBIF itself, as in hosted publication (P7). The owner's own packages
  // keep the form's match.
  let proposal = unchecked;
  if (source === "community" || payload.answers.correction) {
    const checked = await checkTaxonWithGbif(
      unchecked,
      [...taxonSources.values()],
      { today },
    );
    for (const note of checked.notes) console.warn(`Note: ${note}`);
    proposal = checked.proposal;
  }
  const result = ingestProposal(proposal, {
    today,
    config,
    taxa: [...taxonSources.values()],
    specimens: [...specimenSources.values()],
    media: await correctionMedia(payload.answers.correction),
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

  for (const file of result.files) await writes.write(file);
  for (const photo of result.photos) {
    written.push(
      await writeSpecimenMaster(
        cutouts.get(photo.view)?.png ?? pkg.photos.get(photo.file)!,
        result.specimenId,
        photo.view,
      ),
    );
  }
  // The photos go into the archive and content/media-files/ (ADR 0021);
  // pnpm media:publish then uploads and verifies them.
  if (result.photos.length) {
    await preparePhotos(
      result.specimenId,
      await outgoingMasters(result.specimenId),
    );
    written.push(
      fromRepositoryRoot("content", "media-files", `${result.specimenId}.json`),
    );
  }
  await validatePublicMedia({ writeManifest: true });
  const build = await buildContent({ writeArtifact: true });
  console.log(
    `Ingested ${result.specimenId}${result.newTaxon ? ` and new taxon ${result.taxonId}` : ` into ${result.taxonId}`}. The content build passed with ${build.collection.specimens.length} specimens. ${result.photos.length ? `Put its photos on the host with pnpm media:publish ${result.specimenId}.` : "The photographs are unchanged."} Review the changes before committing.`,
  );
} catch (error) {
  await writes.rollback();
  // The outgoing folder of a new specimen is new too; remove it once empty.
  for (const directory of new Set(
    written
      .filter((file) => file.startsWith(outgoingPhotosDirectory))
      .map((file) => path.dirname(file)),
  )) {
    await rmdir(directory).catch(() => undefined);
  }
  if (written.length > 0) {
    console.error(`Rolled back ${written.length} file(s).`);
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
 * Cuts out every photo with a background (`cutOutSubmission`) and stops,
 * before anything is written, when a cut-out needs the owner's choice.
 */
async function cutOut(
  payload: SubmissionPayload,
  photos: Map<string, Uint8Array>,
  config: Awaited<ReturnType<typeof loadRulesConfig>>,
) {
  const result = await cutOutSubmission(payload, photos, config, {
    workDirectory: fromRepositoryRoot(
      ".staging",
      "submissions",
      payload.submission_id,
    ),
    choices: choices!,
  });
  if (!result.sheet) return result;
  const sheet = path.relative(process.cwd(), result.sheet);
  const results = [...result.cutouts.values()];
  console.log(`Cut-outs: review them in ${sheet}`);
  for (const cutout of results) {
    console.log(
      `  ${cutout.view}: ${cutout.assessment.outcome}${cutout.assessment.reasons.length ? ` (${cutout.assessment.reasons.join(", ")})` : ""}, using ${cutout.choice ?? "nothing yet"}${cutout.trim.status === "trimmed" ? `, trimmed ${(cutout.trim.removed * 100).toFixed(1)}% (stands or reflections)` : ""}`,
    );
    if (cutout.assessment.outcome === "retake") {
      for (const reason of cutout.assessment.reasons) {
        if (reason !== "disagreement")
          console.log(`    Tip: ${retakeTips[reason]}`);
      }
    }
  }
  const undecided = results.filter((cutout) => cutout.choice === null);
  if (undecided.length > 0) {
    throw new IngestError(
      `${payload.submission_id}: ${undecided.length} cut-out(s) need a new photo or your choice. Look at ${sheet}, then either replace the photo, or re-run with ${undecided
        .map(
          (cutout) =>
            `--cutout ${cutout.view}=${cutout.assessment.reflection_row !== null ? "reflection-cut" : "as-is"}`,
        )
        .join(" ")} (choices: ${cutoutChoices.join(", ")}).`,
    );
  }
  return result;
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
      `  publish ${photo.target}.webp to the photo host (from ${path.basename(photo.file)})`,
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
