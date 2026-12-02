import type { CanonicalView } from "@/domain/content/types";
import type { RulesConfig } from "@/domain/submissions/config";
import {
  orientedSize,
  readImageHeader,
} from "@/domain/submissions/image-header";
import {
  fingerprintSourceEdge,
  photoFingerprint,
} from "@/domain/submissions/photo-fingerprint";
import type { PixelImage } from "@/domain/submissions/photo-fingerprint";
import {
  detailCrop,
  photoBlur,
  photoOverview,
  qualityOverviewEdge,
  toPhotoQuality,
} from "@/domain/submissions/photo-metrics";
import {
  photoSizeProblem,
  photoTypeProblem,
} from "@/domain/submissions/rules/photos";
import type { PhotoAnswer } from "@/domain/submissions/schema";

/**
 * Turns a chosen file into what the form stores and packages (submission
 * plan section 4.3, step 2). It runs in a Web Worker where the browser
 * offers `OffscreenCanvas`, and on the main thread otherwise.
 *
 * 1. The header decides, before decoding, whether the file can be used: its
 *    real format, its animation, and a decoded size under the megapixel
 *    limit (a decompression-bomb guard).
 * 2. The photo is decoded once, upright, and drawn at its normalized size:
 *    at most {@link normalizedEdge} pixels on the long side, or
 *    {@link cutoutEdge} for a transparent cut-out. Drawing through a canvas
 *    drops every metadata field, EXIF GPS included.
 * 3. The normalized pixels give the fingerprint and quality statistics, and
 *    are encoded as the package copy: PNG for a cut-out (exact alpha), JPEG
 *    otherwise (see plan section 17 for the size measurements).
 */

export const normalizedEdge = 4096;
export const cutoutEdge = 3200;
/** Long edge of the preview the form shows in the photo slot. */
export const previewEdge = 640;
export const jpegQuality = 0.92;
/** Files larger than this are refused before reading them into memory. */
export const maxFileBytes = 100 * 1024 * 1024;

export interface ProcessedPhoto {
  descriptor: PhotoAnswer;
  /** The normalized file, as it goes into the package. */
  bytes: Uint8Array<ArrayBuffer>;
  preview: Blob;
  originalWidth: number;
  originalHeight: number;
  capturedOn: string | null;
}

export type ProcessResult =
  { ok: true; photo: ProcessedPhoto } | { ok: false; message: string };

type Canvas = OffscreenCanvas | HTMLCanvasElement;
type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
type Source = ImageBitmap | Canvas;

interface Surface {
  canvas: Canvas;
  context: Context;
  width: number;
  height: number;
}

function createSurface(width: number, height: number): Surface {
  const canvas: Canvas =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  }) as Context | null;
  if (!context) throw new Error("This browser cannot draw images.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { canvas, context, width, height };
}

/** Scales in halving steps, so large reductions stay sharp and alias-free. */
function drawScaled(source: Source, width: number, height: number): Surface {
  let current: { source: Source; width: number; height: number } = {
    source,
    width: source.width,
    height: source.height,
  };
  while (
    current.width / 2 >= width * 1.5 &&
    current.height / 2 >= height * 1.5
  ) {
    const half = createSurface(
      Math.round(current.width / 2),
      Math.round(current.height / 2),
    );
    half.context.drawImage(current.source, 0, 0, half.width, half.height);
    current = { source: half.canvas, width: half.width, height: half.height };
  }
  const target = createSurface(width, height);
  target.context.drawImage(current.source, 0, 0, width, height);
  return target;
}

function pixels(
  surface: Surface,
  region?: { x: number; y: number; width: number; height: number },
): PixelImage {
  const {
    x = 0,
    y = 0,
    width = surface.width,
    height = surface.height,
  } = region ?? {};
  const image = surface.context.getImageData(x, y, width, height);
  return { data: image.data, width, height, channels: 4 };
}

async function encode(surface: Surface, type: string, quality?: number) {
  const canvas = surface.canvas;
  if ("convertToBlob" in canvas) {
    return canvas.convertToBlob({ type, ...(quality ? { quality } : {}) });
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed"))),
      type,
      quality,
    ),
  );
}

