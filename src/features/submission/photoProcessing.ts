import type { CanonicalView } from "@/domain/content/types";
import { previewCutout, scalePlane } from "@/domain/submissions/checker";
import type { RulesConfig } from "@/domain/submissions/config";
import type { Plane } from "@/domain/submissions/cutout";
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

import { findSubjectInBrowser } from "./checker";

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
 * 3. For a photo with a background, the checking model (`checker.ts`, owner
 *    decision Q6) finds the skull. Its outline goes into the alpha channel,
 *    so the statistics below measure the skull, not the background, and it
 *    previews the automatic cut-out (`outline`). If the checker cannot run,
 *    the background-colour estimate stands in and processing checks later.
 * 4. The normalized pixels give the fingerprint and quality statistics, and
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
  /** The checker's outline on the site's charcoal: roughly what the cut-out keeps. */
  cutoutPreview: Blob | null;
  /** Why a photo with a background could not be checked here, if it could not. */
  checkerProblem: string | null;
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

const fullFrame = (size: { width: number; height: number }) => ({
  x: 0,
  y: 0,
  width: size.width,
  height: size.height,
});

/**
 * The pixels with the checker's subject as their alpha. `region` is where
 * the pixels lie in a frame of `frame` size; the subject plane covers the
 * whole frame at its own size.
 */
function withSubjectAlpha(
  image: PixelImage,
  subject: Plane,
  region: { x: number; y: number; width: number; height: number },
  frame: { width: number; height: number },
): PixelImage {
  const data = new Uint8ClampedArray(image.data);
  const sx = subject.width / frame.width;
  const sy = subject.height / frame.height;
  for (let y = 0; y < image.height; y++) {
    const fy = Math.min(
      subject.height - 1,
      Math.max(
        0,
        (region.y + ((y + 0.5) * region.height) / image.height) * sy - 0.5,
      ),
    );
    const y0 = Math.floor(fy);
    const y1 = Math.min(subject.height - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < image.width; x++) {
      const fx = Math.min(
        subject.width - 1,
        Math.max(
          0,
          (region.x + ((x + 0.5) * region.width) / image.width) * sx - 0.5,
        ),
      );
      const x0 = Math.floor(fx);
      const x1 = Math.min(subject.width - 1, x0 + 1);
      const wx = fx - x0;
      const p = subject.data;
      const value =
        (p[y0 * subject.width + x0]! * (1 - wx) +
          p[y0 * subject.width + x1]! * wx) *
          (1 - wy) +
        (p[y1 * subject.width + x0]! * (1 - wx) +
          p[y1 * subject.width + x1]! * wx) *
          wy;
      data[(y * image.width + x) * image.channels + 3] = Math.round(
        value * 255,
      );
    }
  }
  return { ...image, data };
}

/** The pixels over the site's charcoal stage, by their alpha. */
function onCharcoal(image: PixelImage): Surface {
  const layer = createSurface(image.width, image.height);
  layer.context.putImageData(
    new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
    0,
    0,
  );
  const stage = createSurface(image.width, image.height);
  stage.context.fillStyle = "#0b0d0c";
  stage.context.fillRect(0, 0, image.width, image.height);
  stage.context.drawImage(layer.canvas, 0, 0);
  return stage;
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

    let subject: Plane | null = null;
    let checkerProblem: string | null = null;
    if (!transparent) {
      const checker = config.photos.checker;
      const working = fit(
        target.width,
        target.height,
        checker.working_long_edge,
      );
      const workingSurface =
        working.width === overviewSize.width &&
        working.height === overviewSize.height
          ? overviewSurface
          : drawScaled(normalized.canvas, working.width, working.height);
      try {
        subject = await findSubjectInBrowser({
          width: working.width,
          height: working.height,
          config: checker,
          sample: async (region, size) => {
            const input = createSurface(size, size);
            input.context.drawImage(
              workingSurface.canvas,
              region.x,
              region.y,
              region.width,
              region.height,
              0,
              0,
              size,
              size,
            );
            return pixels(input).data;
          },
        });
      } catch (error) {
        // The technical reason is for the console; the person reads why it
        // matters to them.
        console.warn("The photo checker could not run:", error);
        checkerProblem =
          "The photo checker could not start in this browser, so sharpness, exposure and the background were not checked here.";
      }
    }

    const overview = photoOverview(
      subject
        ? withSubjectAlpha(
            pixels(overviewSurface),
            subject,
            fullFrame(overviewSize),
            overviewSize,
          )
        : pixels(overviewSurface),
    );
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
    const blur = photoBlur(
      subject
        ? withSubjectAlpha(pixels(detailSurface), subject, region, target)
        : pixels(detailSurface),
      overview.backgroundModel,
    );
    const fingerprintSize = fit(
      target.width,
      target.height,
      fingerprintSourceEdge,
    );
    const fingerprintPixels = pixels(
      drawScaled(
        normalized.canvas,
        fingerprintSize.width,
        fingerprintSize.height,
      ),
    );
    const fingerprint = photoFingerprint(
      subject
        ? withSubjectAlpha(
            fingerprintPixels,
            subject,
            fullFrame(fingerprintSize),
            fingerprintSize,
          )
        : fingerprintPixels,
    );
    const previewSize = fit(target.width, target.height, previewEdge);
    const preview = await encode(
      drawScaled(overviewSurface.canvas, previewSize.width, previewSize.height),
      transparent ? "image/png" : "image/jpeg",
      transparent ? undefined : 0.85,
    );

    let outline: PhotoAnswer["outline"];
    let cutoutPreview: Blob | null = null;
    if (subject) {
      const { checker, cutout } = config.photos;
      const assessment = fit(
        target.width,
        target.height,
        cutout.assessment_long_edge,
      );
      const assessmentPixels = pixels(
        drawScaled(normalized.canvas, assessment.width, assessment.height),
      );
      const luminance = new Float32Array(assessment.width * assessment.height);
      for (let i = 0; i < luminance.length; i++) {
        const offset = i * 4;
        luminance[i] =
          0.2126 * assessmentPixels.data[offset]! +
          0.7152 * assessmentPixels.data[offset + 1]! +
          0.0722 * assessmentPixels.data[offset + 2]!;
      }
      const result = previewCutout({
        view,
        subject: scalePlane(subject, assessment.width, assessment.height),
        luminance,
        checker,
        cutout,
      });
      outline = {
        method: `${checker.file.replace(/\.onnx$/, "")}@${checker.version}`,
        reasons: result.reasons,
        signals: result.signals,
      };
      cutoutPreview = await encode(
        onCharcoal(
          withSubjectAlpha(
            pixels(
              drawScaled(
                overviewSurface.canvas,
                previewSize.width,
                previewSize.height,
              ),
            ),
            subject,
            fullFrame(previewSize),
            previewSize,
          ),
        ),
        "image/jpeg",
        0.85,
      );
    }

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
      quality: toPhotoQuality(overview, blur, subject !== null),
      ...(outline ? { outline } : {}),
    };
    return {
      ok: true,
      photo: {
        descriptor,
        bytes,
        preview,
        cutoutPreview,
        checkerProblem,
        originalWidth: bitmap.width,
        originalHeight: bitmap.height,
        capturedOn: header.capturedOn,
      },
    };
  } finally {
    bitmap.close();
  }
}
