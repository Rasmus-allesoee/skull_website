import { existsSync } from "node:fs";
import {
  copyFile,
  mkdir,
  readFile,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { correctionMedia, IngestWrites } from "../lib/ingest-files";

import sharp from "sharp";
import { correctionBase } from "../../src/domain/submissions/correctionBase";
import { factChanges } from "../../src/domain/submissions/corrections";

import {
  canonicalViews,
  formatDiagnostics,
  ValidationError,
} from "../../src/domain/content/types";
import type { CanonicalView } from "../../src/domain/content/types";
import {
  collectionTaxaFromSources,
  isThreatened,
  resolveIdentification,
} from "../../src/domain/submissions/identification";
import {
  IngestError,
  ingestProposal,
} from "../../src/domain/submissions/ingest";
import type { IngestResult } from "../../src/domain/submissions/ingest";
import {
  readReviewLabels,
  renderReviewReport,
  reviewLabels,
  reviewTitle,
  toContributor,
} from "../../src/domain/submissions/review";
import type {
  ReviewCutoutChoice,
  ReviewFinding,
  ReviewPhoto,
  ReviewSummary,
} from "../../src/domain/submissions/review";
import { evaluateSubmission } from "../../src/domain/submissions/rules/registry";
import type { Evaluation } from "../../src/domain/submissions/rules/registry";
import {
  proposalSchema,
  toProposal,
} from "../../src/domain/submissions/schema";
import type {
  PhotoAnswer,
  Proposal,
  SubmissionPayload,
} from "../../src/domain/submissions/schema";
import { buildContent } from "../lib/content";
import { cutoutPython } from "../lib/cutout";
import {
  checkTaxonWithGbif,
  GbifCheckError,
} from "../../src/server/submissions/gbifCheck";
import {
  httpIntakeClient,
  IntakeApiError,
  localIntakeClient,
} from "../lib/intake-client";
import type { IntakeClient, SubmissionEventInput } from "../lib/intake-client";
import { validatePublicMedia } from "../lib/media";
import { fromRepositoryRoot } from "../lib/paths";
import { loadCanonicalRecords } from "../lib/records";
import { outgoingMasters, preparePhotos } from "../lib/photo-host";
import {
  outgoingPhotosDirectory,
  writeSpecimenMaster,
} from "../lib/specimen-derivatives";
import {
  loadCountryBorders,
  loadRulesConfig,
  loadSubmissionArtifacts,
} from "../lib/submission-artifacts";
import {
  cutOutSubmission,
  needsCutout,
  verifyPhotos,
} from "../lib/submission-processing";

/**
 * `pnpm submissions:intake <command>` — what the private review repository's
 * workflows run (plan sections 3.2 and 8), against the website's workflow
 * API (`INTAKE_SITE_URL`, signed in with the job's GitHub OIDC token) or,
 * with `--local`, the ignored local store.
 *
 *   prepare <ID> --review <dir>   process the current revision and write the
 *                                 review files (proposal, report, previews)
 *   needs-cutout <ID>             print true when a photo needs the models
 *   event <ID> <type> [--revision N] [--text-file F] [--url U]
 *   to-contributor <file>         print the text under "To contributor"
 *   sweep                         print the submissions a sweep should
 *                                 (re)process, as JSON
 *   publish <ID> --proposal <file> [--labels a,b] [--reserved IDs]
 *                                 ingest an approved submission into this
 *                                 checkout (the public repository)
 *   list | usage | retention | pause on|off --reason R
 *   capacity --actions-minutes N  trip or reset the circuit breaker
 *
 * Contact data never reaches these commands: the workflow API strips it.
 */

const argumentsList = process.argv.slice(2);
const [command, ...rest] = argumentsList;
const valueOptions = new Set([
  "--actions-minutes",
  "--labels",
  "--out",
  "--proposal",
  "--reason",
  "--reserved",
  "--review",
  "--revision",
  "--site",
  "--text",
  "--text-file",
  "--today",
  "--url",
]);
const positional = rest.filter(
  (argument, index) =>
    !argument.startsWith("--") && !valueOptions.has(rest[index - 1] ?? ""),
);
const option = (name: string) => {
  const index = rest.indexOf(name);
  return index < 0 ? undefined : rest[index + 1];
};
const flag = (name: string) => rest.includes(name);

const today = option("--today") ?? new Date().toISOString().slice(0, 10);

/** Stored candidates and what processing decided, per revision. */
interface CandidateManifest {
  manifest_version: 1;
  submission_id: string;
  revision: number;
  photos: Partial<Record<CanonicalView, ManifestPhoto>>;
}

interface ManifestPhoto {
  sha256: string;
  /** The revision whose processing made these candidates. */
  from_revision: number;
  /** The photo's answer as processing verified it. */
  answer: PhotoAnswer;
  /** The policy's choice; null while the curator must choose. */
  default_choice: ReviewCutoutChoice | null;
  cutout: { outcome: string; reasons: string[]; trimmed: number | null } | null;
  /** Each stored candidate; `method` is null for the contributor's own cut-out. */
  variants: Partial<
    Record<ReviewCutoutChoice, { pathname: string; method: string | null }>
  >;
}

const manifestPath = (id: string, revision: number) =>
  `submissions/${id}/r${revision}/candidates/manifest.json`;

async function client(): Promise<IntakeClient> {
  if (flag("--local")) return localIntakeClient();
  const site = option("--site") ?? process.env.INTAKE_SITE_URL;
  if (!site) throw new Error("Set INTAKE_SITE_URL or pass --site or --local.");
  return httpIntakeClient(site);
}

function submissionId(): string {
  const id = positional[0];
  if (!id || !/^SUB-[0-9A-Z]{10}$/.test(id)) {
    throw new Error(`Give a submission ID, for example SUB-7K3Q9XM2A4.`);
  }
  return id;
}

function revisionOption(): number | undefined {
  const value = option("--revision");
  if (value === undefined || value === "") return undefined;
  const revision = Number(value);
  if (!Number.isInteger(revision) || revision < 1) {
    throw new Error(`--revision must be a positive whole number.`);
  }
  return revision;
}

/** Writes `name=value` for a later workflow step, when run in Actions. */
async function output(name: string, value: string) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) await writeFile(file, `${name}=${value}\n`, { flag: "a" });
}