const fit = (width: number, height: number, edge: number) => {
  const scale = Math.min(1, edge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (error) {
    // Older engines reject the option value; they apply EXIF orientation by default.
    if (error instanceof TypeError) return createImageBitmap(file);
    throw error;
  }
}

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function processPhoto(
  file: Blob,
  view: CanonicalView,
  config: RulesConfig,
): Promise<ProcessResult> {
  if (file.size > maxFileBytes) {
    return {
      ok: false,
      message: `This file is larger than ${maxFileBytes / 1024 / 1024} MB. Export the photo at a smaller size.`,
    };
  }
  const original = new Uint8Array(await file.arrayBuffer());
  const header = readImageHeader(original);
  const typeProblem = photoTypeProblem(
    view,
    header.mediaType,
    header.frames,
    config,
  );
  if (typeProblem) return { ok: false, message: typeProblem };
  const size = orientedSize(header);
  if (!size) {
    return {
      ok: false,
      message:
        "This file could not be read as a photo. Export it again as JPEG or PNG.",
    };
  }
  // Only the decompression-bomb guard applies before decoding; a small photo
  // is accepted here and reported by rule IMG-SIZE like any other finding.
  if ((size.width * size.height) / 1_000_000 > config.photos.max_megapixels) {
    return {
      ok: false,
      message: photoSizeProblem(view, size.width, size.height, config)!,
    };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(new Blob([original], { type: header.mediaType }));
  } catch {
    return {
      ok: false,
      message:
        "This photo could not be decoded. Export it again as JPEG or PNG.",
    };
  }
  try {
    const target = fit(
      bitmap.width,
      bitmap.height,
      header.alphaCapable ? cutoutEdge : normalizedEdge,
    );
    const normalized = drawScaled(bitmap, target.width, target.height);
    const full = pixels(normalized);
    let transparent = false;
    for (let offset = 3; offset < full.data.length; offset += 4) {
      if ((full.data[offset] ?? 255) < 250) {
        transparent = true;
        break;
      }
    }
    const mediaType = transparent ? "image/png" : "image/jpeg";
    const encoded = await encode(
      normalized,
      mediaType,
      transparent ? undefined : jpegQuality,
    );
    const bytes = new Uint8Array(await encoded.arrayBuffer());

    const overviewSize = fit(target.width, target.height, qualityOverviewEdge);
    const overviewSurface = drawScaled(
      normalized.canvas,
      overviewSize.width,
      overviewSize.height,
    );
    const overview = photoOverview(pixels(overviewSurface));
    const { region, scale } = detailCrop(overview, target.width, target.height);
    const detailSurface = createSurface(
      Math.max(1, Math.round(region.width * scale)),
      Math.max(1, Math.round(region.height * scale)),
    );
    detailSurface.context.drawImage(
      normalized.canvas,
      region.x,
      region.y,
      region.width,
      region.height,
      0,
      0,
      detailSurface.width,
      detailSurface.height,
    );
    const blur = photoBlur(pixels(detailSurface), overview.backgroundModel);
    const fingerprintSize = fit(
      target.width,
      target.height,
      fingerprintSourceEdge,
    );
    const fingerprint = photoFingerprint(
      pixels(
        drawScaled(
          normalized.canvas,
          fingerprintSize.width,
          fingerprintSize.height,
        ),
      ),
    );
    const previewSize = fit(target.width, target.height, previewEdge);
    const preview = await encode(
      drawScaled(overviewSurface.canvas, previewSize.width, previewSize.height),
      transparent ? "image/png" : "image/jpeg",
      transparent ? undefined : 0.85,
    );

    const descriptor: PhotoAnswer = {
      file: `photos/${view}.${transparent ? "png" : "jpg"}`,
      media_type: mediaType,
      bytes: bytes.byteLength,
      width: target.width,
      height: target.height,
      sha256: await sha256(bytes),
      has_alpha: transparent,
      frames: 1,
      fingerprint,
      subject: {
        width: Math.max(1, Math.round(overview.subject.width * target.width)),
        height: Math.max(
          1,
          Math.round(overview.subject.height * target.height),
        ),
      },
      quality: toPhotoQuality(overview, blur),
    };
    return {
      ok: true,
      photo: {
        descriptor,
        bytes,
        preview,
        originalWidth: bitmap.width,
        originalHeight: bitmap.height,
        capturedOn: header.capturedOn,
      },
    };
  } finally {
    bitmap.close();
  }
}
