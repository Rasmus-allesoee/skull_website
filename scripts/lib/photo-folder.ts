import { createHash } from "node:crypto";

import {
  photoVariantQuality,
  photoVariantWidths,
} from "../../src/config/photos";

/** The variant settings a published folder was made with. */
export const photoVariantSettings = `${photoVariantWidths.join(",")}@q${photoVariantQuality}`;

/**
 * A published photo's folder name (ADR 0021): the view and 12 hex digits of
 * the SHA-256 of the master's SHA-256 and the variant settings. A changed
 * photo, or changed widths or quality, gets a new folder, so a published file
 * never changes and an older deployment still finds the files it asks for.
 */
export function photoFolderName(view: string, masterSha256: string): string {
  const digest = createHash("sha256")
    .update(`${masterSha256}:${photoVariantSettings}`)
    .digest("hex");
  return `${view}-${digest.slice(0, 12)}`;
}
