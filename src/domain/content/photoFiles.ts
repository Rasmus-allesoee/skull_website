import { z } from "zod";

import {
  photoHostOrigins,
  photoMasterMaxEdge,
  photoVariantWidths,
} from "@/config/photos";

import { canonicalViews } from "./types";

/**
 * What was published for a specimen's photographs (ADR 0021):
 * `content/media-files/{SPEC-ID}.json`. Only the publication command writes
 * it, after the files are on the host. The build reads these facts instead
 * of the image files, which live on the host and in the private archive.
 */

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const pixels = z.number().int().positive().max(photoMasterMaxEdge);

const photoVariantSchema = z.strictObject({
  width: z
    .number()
    .int()
    .refine(
      (width) => (photoVariantWidths as readonly number[]).includes(width),
      "A variant width must be one of the fixed variant widths",
    ),
  height: pixels,
  bytes: z.number().int().positive(),
  sha256,
});

export const photoFileSchema = z.strictObject({
  view: z.enum(canonicalViews),
  /** The photo's folder on the host; its files are `{width}.webp`. */
  path: z
    .string()
    .regex(/^specimens\/SPEC-\d{4,}\/[a-z]+(?:-[a-z]+)*-[0-9a-f]{12}$/),
  width: pixels,
  height: pixels,
  bytes: z.number().int().positive(),
  sha256,
  subject_bounds: z.strictObject({
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  /** Alpha-derived pointer path in a normalized 0–100 viewBox. */
  hit_path: z.string().min(1),
  /** The duplicate-photo fingerprint (submission rule PHOTO-DUPLICATE). */
  fingerprint: z.strictObject({
    settings: z.string().regex(/^\d+:\d+$/),
    hash: z.string().regex(/^[0-9a-f]+$/),
    mirrored: z.string().regex(/^[0-9a-f]+$/),
  }),
  variants: z.array(photoVariantSchema),
});

export const photoFilesSchema = z.strictObject({
  schema_version: z.literal(1),
  specimen_id: z.string().regex(/^SPEC-\d{4,}$/),
  origin: z.enum(photoHostOrigins),
  photos: z.array(photoFileSchema).min(1),
});

export type PhotoFile = z.infer<typeof photoFileSchema>;
export type PhotoFiles = z.infer<typeof photoFilesSchema>;

/** The widths a photo must have variants for: every one below its own. */
export function expectedVariantWidths(width: number): number[] {
  return photoVariantWidths.filter((variant) => variant < width);
}

/** A published file's address: the master, or the variant of `width`. */
export function photoFileUrl(
  origin: string,
  photo: Pick<PhotoFile, "path" | "width">,
  width: number = photo.width,
): string {
  return `${origin}/${photo.path}/${width}.webp`;
}