async function readManifest(
  intake: IntakeClient,
  submission: Awaited<ReturnType<IntakeClient["get"]>>,
  revision: number,
): Promise<CandidateManifest | null> {
  const file = submission.candidates.find(
    (candidate) =>
      candidate.pathname ===
      manifestPath(submission.status.submission_id, revision),
  );
  if (!file) return null;
  return JSON.parse(
    new TextDecoder().decode(await intake.download(file)),
  ) as CandidateManifest;
}

/** Brings a submission into processing, or says why there is nothing to do. */
async function startProcessing(
  intake: IntakeClient,
  id: string,
  wanted: number | undefined,
) {
  const submission = await intake.get(id);
  const { state, revision } = submission.status;
  if (wanted !== undefined && wanted !== revision) {
    return { skip: `revision ${wanted} is stale; ${id} is at ${revision}` };
  }
  if (state === "received") {
    await intake.event(id, { type: "start_processing" }, revision);
  } else if (state === "failed") {
    try {
      await intake.event(id, { type: "retry" }, revision);
    } catch (error) {
      if (error instanceof IntakeApiError && error.status === 409) {
        return { skip: `${id} failed while publishing, not processing` };
      }
      throw error;
    }
    const retried = await intake.get(id);
    if (retried.status.state !== "processing") {
      return { skip: `${id} is ${retried.status.state}` };
    }
  } else if (state !== "processing") {
    return { skip: `${id} is ${state}` };
  }
  return { submission: await intake.get(id, revision), revision };
}

const masterEdge = 3200;
const charcoal = "#0b0d0c";

/** A candidate as stored: lossless WebP at the master's size. */
const candidateWebp = (bytes: Uint8Array) =>
  sharp(bytes, { failOn: "error" })
    .rotate()
    .toColourspace("srgb")
    .resize({
      width: masterEdge,
      height: masterEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ lossless: true, effort: 4 })
    .toBuffer();

const previewWebp = (bytes: Uint8Array, edge: number) =>
  sharp(bytes, { failOn: "error" })
    .rotate()
    .resize({
      width: edge,
      height: edge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: charcoal })
    .webp({ quality: 82 })
    .toBuffer();

