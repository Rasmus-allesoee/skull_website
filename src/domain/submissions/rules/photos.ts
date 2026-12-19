import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";

import type { RulesConfig } from "../config";
import { retakeTips } from "../cutout";
import { fingerprintDistance } from "../photo-fingerprint";
import { photoQualityVersion } from "../photo-metrics";
import type { PhotoAnswer } from "../schema";
import type { FindingDraft, RuleDefinition, RuleSubject } from "./types";

/**
 * Photo rules, decided from a photo's description: type, size, duplicates
 * and the pixel statistics of `photo-metrics.ts` (sharpness, exposure,
 * framing, colour cast), whose thresholds were calibrated on the owner's
 * photographs (plan sections 5.4 and 17). IMG-CUTOUT reports processing's
 * checks on an automatic cut-out (`cutout.ts`) and, before Submit, the
 * form's preview of it (`checker.ts`); it replaces the planned
 * IMG-BACKGROUND, because the cut-out itself shows whether a background
 * was plain enough.
 */

const viewNames: Record<CanonicalView, string> = {
  lateral: "lateral",
  oblique: "oblique",
  frontal: "frontal",
  dorsal: "dorsal",
  ventral: "ventral",
  "mandible-dorsal": "mandible",
};

function photos(subject: RuleSubject): [CanonicalView, PhotoAnswer][] {
  const all = subject.answers.photos ?? {};
  return canonicalViews.flatMap((view) => {
    const photo = all[view];
    return photo ? [[view, photo] as [CanonicalView, PhotoAnswer]] : [];
  });
}

const eachPhoto =
  (
    check: (
      view: CanonicalView,
      photo: PhotoAnswer,
      subject: RuleSubject,
    ) => string | null,
  ) =>
  (subject: RuleSubject): FindingDraft[] =>
    photos(subject).flatMap(([view, photo]) => {
      const message = check(view, photo, subject);
      return message ? [{ field: `photos.${view}`, message }] : [];
    });

/**
 * The IMG-TYPE message for a file, or null. The form also calls it before
 * decoding a file it cannot use, so the person reads the rule's own words.
 */
export function photoTypeProblem(
  view: CanonicalView,
  mediaType: string,
  frames: number,
  config: RulesConfig,
): string | null {
  if (mediaType === "image/heic" || mediaType === "image/heif") {
    return `The ${viewNames[view]} photo is in HEIC format. Choose "Most compatible" in your iPhone camera settings, or export it as JPEG.`;
  }
  if (!config.photos.media_types.includes(mediaType)) {
    return `The ${viewNames[view]} photo must be a JPEG, PNG or WebP image.`;
  }
  if (frames > 1) {
    return `The ${viewNames[view]} photo is animated. Use a still image.`;
  }
  return null;
}

/** The IMG-SIZE message for a pixel size, or null; also used before decoding. */
export function photoSizeProblem(
  view: CanonicalView,
  width: number,
  height: number,
  config: RulesConfig,
): string | null {
  const { min_long_edge_px: minEdge, max_megapixels: maxMegapixels } =
    config.photos;
  if (Math.max(width, height) < minEdge) {
    return `The ${viewNames[view]} photo is ${width} × ${height} pixels. Use one at least ${minEdge.toLocaleString("en")} pixels on its longest side.`;
  }
  if ((width * height) / 1_000_000 > maxMegapixels) {
    return `The ${viewNames[view]} photo is larger than ${maxMegapixels} megapixels. Use a smaller export.`;
  }
  return null;
}

