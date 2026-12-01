import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";

import { fingerprintDistance } from "../photo-fingerprint";
import type { PhotoAnswer } from "../schema";
import type { FindingDraft, RuleDefinition, RuleSubject } from "./types";

/**
 * Photo rules that can be decided from a photo's description: type, size and
 * duplicates. Rules that need pixel statistics (sharpness, exposure,
 * background, framing, colour cast) come with the photo-analysis worker in
 * Gate 3, after their thresholds are calibrated (plan section 5.4).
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

export const photoRules: RuleDefinition[] = [
  {
    id: "IMG-LATERAL",
    revision: 1,
    scope: "submission",
    severity: "block",
    title: "A lateral photo is required",
    guide: { page: "photo-guide", anchor: "lateral" },
    runsIn: ["browser", "server", "processing"],
    check: ({ answers }) =>
      answers.photos?.lateral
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
    check: eachPhoto((view, photo, { context }) => {
      if (
        photo.media_type === "image/heic" ||
        photo.media_type === "image/heif"
      ) {
        return `The ${viewNames[view]} photo is in HEIC format. Choose "Most compatible" in your iPhone camera settings, or export it as JPEG.`;
      }
      if (!context.config.photos.media_types.includes(photo.media_type)) {
        return `The ${viewNames[view]} photo must be a JPEG, PNG or WebP image.`;
      }
      if ((photo.frames ?? 1) > 1) {
        return `The ${viewNames[view]} photo is animated. Use a still image.`;
      }
      return null;
    }),
  },
  {
    id: "IMG-SIZE",
    revision: 1,
    scope: "photo",
    severity: "block",
    title: "Long edge at least the minimum; at most the decoded-size limit",
    guide: { page: "photo-guide", anchor: "files" },
    runsIn: ["browser", "server", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const { min_long_edge_px: minEdge, max_megapixels: maxMegapixels } =
        context.config.photos;
      if (Math.max(photo.width, photo.height) < minEdge) {
        return `The ${viewNames[view]} photo is ${photo.width} × ${photo.height} pixels. Use one at least ${minEdge.toLocaleString("en")} pixels on its longest side.`;
      }
      if ((photo.width * photo.height) / 1_000_000 > maxMegapixels) {
        return `The ${viewNames[view]} photo is larger than ${maxMegapixels} megapixels. Use a smaller export.`;
      }
      return null;
    }),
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
    guide: { page: "photo-guide", anchor: "distance-and-zoom" },
    runsIn: ["browser", "processing"],
    check: eachPhoto((view, photo, { context }) => {
      const minimum = context.config.photos.min_subject_long_edge_px;
      return photo.subject &&
        Math.max(photo.subject.width, photo.subject.height) < minimum
        ? `The skull covers fewer than ${minimum.toLocaleString("en")} pixels in the ${viewNames[view]} photo. Move closer or crop less, so details stay sharp.`
        : null;
    }),
  },
];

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