async function prepare() {
  const id = submissionId();
  const reviewRoot = option("--review");
  if (!reviewRoot) throw new Error("Give --review <the review repository>.");
  const intake = await client();
  const started = await startProcessing(intake, id, revisionOption());
  if ("skip" in started) {
    console.log(`Nothing to process: ${started.skip}.`);
    await output("skip", "true");
    return;
  }
  const { submission, revision } = started;
  const payload = submission.payload as SubmissionPayload;
  const work = fromRepositoryRoot(
    ".staging",
    "submissions",
    id,
    `r${revision}`,
  );
  await mkdir(work, { recursive: true });

  // Photos carried unchanged from an earlier revision reuse its processing,
  // and so does a retry of this revision once its originals are deleted.
  const carried = new Map<CanonicalView, ManifestPhoto>();
  const photos = new Map<string, Uint8Array>();
  const earlierManifests = new Map<number, CandidateManifest | null>();
  for (const photo of submission.photos) {
    if (photo.from_revision < revision || !photo.stored) {
      if (!earlierManifests.has(photo.from_revision)) {
        earlierManifests.set(
          photo.from_revision,
          await readManifest(intake, submission, photo.from_revision),
        );
      }
      const entry = earlierManifests.get(photo.from_revision)?.photos[
        photo.view
      ];
      if (entry && entry.sha256 === photo.sha256) {
        carried.set(photo.view, entry);
        continue;
      }
    }
    if (!photo.stored) {
      throw new Error(
        `${photo.pathname} is gone and revision ${photo.from_revision} kept no candidate for it.`,
      );
    }
    photos.set(photo.pathname, await intake.download(photo));
  }
  const skip = new Set(carried.keys());
  if (needsCutout(payload, skip) && !existsSync(cutoutPython())) {
    throw new Error(
      `${id} needs automatic cut-outs, but there is no cut-out environment. Run pnpm submissions:cutout-setup --download first.`,
    );
  }

  const config = await loadRulesConfig();
  const verified = await verifyPhotos(
    payload,
    photos,
    config.photos.max_megapixels,
    skip,
  );
  for (const [view, entry] of carried) {
    (verified.answers.photos as Record<string, PhotoAnswer>)[view] =
      entry.answer;
  }
  const cut = await cutOutSubmission(verified, photos, config, {
    workDirectory: work,
    skip,
  });

  // Candidates: what ingest will publish from, kept until publication.
  const manifest: CandidateManifest = {
    manifest_version: 1,
    submission_id: id,
    revision,
    photos: {},
  };
  const reviewDirectory = path.join(reviewRoot, "submissions", id);
  const previewDirectory = path.join(reviewDirectory, `r${revision}`);
  await rm(previewDirectory, { recursive: true, force: true });
  await mkdir(previewDirectory, { recursive: true });
  const reviewPhotos: ReviewPhoto[] = [];
  const store = async (
    view: CanonicalView,
    choice: ReviewCutoutChoice,
    png: Uint8Array,
  ) => {
    const pathname = `submissions/${id}/r${revision}/candidates/${view}.${choice}.webp`;
    await intake.upload(pathname, await candidateWebp(png), "image/webp");
    return pathname;
  };
  for (const view of canonicalViews) {
    const answer = cut.payload.answers.photos?.[view];
    if (!answer) continue;
    const reused = carried.get(view);
    if (reused) {
      manifest.photos[view] = reused;
      const variant = reused.variants[reused.default_choice ?? "as-is"];
      const preview = variant
        ? await intake.download({
            pathname: variant.pathname,
            url:
              submission.candidates.find(
                (file) => file.pathname === variant.pathname,
              )?.url ?? null,
          })
        : null;
      if (preview) {
        await writeFile(
          path.join(previewDirectory, `${view}.webp`),
          await previewWebp(preview, 1600),
        );
      }
      reviewPhotos.push({
        view,
        preview: `r${revision}/${view}.webp`,
        ...(reused.from_revision < revision && {
          carriedFrom: reused.from_revision,
        }),
        ...(reused.cutout && {
          cutout: {
            ...reused.cutout,
            choice: reused.default_choice,
            available: Object.keys(reused.variants) as ReviewCutoutChoice[],
          },
        }),
      });
      continue;
    }
    const cutout = cut.cutouts.get(view);
    const original = photos.get(answer.file)!;
    const entry: ManifestPhoto = {
      sha256: answer.sha256,
      from_revision: revision,
      answer,
      default_choice: cutout ? cutout.choice : "as-is",
      cutout: cutout
        ? {
            outcome: cutout.assessment.outcome,
            reasons: cutout.assessment.reasons,
            trimmed:
              cutout.trim.status === "trimmed" ? cutout.trim.removed : null,
          }
        : null,
      variants: {},
    };
    if (!cutout) {
      entry.variants["as-is"] = {
        pathname: await store(view, "as-is", original),
        method: null,
      };
    } else if (cutout.choice) {
      entry.variants[cutout.choice] = {
        pathname: await store(view, cutout.choice, cutout.png),
        method: cutout.method,
      };
    } else {
      for (const alternative of cutout.alternatives) {
        entry.variants[alternative.choice] = {
          pathname: await store(view, alternative.choice, alternative.png),
          method: alternative.method,
        };
      }
    }
    manifest.photos[view] = entry;
    await writeFile(
      path.join(previewDirectory, `${view}.webp`),
      await previewWebp(cutout ? cutout.png : original, 1600),
    );
    if (cutout) {
      await writeFile(
        path.join(previewDirectory, `${view}-original.webp`),
        await previewWebp(original, 800),
      );
    }
    reviewPhotos.push({
      view,
      preview: `r${revision}/${view}.webp`,
      ...(cutout && {
        original: `r${revision}/${view}-original.webp`,
        cutout: {
          ...entry.cutout!,
          choice: cutout.choice,
          available: Object.keys(entry.variants) as ReviewCutoutChoice[],
        },
      }),
    });
  }
  await intake.upload(
    manifestPath(id, revision),
    new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`),
    "application/json",
  );
  if (cut.sheet && existsSync(cut.sheet)) {
    await copyFile(cut.sheet, path.join(previewDirectory, "cutouts.jpg"));
  }

  // The proposal, checked against the published collection as ingest will.
  const proposal = toProposal(cut.payload, {
    record_source: submission.record_source,
    ...(Object.values(manifest.photos).some((photo) => photo?.cutout) && {
      cutouts: Object.fromEntries(
        Object.entries(manifest.photos).flatMap(([view, photo]) => {
          const method =
            photo?.variants[photo.default_choice ?? "as-is"]?.method;
          return method ? [[view, method]] : [];
        }),
      ),
    }),
  });
  // The identification and its Red List status, as GBIF tells the server
  // (P7). Publication checks again, so GBIF being down only delays that.
  let checked = proposal;
  let gbifNotes: string[] = [];
  try {
    const { taxonSources } = await loadCanonicalRecords();
    ({ proposal: checked, notes: gbifNotes } = await checkTaxonWithGbif(
      proposal,
      [...taxonSources.values()],
      { today },
    ));
  } catch (error) {
    if (!(error instanceof GbifCheckError)) throw error;
    gbifNotes = [`${error.message} Publication checks GBIF again.`];
  }
  const summary = await summarize(
    checked,
    submission.has_curator_note,
    reviewPhotos,
    cut.sheet ? `r${revision}/cutouts.jpg` : null,
    gbifNotes,
  );
  await writeFile(
    path.join(reviewDirectory, "proposal.json"),
    `${JSON.stringify(checked, null, 2)}\n`,
  );
  await writeFile(
    path.join(reviewDirectory, "report.md"),
    renderReviewReport(summary),
  );

  // The pull request's title, labels and body, with image links that work
  // in the body (relative links only work in report.md).
  const repository = process.env.GITHUB_REPOSITORY;
  const branch = `submission/${id}`;
  const absolute = (relative: string) =>
    repository
      ? `https://github.com/${repository}/blob/${branch}/submissions/${id}/${relative}?raw=true`
      : relative;
  const body = renderReviewReport({
    ...summary,
    photos: summary.photos.map((photo) => ({
      ...photo,
      preview: absolute(photo.preview),
      ...(photo.original && { original: absolute(photo.original) }),
    })),
    sheet: summary.sheet ? absolute(summary.sheet) : null,
  });
  const pullRequest = path.join(work, "pull-request");
  await mkdir(pullRequest, { recursive: true });
  await writeFile(path.join(pullRequest, "title.txt"), reviewTitle(summary));
  await writeFile(
    path.join(pullRequest, "labels.txt"),
    reviewLabels(summary).join(","),
  );
  await writeFile(path.join(pullRequest, "body.md"), body.slice(0, 60_000));

  // The originals go as soon as the candidates are stored (plan 10.2).
  const removed = await intake.removeOriginals(id);
  console.log(
    `Prepared ${id} revision ${revision}: ${Object.keys(manifest.photos).length} photo(s), ${carried.size} carried, ${removed.removed} original(s) deleted.`,
  );
  await output("skip", "false");
  await output("revision", String(revision));
  await output("branch", branch);
  await output("pull_request", pullRequest);
}

async function summarize(
  proposal: Proposal,
  hasCuratorNote: boolean,
  photos: ReviewPhoto[],
  sheet: string | null,
  gbifNotes: string[] = [],
): Promise<ReviewSummary> {
  const target = proposal.answers.correction;
  const context = await ingestContext([], target);
  const original =
    target &&
    context.specimens.find((s) => s.specimen_id === target.specimen_id);
  const base = original && correctionBase(original);
  let ingest: ReviewSummary["ingest"];
  let evaluation: Evaluation;
  try {
    const result = ingestProposal(proposal, context);
    evaluation = result.evaluation;
    ingest = {
      ok: true,
      specimenId: result.specimenId,
      taxonId: result.taxonId,
      newTaxon: result.newTaxon,
      files: [
        ...result.files.map((file) => file.path),
        ...result.photos.map(
          (photo) =>
            `photo host: ${result.specimenId} ${photo.view} (content/media-files/${result.specimenId}.json)`,
        ),
      ],
    };
  } catch (error) {
    if (!(error instanceof IngestError)) throw error;
    ingest = { ok: false, message: error.message };
    evaluation = evaluateSubmission(
      {
        answers: proposal.answers,
        mode: "package",
        termsVersion: proposal.terms_version,
      },
      {
        correctionBases: base ? { [base.specimen_id]: base } : undefined,
        config: context.config,
        today: context.today,
        taxa: collectionTaxaFromSources(context.taxa, context.specimens),
        ranges: context.ranges,
        publishedPhotos: context.publishedPhotos,
        borders: context.borders,
      },
      proposal.acknowledgements,
    );
  }
  const unacknowledged = new Set(evaluation.unacknowledged);
  const findings: ReviewFinding[] = [
    ...evaluation.blocking,
    ...evaluation.warnings,
    ...evaluation.tips,
  ].map((finding) => {
    const acknowledgement = proposal.acknowledgements.find(
      (entry) =>
        entry.rule === finding.rule &&
        (entry.field ?? "") === (finding.field ?? ""),
    );
    return {
      rule: finding.rule,
      severity: finding.severity,
      ...(finding.field ? { field: finding.field } : {}),
      message: finding.message,
      ...(finding.severity === "warn" && {
        acknowledged: !unacknowledged.has(finding),
      }),
      ...(acknowledgement?.note ? { note: acknowledgement.note } : {}),
    };
  });
  const answers = proposal.answers;
  const choice = proposal.review.taxon ?? answers.identification?.taxon;
  const resolved = resolveIdentification(
    choice,
    collectionTaxaFromSources(context.taxa, context.specimens),
  );
  const point = answers.location?.point;
  return {
    ...(target
      ? {
          correction: {
            id: target.specimen_id,
            reason: target.reason ?? "",
            changes: base ? factChanges(base.answers, proposal.answers) : [],
          },
        }
      : {}),
    submissionId: proposal.submission_id,
    revision: proposal.revision,
    recordSource: original?.record_source ?? proposal.review.record_source,
    scientificName:
      resolved?.scientificName ??
      (choice?.kind === "unmatched" ? choice.scientific_name : null),
    className:
      resolved?.className ??
      (choice?.kind === "unmatched" ? choice.class_name : null),
    country: answers.location?.country ?? null,
    creditName: answers.credit?.name ?? null,
    identification: {
      kind: choice?.kind ?? null,
      detail:
        choice?.kind === "gbif"
          ? `match ${choice.match.match_type}, ${choice.match.status}, confidence ${choice.match.confidence}${choice.entered_name ? `; entered as ${choice.entered_name}` : ""}`
          : null,
      // Only the server's own GBIF check counts (P7).
      iucnCategory: proposal.review.iucn_category,
      threatened: isThreatened(proposal.review.iucn_category ?? null),
      notes: gbifNotes,
    },
    ruleset: evaluation.ruleset,
    findings,
    ingest,
    location: {
      country: answers.location?.country ?? null,
      placeName: answers.location?.place_name ?? null,
      latitude: point?.latitude ?? null,
      longitude: point?.longitude ?? null,
      precision: point?.precision ?? null,
    },
    measurements: Object.entries(answers.measurements?.values ?? {}).flatMap(
      ([field, measurement]) =>
        measurement
          ? [{ field, value: `${measurement.value} (${measurement.method})` }]
          : [],
    ),
    photos,
    sheet,
    hasCuratorNote,
  };
}

async function ingestContext(
  reservedIds: string[] = [],
  target?: Proposal["answers"]["correction"],
) {
  const config = await loadRulesConfig();
  const { ranges, fingerprints } = await loadSubmissionArtifacts().catch(() => {
    throw new Error(
      "Run pnpm content:build first: the reference ranges and photo fingerprints are missing.",
    );
  });
  const { taxonSources, specimenSources } = await loadCanonicalRecords();
  return {
    today,
    config,
    taxa: [...taxonSources.values()],
    specimens: [...specimenSources.values()],
    media: await correctionMedia(target),
    reservedIds,
    ranges,
    publishedPhotos: fingerprints,
    borders: await loadCountryBorders(),
  };
}

/** Ingests an approved submission into this checkout (plan section 8.3). */
async function publish() {
  const id = submissionId();
  const proposalFile = option("--proposal");
  if (!proposalFile) throw new Error("Give --proposal <proposal.json>.");
  const intake = await client();
  let submission = await intake.get(id);
  const { revision } = submission.status;
  if (submission.status.state === "approved") {
    await intake.event(id, { type: "start_ingest" }, revision);
  } else if (submission.status.state === "failed") {
    await intake.event(id, { type: "retry" }, revision);
  }
  submission = await intake.get(id, revision);
  if (submission.status.state !== "ingesting") {
    throw new Error(`${id} is ${submission.status.state}, not approved.`);
  }

  const proposal = proposalSchema.parse(
    JSON.parse(await readFile(proposalFile, "utf8")),
  );
  if (proposal.submission_id !== id || proposal.revision !== revision) {
    throw new Error(
      `The proposal is for ${proposal.submission_id} revision ${proposal.revision}, but ${id} is at revision ${revision}. Wait for the review of the latest revision.`,
    );
  }
  const target = proposal.answers.correction;
  const submitted = submission.payload.answers.correction;
  if (
    target?.specimen_id !== submitted?.specimen_id ||
    target?.base_sha256 !== submitted?.base_sha256
  )
    throw new Error(
      "The reviewed proposal must keep its original correction target.",
    );
  const manifest = await readManifest(intake, submission, revision);
  if (!manifest)
    throw new Error(`${id} revision ${revision} has no candidates.`);
  const labels = readReviewLabels(
    (option("--labels") ?? "")
      .split(",")
      .map((label) => label.trim())
      .filter(Boolean),
  );

  // The curator's choices: cut-out variants and non-standard photos.
  const candidates = new Map<CanonicalView, string>();
  const cutouts: Partial<Record<CanonicalView, string>> = {};
  const photos = { ...proposal.answers.photos } as Record<string, PhotoAnswer>;
  for (const view of canonicalViews) {
    if (!proposal.answers.photos?.[view]) continue;
    const entry = manifest.photos[view];
    if (!entry)
      throw new Error(`${id} has no candidate for the ${view} photo.`);
    const choice = labels.cutouts[view] ?? entry.default_choice;
    if (!choice) {
      throw new Error(
        `The ${view} cut-out needs your choice: add a label cutout:${view}:{${Object.keys(entry.variants).join("|")}} to the review pull request, then run ingest again.`,
      );
    }
    const variant = entry.variants[choice];
    if (!variant) {
      throw new Error(`The ${view} photo has no "${choice}" cut-out.`);
    }
    candidates.set(view, variant.pathname);
    if (variant.method) {
      cutouts[view] = variant.method;
      const answer = photos[view]!;
      if (answer.cutout)
        photos[view] = {
          ...answer,
          cutout: { ...answer.cutout, method: variant.method },
        };
    }
  }
  const chosen: Proposal = {
    ...proposal,
    answers: target
      ? proposal.answers
      : { ...proposal.answers, photos: photos as never },
    review: {
      ...proposal.review,
      ...(Object.keys(cutouts).length > 0 && { cutouts }),
      ...(labels.nonStandardViews.length > 0 && {
        non_standard_views: labels.nonStandardViews,
      }),
    },
  };

  const reserved = (option("--reserved") ?? "")
    .split(/[\s,]+/)
    .filter((value) => /^(?:TAX|SPEC)-\d{4,}$/.test(value));
  if (target && reserved.includes(target.specimen_id))
    throw new Error(
      "Another publication holds this specimen. Wait for it to finish and review the current record.",
    );
  const context = await ingestContext(reserved, target);
  // GBIF is asked again here, so a taxon the curator changed in review is
  // checked too, and nothing is published unchecked (P7).
  const checked = await checkTaxonWithGbif(chosen, context.taxa, { today });
  for (const note of checked.notes) console.log(`::warning::${note}`);
  const result = ingestProposal(checked.proposal, context);
  const writes = new IngestWrites();
  const written = writes.paths;
  try {
    for (const file of result.files) await writes.write(file);
    for (const photo of result.photos) {
      const pathname = candidates.get(photo.view)!;
      const bytes = await intake.download({
        pathname,
        url:
          submission.candidates.find((file) => file.pathname === pathname)
            ?.url ?? null,
      });
      written.push(
        await writeSpecimenMaster(bytes, result.specimenId, photo.view),
      );
    }
    // Into the archive checkout (MEDIA_ARCHIVE_DIR) and
    // content/media-files/; the workflow then runs pnpm media:publish,
    // which uploads and verifies them before the public pull request opens.
    if (result.photos.length) {
      await preparePhotos(
        result.specimenId,
        await outgoingMasters(result.specimenId),
      );
      written.push(
        fromRepositoryRoot(
          "content",
          "media-files",
          `${result.specimenId}.json`,
        ),
      );
    }
    await validatePublicMedia({ writeManifest: true });
    await buildContent({ writeArtifact: true });
  } catch (error) {
    await writes.rollback();
    await cleanOutgoing(written);
    throw error;
  }
  const slug =
    context.taxa.find((taxon) => taxon.taxon_id === result.taxonId)?.slug ??
    (
      JSON.parse(
        result.files.find(
          (file) => file.path === `content/taxa/${result.taxonId}.json`,
        )?.contents ?? "{}",
      ) as { slug?: string }
    ).slug;
  const urlPath = `/species/${slug}/specimens/${result.specimenId}`;
  const summary = {
    submission_id: id,
    revision,
    specimen_id: result.specimenId,
    taxon_id: result.taxonId,
    new_taxon: result.newTaxon,
    url_path: urlPath,
    reserved_ids: [
      result.specimenId,
      ...(result.newTaxon ? [result.taxonId] : []),
    ],
    scientific_name:
      context.taxa.find((taxon) => taxon.taxon_id === result.taxonId)
        ?.scientific_name ?? describe(result),
    files: [
      ...written.map((file) => path.relative(fromRepositoryRoot(), file)),
    ],
  };
  await mkdir(fromRepositoryRoot(".staging", "submissions", id), {
    recursive: true,
  });
  await writeFile(
    fromRepositoryRoot(".staging", "submissions", id, "publish.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  console.log(JSON.stringify(summary, null, 2));
  await output("specimen_id", result.specimenId);
  await output("taxon_id", result.taxonId);
  await output("url_path", urlPath);
  await output("reserved_ids", summary.reserved_ids.join(" "));
  await output("title_name", summary.scientific_name);
  await output("correction", String(Boolean(target)));
  await output(
    "record_source",
    context.specimens.find((s) => s.specimen_id === result.specimenId)
      ?.record_source ?? proposal.review.record_source,
  );
}

function describe(result: IngestResult): string {
  const taxon = result.files.find(
    (file) => file.path === `content/taxa/${result.taxonId}.json`,
  );
  if (taxon) {
    const parsed = JSON.parse(taxon.contents) as { scientific_name?: string };
    if (parsed.scientific_name) return parsed.scientific_name;
  }
  return result.taxonId;
}

async function cleanOutgoing(written: string[]) {
  for (const directory of new Set(
    written
      .filter((file) => file.startsWith(outgoingPhotosDirectory))
      .map((file) => path.dirname(file)),
  )) {
    await rmdir(directory).catch(() => undefined);
  }
}

async function event() {
  const id = submissionId();
  const type = positional[1] as SubmissionEventInput["type"] | undefined;
  const textFile = option("--text-file");
  const text = textFile
    ? (await readFile(textFile, "utf8")).trim()
    : option("--text");
  const url = option("--url");
  let event: SubmissionEventInput;
  switch (type) {
    case "fail":
      event = { type, reason: (text || "Processing failed.").slice(0, 500) };
      break;
    case "request_changes":
      if (!text) throw new Error("request_changes needs --text-file.");
      event = { type, message: text };
      break;
    case "reject":
      event = {
        type,
        reason: text || "The curator could not accept this submission.",
      };
      break;
    case "publish":
      if (!url) throw new Error("publish needs --url.");
      event = { type, url };
      break;
    case "start_processing":
    case "processing_succeeded":
    case "retry":
    case "approve":
    case "start_ingest":
      event = { type };
      break;
    default:
      throw new Error(`Unknown event ${type ?? "(none)"}.`);
  }
  const intake = await client();
  try {
    const result = await intake.event(id, event, revisionOption());
    console.log(
      `${id}: ${result.changed ? "now" : "already"} ${result.status.state} (revision ${result.status.revision}).`,
    );
    await output("state", result.status.state);
  } catch (error) {
    // A move that no longer applies (the contributor withdrew, say) is not
    // a workflow failure; the caller decides with `--allow-conflict`.
    if (
      flag("--allow-conflict") &&
      error instanceof IntakeApiError &&
      error.status === 409
    ) {
      console.log(error.message);
      await output("state", "conflict");
      return;
    }
    throw error;
  }
}

/** What a scheduled sweep should process: missed dispatches and retries. */
async function sweep() {
  const intake = await client();
  const now = Date.now();
  const minutes = (iso: string) => (now - new Date(iso).getTime()) / 60_000;
  const { submissions } = await intake.list();
  const due = submissions.filter(
    (submission) =>
      (submission.state === "received" &&
        minutes(submission.updated_at) > 15) ||
      // A run that died without reporting leaves processing behind.
      (submission.state === "processing" &&
        minutes(submission.updated_at) > 120) ||
      (submission.state === "failed" &&
        submission.failed_from === "processing" &&
        submission.failures < 3 &&
        minutes(submission.updated_at) > 60),
  );
  const matrix = due.map((submission) => ({
    submission_id: submission.submission_id,
    revision: submission.revision,
  }));
  const ingesting = submissions
    .filter((submission) => submission.state === "ingesting")
    .map((submission) => submission.submission_id);
  console.log(JSON.stringify({ prepare: matrix, ingesting }, null, 2));
  await output("prepare", JSON.stringify(matrix));
  await output("ingesting", JSON.stringify(ingesting));
}

/**
 * The circuit breaker (plan section 9.2): pauses intake when a free monthly
 * budget passes its threshold, and resumes it when a pause it made itself
 * is no longer needed. A pause someone set by hand is left alone.
 */
async function capacity() {
  const limits = JSON.parse(
    await readFile(
      fromRepositoryRoot("content", "submissions", "capacity.json"),
      "utf8",
    ),
  ) as {
    threshold: number;
    actions_minutes_per_month: number;
    blob_storage_bytes: number;
    submissions_per_month: number;
  };
  const minutesUsed = Number(option("--actions-minutes") ?? "0");
  const intake = await client();
  const usage = await intake.usage();
  const { submissions } = await intake.list();
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = submissions.filter((submission) =>
    submission.updated_at.startsWith(month),
  ).length;
  const shares = {
    actions_minutes: minutesUsed / limits.actions_minutes_per_month,
    blob_storage: usage.bytes / limits.blob_storage_bytes,
    submissions: thisMonth / limits.submissions_per_month,
  };
  const over = Object.entries(shares).filter(
    ([, share]) => share >= limits.threshold,
  );
  const automatic = usage.paused?.reason.startsWith("capacity:") ?? false;
  const report = {
    shares,
    usage: {
      bytes: usage.bytes,
      files: usage.files,
      submissions_this_month: thisMonth,
      actions_minutes: minutesUsed,
    },
    paused: usage.paused,
  };
  console.log(JSON.stringify(report, null, 2));
  if (over.length > 0 && !usage.paused?.paused) {
    const reason = `capacity: ${over.map(([name, share]) => `${name} at ${Math.round(share * 100)}%`).join(", ")} (threshold ${Math.round(limits.threshold * 100)}%)`;
    await intake.pause(true, reason);
    console.log(`Paused intake: ${reason}`);
    await output("tripped", "true");
    await output("reason", reason);
    return;
  }
  if (over.length === 0 && usage.paused?.paused && automatic) {
    await intake.pause(false, "capacity: back under the thresholds");
    console.log("Resumed intake: back under the thresholds.");
    await output("resumed", "true");
  }
  await output("tripped", "false");
}

async function main() {
  switch (command) {
    case "prepare":
      return prepare();
    case "needs-cutout": {
      const intake = await client();
      const submission = await intake.get(submissionId());
      // Photos whose originals are gone reuse stored candidates.
      const carried = new Set(
        submission.photos
          .filter((photo) => !photo.stored)
          .map((photo) => photo.view),
      );
      const needed = needsCutout(submission.payload, carried);
      console.log(String(needed));
      await output("needed", String(needed));
      return;
    }
    case "event":
      return event();
    case "to-contributor": {
      const file = positional[0];
      if (!file) throw new Error("Give the file with the review or comment.");
      const text = toContributor(await readFile(file, "utf8"));
      if (text === null) {
        console.log('No "To contributor" section.');
        await output("found", "false");
        return;
      }
      await writeFile(option("--out") ?? `${file}.contributor.txt`, text);
      await output("found", "true");
      return;
    }
    case "sweep":
      return sweep();
    case "publish":
      return publish();
    case "list":
      console.log(JSON.stringify(await (await client()).list(), null, 2));
      return;
    case "usage":
      console.log(JSON.stringify(await (await client()).usage(), null, 2));
      return;
    case "publish-deployed": {
      // The daily fallback for published.yml (plan section 8.3, step 7).
      const intake = await client();
      console.log(JSON.stringify(await intake.publishDeployed(), null, 2));
      return;
    }
    case "retention": {
      const result = await (await client()).retention();
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    case "rotate-keys":
    case "revoke-keys": {
      console.log(await (await client()).rotateKeys(command === "revoke-keys"));
      return;
    }
    case "pause": {
      const state = positional[0];
      if (state !== "on" && state !== "off")
        throw new Error("pause on|off --reason R");
      const reason =
        option("--reason") ??
        (state === "on" ? "Paused by hand" : "Resumed by hand");
      console.log(
        JSON.stringify(
          await (await client()).pause(state === "on", reason),
          null,
          2,
        ),
      );
      return;
    }
    case "capacity":
      return capacity();
    default:
      throw new Error(
        "Usage: pnpm submissions:intake prepare|needs-cutout|event|to-contributor|sweep|publish|list|usage|retention|rotate-keys|revoke-keys|pause|capacity …",
      );
  }
}

try {
  await main();
} catch (error) {
  if (error instanceof ValidationError) {
    console.error(formatDiagnostics(error.diagnostics));
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
}
