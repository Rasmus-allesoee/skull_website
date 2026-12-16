/**
 * Image delivery without runtime transformations (ADR 0021).
 *
 * Specimen photographs live on a free static host as a full-size master and
 * fixed WebP variants; the site's other images get the same variants at
 * build time under `/_img/`. `next/image` asks only for these widths, so no
 * server ever resizes an image on request.
 */

/** The variant widths written below each master's own width. */
export const photoVariantWidths = [320, 640, 960, 1600] as const;

/** The largest master: a photo's longest edge is at most this many pixels. */
export const photoMasterMaxEdge = 3200;

/**
 * `next/image` widths: the variants plus the largest master, which the loader
 * answers with the master itself. `imageSizes` must stay below the smallest
 * device size, so the smallest variant is the only image size.
 */
export const imageLoaderSizes = {
  imageSizes: [photoVariantWidths[0]],
  deviceSizes: [...photoVariantWidths.slice(1), photoMasterMaxEdge],
};

/**
 * Hosts allowed to serve specimen photographs. A record names its host in
 * `origin`; a full host is followed by the next one, so published paths
 * never move (ADR 0021).
 */
export const photoHostOrigins = [
  "https://skull-collection-media.skull-collection.workers.dev",
] as const;

/** Where newly published photos go. */
export const currentPhotoHostOrigin = photoHostOrigins[0];

/**
 * A published photo's file: `specimens/{SPEC-ID}/{view}-{sha12}/{width}.webp`
 * on its host. The width is the file's own pixel width.
 */
export const photoFilePattern =
  /^\/specimens\/SPEC-\d{4,}\/[a-z]+(?:-[a-z]+)*-[0-9a-f]{12}\/(\d+)\.webp$/;

/** The folder of a build-time variant of an image under `public/media/`. */
export const localVariantPrefix = "/_img";
