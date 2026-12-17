"use client";

import {
  localVariantPrefix,
  photoFilePattern,
  photoVariantWidths,
} from "@/config/photos";

/**
 * The site's `next/image` loader (ADR 0021): every width it is asked for is
 * a file that already exists, so nothing is resized on request.
 *
 * - A specimen photo on its host (`…/{width}.webp`) maps to the variant of
 *   that width, or to the master when the master is no wider.
 * - An image under `/media/` maps to its build-time variant under `/_img/`.
 * - Anything else (such as iNaturalist's reference photos in the submission
 *   form) is used as it is.
 */
export default function imageLoader({
  src,
  width,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  if (src.startsWith("https://")) {
    const url = new URL(src);
    const match = photoFilePattern.exec(url.pathname);
    if (!match) return src;
    const masterWidth = Number(match[1]);
    if (
      width >= masterWidth ||
      !(photoVariantWidths as readonly number[]).includes(width)
    ) {
      return src;
    }
    url.pathname = url.pathname.replace(/\d+\.webp$/, `${width}.webp`);
    return url.toString();
  }
  if (src.startsWith("/media/")) {
    return `${localVariantPrefix}/${width}${src.split("?")[0]}`;
  }
  return src;
}