export const photoRules: RuleDefinition[] = [
  {
    id: "IMG-LATERAL",
    revision: 2,
    scope: "submission",
    severity: "block",
    title: "A lateral photo is required",
    guide: { page: "photo-guide", anchor: "lateral" },
    runsIn: ["browser", "server", "processing"],
    check: ({ answers }) =>
      answers.correction || answers.photos?.lateral
        ? []
        : [
            {
              field: "photos.lateral",
              message:
                "Add a lateral photo: the skull from the side. It is the one photo every record needs.",
            },
          ],
  },
  {
    id: "IMG-TYPE",
    revision: 1,
    scope: "photo",
    severity: "block",
    title: "JPEG, PNG or WebP, with a single frame",
    guide: { page: "photo-guide", anchor: "files" },
    runsIn: ["browser", "server", "processing"],
    check: eachPhoto((view, photo, { context }) =>
      photoTypeProblem(
        view,
        photo.media_type,
        photo.frames ?? 1,
        context.config,
      ),
    ),
  },
  {
    id: "IMG-SIZE",
    revision: 1,
    scope: "photo",
    severity: "block",
    title: "Long edge at least the minimum; at most the decoded-size limit",
    guide: { page: "photo-guide", anchor: "files" },
    runsIn: ["browser", "server", "processing"],
    check: eachPhoto((view, photo, { context }) =>
      photoSizeProblem(view, photo.width, photo.height, context.config),
    ),
  },
  {
    id: "IMG-DUP-SELF",
    revision: 1,
    scope: "submission",
    severity: "block",
    title: "The same photo is used for two views",
    guide: { page: "photo-guide", anchor: "views" },
    runsIn: ["browser", "server", "processing"],
    check: (subject) => {
      const all = photos(subject);
      const threshold = subject.context.config.photos.self_duplicate_distance;
      const findings: FindingDraft[] = [];
      for (let index = 1; index < all.length; index += 1) {
        const [view, photo] = all[index]!;
        const earlier = all.slice(0, index).find(([, other]) => {
          if (other.sha256 === photo.sha256) return true;
          return (
            other.fingerprint !== undefined &&
            photo.fingerprint !== undefined &&
            other.fingerprint.hash.length === photo.fingerprint.hash.length &&
            fingerprintDistance(other.fingerprint, photo.fingerprint) <=
              threshold
          );
        });
        if (earlier) {
          findings.push({
            field: `photos.${view}`,
            message: `The ${viewNames[view]} photo is the same as the ${viewNames[earlier[0]]} photo. Each view needs its own photo.`,
          });
        }
      }
      return findings;
    },
  },
  {
    id: "IMG-DUP-PUBLISHED",
    revision: 1,
    scope: "photo",
    severity: "block",
    title: "Near-identical to a published collection photograph",
    guide: { page: "photo-guide", anchor: "own-photos" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const match = closestPublished(photo, context.publishedPhotos);
      return match &&
        match.distance <= context.config.photos.published_duplicate_distance
        ? `The ${viewNames[view]} photo matches a photograph already in the collection (${match.specimenId}). Please send your own photos. If this is wrong, contact us.`
        : null;
    }),
  },
  {
    id: "IMG-SIMILAR-PUBLISHED",
    revision: 1,
    scope: "photo",
    severity: "warn",
    title: "Very similar to a published collection photograph",
    guide: { page: "photo-guide", anchor: "own-photos" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const match = closestPublished(photo, context.publishedPhotos);
      const {
        published_duplicate_distance: block,
        published_similar_distance: warn,
      } = context.config.photos;
      return match && match.distance > block && match.distance <= warn
        ? `The ${viewNames[view]} photo looks very similar to a photograph already in the collection (${match.specimenId}). Confirm that you took it yourself.`
        : null;
    }),
  },
  {
    id: "IMG-SUBJECT-RES",
    revision: 1,
    scope: "photo",
    severity: "warn",
    title: "The skull itself is small in the photo",
    guide: { page: "photo-guide", anchor: "framing" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const minimum = context.config.photos.min_subject_long_edge_px;
      return photo.subject &&
        Math.max(photo.subject.width, photo.subject.height) < minimum
        ? `The skull covers fewer than ${minimum.toLocaleString("en")} pixels in the ${viewNames[view]} photo. Use optical zoom or a higher resolution to capture more detail.`
        : null;
    }),
  },
  {
    id: "IMG-SHARP",
    revision: 1,
    scope: "photo",
    severity: "warn",
    title: "The skull looks soft or out of focus",
    guide: { page: "photo-guide", anchor: "focus" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const quality = exactQuality(photo);
      return quality && quality.blur > context.config.photos.quality.max_blur
        ? `The ${viewNames[view]} photo looks soft or out of focus. Visitors zoom into the detail, so hold the camera steady (or use a timer) and focus on the skull itself.`
        : null;
    }),
  },
  {
    id: "IMG-EXPOSURE",
    revision: 1,
    scope: "photo",
    severity: "warn",
    title: "Clipped highlights, or too dark",
    guide: { page: "photo-guide", anchor: "light" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const quality = exactQuality(photo);
      if (!quality) return null;
      const limits = context.config.photos.quality;
      if (quality.clipped_highlights > limits.max_clipped_share) {
        return `${Math.round(quality.clipped_highlights * 100)}% of the skull is pure white in the ${viewNames[view]} photo, so its detail is lost. Use softer light or lower the exposure.`;
      }
      return quality.highlight_level < limits.min_highlight_level
        ? `The ${viewNames[view]} photo is too dark: even the brightest bone is grey. Add light or raise the exposure.`
        : null;
    }),
  },
  {
    id: "IMG-FRAMING",
    revision: 2,
    scope: "photo",
    severity: "warn",
    title: "The skull touches the edge of the photo",
    guide: { page: "photo-guide", anchor: "framing" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const quality = exactQuality(photo);
      if (
        !quality ||
        quality.edge_contact <= context.config.photos.quality.max_edge_contact
      ) {
        return null;
      }
      // The checking model's outline may include a stand or paper the skull
      // rests on; a cut-out's alpha is the skull alone.
      return quality.mask === "model"
        ? `Something touches the edge of the ${viewNames[view]} photo: the skull itself, so part of it may be cut off, or something it rests on, which the cut-out would keep. Check the outline in the preview. Retake if any bone is missing or a support is visible.`
        : `The skull touches the edge of the ${viewNames[view]} photo, so part of it may be cut off. Check that the entire outline is visible.`;
    }),
  },
  {
    id: "IMG-CAST",
    revision: 1,
    scope: "photo",
    severity: "tip",
    title: "A strong colour cast",
    guide: { page: "photo-guide", anchor: "colour" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const quality = exactQuality(photo);
      if (!quality) return null;
      const { cast_reference: reference, max_cast_distance: limit } =
        context.config.photos.quality;
      const da = quality.cast_a - reference.a;
      const db = quality.cast_b - reference.b;
      if (Math.hypot(da, db) <= limit) return null;
      const tint =
        Math.abs(da) > Math.abs(db)
          ? da < 0
            ? "green"
            : "magenta"
          : db < 0
            ? "blue"
            : "orange";
      return `The ${viewNames[view]} photo has a ${tint} colour cast. Daylight, or your camera's white-balance setting, shows the bone's true colour.`;
    }),
  },
  {
    id: "IMG-CUTOUT",
    revision: 2,
    scope: "photo",
    severity: "warn",
    title: "The automatic cut-out is uncertain or needs a new photo",
    guide: { page: "photo-guide", anchor: "background" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const cutout = photo.cutout;
      if (!cutout) {
        // Before Submit: the form's preview of the trimmed cut-out
        // (`checker.ts`). A skull touching the frame is IMG-FRAMING's.
        const quality = exactQuality(photo);
        const framing =
          quality !== null &&
          quality.edge_contact > context.config.photos.quality.max_edge_contact;
        const reasons = (photo.outline?.reasons ?? []).filter(
          (reason) => !(reason === "edge" && framing),
        );
        if (reasons.length === 0) return null;
        const kept = reasons
          .map((reason) =>
            reason === "edge"
              ? "something that reaches the edge of the photo"
              : "the skull's reflection",
          )
          .join(" and ");
        return `The automatic cut-out of the ${viewNames[view]} photo would keep ${kept} along with the skull. ${reasons.map((reason) => retakeTips[reason]).join(" ")} Replace the photo if you can; otherwise the curator decides.`;
      }
      if (cutout.outcome === "clean") return null;
      if (cutout.outcome === "rough-edge") {
        return `The automatic cut-out of the ${viewNames[view]} photo was uncertain, so a slightly wider outline was used. It keeps all the bone and may keep a thin rim of background.`;
      }
      const tips = cutout.reasons.flatMap((reason) =>
        reason === "disagreement" ? [] : [retakeTips[reason]],
      );
      return `The background could not be removed cleanly from the ${viewNames[view]} photo. ${tips.join(" ")}`;
    }),
  },
];

/**
 * The photo's quality statistics when its subject outline is reliable: a
 * transparent cut-out, a photo whose automatic cut-out processing
 * re-measured, or the checking model's outline (Gate 5, Q6: on the
 * benchmark its statistics changed no warning against the owner's own
 * cut-outs). The background-colour estimate also takes in stands, plates
 * and cloth (plan section 17, calibration), so it is never used.
 */
function exactQuality(photo: PhotoAnswer) {
  const quality = photo.quality;
  return quality &&
    quality.version === photoQualityVersion &&
    (quality.mask === "alpha" || quality.mask === "model")
    ? quality
    : null;
}

function closestPublished(
  photo: PhotoAnswer,
  published: RuleSubject["context"]["publishedPhotos"],
) {
  if (!photo.fingerprint || !published) return null;
  let best: { distance: number; specimenId: string } | null = null;
  for (const candidate of published.photos) {
    if (candidate.hash.length !== photo.fingerprint.hash.length) continue;
    const distance = fingerprintDistance(photo.fingerprint, candidate);
    if (!best || distance < best.distance) {
      best = { distance, specimenId: candidate.specimen_id };
    }
  }
  return best;
}
