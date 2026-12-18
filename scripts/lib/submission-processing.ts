import { createHash } from "node:crypto";
import path from "node:path";

import sharp from "sharp";

import { canonicalViews } from "../../src/domain/content/types";
import type { CanonicalView } from "../../src/domain/content/types";
import { PackageError } from "../../src/domain/submissions/package";
import type {
  PhotoAnswer,
  SubmissionPayload,
} from "../../src/domain/submissions/schema";
import { cutOutPhotos } from "./cutout";
import type { CutoutChoice, PhotoCutout } from "./cutout";
import { analysePhotoBytes, loadRulesConfig } from "./submission-artifacts";

/**
 * Processing shared by package-mode ingest (`pnpm submissions:ingest`) and
 * the hosted `prepare` workflow (`pnpm submissions:intake prepare`), so a
 * package and a hosted submission are checked and cut out by the same code
 * (plan section 3.1).
 */

type RulesConfig = Awaited<ReturnType<typeof loadRulesConfig>>;

const mediaTypes: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heif: "image/heic",
};

/**
 * Replaces what the payload says about each photo with what its bytes say.
 * A mismatch in hash, byte size, type, dimensions or transparency means the
 * photo was altered after it was checked (an upload link can be reused while
 * it is valid) or the client is faulty, so it is refused. The fingerprint, subject size and
 * quality statistics are always recomputed, because rules never trust
 * client-reported results. Views in `skip` (photos carried from an earlier
 * revision, whose originals are gone) keep their earlier verified answers.
 */
export async function verifyPhotos(
  payload: SubmissionPayload,
  photos: Map<string, Uint8Array>,
  maxMegapixels: number,
  skip: ReadonlySet<CanonicalView> = new Set(),
): Promise<SubmissionPayload> {
  const verified = { ...payload.answers.photos };
  for (const [view, photo] of Object.entries(payload.answers.photos ?? {}) as [
    CanonicalView,
    PhotoAnswer | undefined,
  ][]) {
    if (!photo || skip.has(view)) continue;
    const bytes = photos.get(photo.file);
    if (!bytes) throw new PackageError(`${photo.file} is missing.`);
    if (
      bytes.length !== photo.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== photo.sha256
    ) {
      throw new PackageError(
        `${photo.file} is not the photo that was checked: its size or SHA-256 differs from the submission.`,
      );
    }
    const metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: Math.round(maxMegapixels * 1_000_000),
    }).metadata();
    const actual = {
      media_type:
        mediaTypes[metadata.format ?? ""] ?? `image/${metadata.format}`,
      width: metadata.autoOrient?.width ?? metadata.width,
      height: metadata.autoOrient?.height ?? metadata.height,
      has_alpha: Boolean(metadata.hasAlpha),
      frames: metadata.pages ?? 1,
    };
    for (const key of ["media_type", "width", "height", "has_alpha"] as const) {
      if (actual[key] !== photo[key]) {
        throw new PackageError(
          `${photo.file}: the submission says ${key} is ${String(photo[key])}, but the file has ${String(actual[key])}.`,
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
  if (!payload.answers.photos) return payload;
  return { ...payload, answers: { ...payload.answers, photos: verified } };
}

export interface CutOutSubmission {
  /** The payload with each cut-out photo re-measured from its cut-out. */
  payload: SubmissionPayload;
  cutouts: Map<CanonicalView, PhotoCutout>;
  /** The review sheet of every cut-out, when any photo was cut out. */
  sheet: string | null;
}

/**
 * Cuts out every photo with a background (except views in `skip`) and
 * re-measures it from its cut-out, so the photo-quality rules see the
 * skull's exact outline and IMG-CUTOUT reports the checks. A cut-out that
 * needs the owner's choice is returned with `choice: null`; the caller
 * decides whether that stops it.
 */
export async function cutOutSubmission(
  payload: SubmissionPayload,
  photos: Map<string, Uint8Array>,
  config: RulesConfig,
  options: {
    workDirectory: string;
    choices?: Partial<Record<CanonicalView, CutoutChoice>>;
    skip?: ReadonlySet<CanonicalView>;
    log?: (line: string) => void;
  },
): Promise<CutOutSubmission> {
  const answers = payload.answers.photos ?? {};
  const pending = canonicalViews.flatMap((view) => {
    const photo = answers[view];
    return photo && !photo.has_alpha && !options.skip?.has(view)
      ? [{ view, bytes: photos.get(photo.file)!, sha256: photo.sha256 }]
      : [];
  });
  const cutouts = new Map<CanonicalView, PhotoCutout>();
  if (pending.length === 0) return { payload, cutouts, sheet: null };

  const results = await cutOutPhotos(pending, {
    workDirectory: options.workDirectory,
    config: config.photos.cutout,
    checker: config.photos.checker,
    choices: options.choices ?? {},
    log: options.log,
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
  return {
    payload: { ...payload, answers: { ...payload.answers, photos: updated } },
    cutouts,
    sheet: path.join(options.workDirectory, "review.jpg"),
  };
}

/** Whether any photo (outside `skip`) needs the cut-out models. */
export function needsCutout(
  payload: Pick<SubmissionPayload, "answers">,
  skip: ReadonlySet<CanonicalView> = new Set(),
): boolean {
  return canonicalViews.some((view) => {
    const photo = payload.answers.photos?.[view];
    return Boolean(photo && !photo.has_alpha && !skip.has(view));
  });
}
