import type { PixelImage, PixelRegion } from "./photo-fingerprint";

/**
 * Pixel statistics for the photo-quality rules IMG-SHARP, IMG-EXPOSURE,
 * IMG-FRAMING and IMG-CAST (submission plan section 5.4). Pure arithmetic
 * on decoded pixels, like the fingerprint, so the form's worker (canvas
 * `ImageData`) and ingest (Sharp) compute the same numbers.
 *
 * Two passes keep the cost small:
 *
 * 1. {@link photoOverview} reads the photo scaled so its longest edge is
 *    {@link qualityOverviewEdge} pixels. It finds the subject and measures
 *    exposure, colour and edge contact.
 * 2. {@link photoBlur} reads only the subject's crop from a larger copy,
 *    scaled so the subject's longest side is at most
 *    {@link qualityDetailEdge} pixels, and measures blur where the site's
 *    zoom shows detail.
 *
 * The subject is exact for a transparent cut-out (its alpha). For a photo
 * with a background, the form and processing put the checking model's
 * outline (`checker.ts`) into the alpha channel first (Gate 5, owner
 * decision Q6); only without it is the subject estimated from the colour of
 * a band around the frame. Calibration on the owner's 76 unedited photos (section 17)
 * showed that estimate also takes in stands, plates, paper and velvet folds,
 * so the rules use these statistics only with an exact mask: a cut-out now,
 * and an automatic cut-out's mask once Gate 4 provides one. The statistics
 * are still recorded for every photo, marked with how the mask was found.
 */

export const qualityOverviewEdge = 1024;
export const qualityDetailEdge = 2048;
/** Version of the statistics below; rules ignore numbers from another version. */
export const photoQualityVersion = 1;

const alphaThreshold = 64;
/** RGB distance from the background colour that marks a subject pixel. */
const backgroundTolerance = 48;
/** Band around the frame used for the background colour, as a share of the short edge. */
const backgroundBand = 0.03;
/** A channel at or above this value is clipped. */
const clippedLevel = 250;
/** Half-width of the re-blur filter in {@link photoBlur}. */
const blurRadius = 4;

export interface BackgroundModel {
  /** Median RGB of the band around the frame. */
  colour: [number, number, number];
}

export interface PhotoOverview {
  transparent: boolean;
  /** Subject bounding box as shares of the frame (0–1). */
  subject: { x: number; y: number; width: number; height: number };
  /** Share of the frame's outermost pixels that belong to the subject. */
  edgeContact: number;
  /** Share of subject pixels with a clipped channel. */
  clippedHighlights: number;
  /** Luma (0–255) that the brightest 2% of subject pixels reach: low when under-exposed. */
  highlightLevel: number;
  /** Mean colour of the subject's unclipped pixels in CIELAB (D65): a* and b*. */
  cast: { a: number; b: number };
  /** Background model for {@link photoBlur}; null for a transparent photo. */
  backgroundModel: BackgroundModel | null;
}

/** What a photo's description records (`quality` in the submission schema). */
export interface PhotoQuality {
  version: typeof photoQualityVersion;
  /**
   * How the subject was found: a cut-out's alpha, the checking model's
   * outline carried in the alpha channel (`checker.ts`), or estimated from
   * a background.
   */
  mask: "alpha" | "model" | "estimated";
  blur: number;
  clipped_highlights: number;
  highlight_level: number;
  cast_a: number;
  cast_b: number;
  edge_contact: number;
}

/** Whether any pixel is meaningfully transparent. */
export function isTransparent(image: PixelImage): boolean {
  if (image.channels !== 4) return false;
  for (let offset = 3; offset < image.data.length; offset += 4) {
    if ((image.data[offset] ?? 255) < 250) return true;
  }
  return false;
}

/** Median colour of the band around the frame. */
export function backgroundModel(image: PixelImage): BackgroundModel {
  const { data, width, height, channels } = image;
  const band = Math.max(
    1,
    Math.round(Math.min(width, height) * backgroundBand),
  );
  const histograms = [0, 1, 2].map(() => new Uint32Array(256));
  let count = 0;
  forEachBandPixel(width, height, band, (index) => {
    const offset = index * channels;
    histograms[0]![data[offset] ?? 0]! += 1;
    histograms[1]![data[offset + 1] ?? 0]! += 1;
    histograms[2]![data[offset + 2] ?? 0]! += 1;
    count += 1;
  });
  return {
    colour: histograms.map((histogram) =>
      histogramMedian(histogram, count),
    ) as [number, number, number],
  };
}

/** A per-pixel subject mask (1 subject, 0 background) for either kind of photo. */
export function subjectMask(
  image: PixelImage,
  model: BackgroundModel | null,
): Uint8Array {
  const { data, width, height, channels } = image;
  const mask = new Uint8Array(width * height);
  if (!model) {
    for (let index = 0; index < mask.length; index += 1) {
      mask[index] =
        (data[index * channels + 3] ?? 255) > alphaThreshold ? 1 : 0;
    }
    return mask;
  }
  const [red, green, blue] = model.colour;
  const limit = backgroundTolerance * backgroundTolerance;
  for (let index = 0; index < mask.length; index += 1) {
    const offset = index * channels;
    const dr = (data[offset] ?? 0) - red;
    const dg = (data[offset + 1] ?? 0) - green;
    const db = (data[offset + 2] ?? 0) - blue;
    mask[index] = dr * dr + dg * dg + db * db > limit ? 1 : 0;
  }
  return mask;
}

/**
 * Whole-photo statistics. Call with the photo scaled so its longest edge is
 * {@link qualityOverviewEdge} pixels (smaller photos as they are).
 */
export function photoOverview(image: PixelImage): PhotoOverview {
  const { data, width, height, channels } = image;
  const transparent = isTransparent(image);
  const model = transparent ? null : backgroundModel(image);
  const mask = subjectMask(image, model);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let subjectPixels = 0;
  let clipped = 0;
  let unclipped = 0;
  const linearSum = [0, 0, 0];
  const lumaHistogram = new Uint32Array(256);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (mask[index] === 0) continue;
      subjectPixels += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const offset = index * channels;
      const red = data[offset] ?? 0;
      const green = data[offset + 1] ?? 0;
      const blue = data[offset + 2] ?? 0;
      lumaHistogram[Math.round(luma(red, green, blue))]! += 1;
      if (
        red >= clippedLevel ||
        green >= clippedLevel ||
        blue >= clippedLevel
      ) {
        clipped += 1;
        continue;
      }
      linearSum[0]! += linear[red]!;
      linearSum[1]! += linear[green]!;
      linearSum[2]! += linear[blue]!;
      unclipped += 1;
    }
  }

  let edgePixels = 0;
  let edgeSubject = 0;
  forEachBandPixel(width, height, 1, (index) => {
    edgePixels += 1;
    edgeSubject += mask[index] ?? 0;
  });

  const region: PixelRegion =
    maxX < 0
      ? { x: 0, y: 0, width, height }
      : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };

  return {
    transparent,
    subject: {
      x: region.x / width,
      y: region.y / height,
      width: region.width / width,
      height: region.height / height,
    },
    edgeContact: edgePixels === 0 ? 0 : edgeSubject / edgePixels,
    clippedHighlights: subjectPixels === 0 ? 0 : clipped / subjectPixels,
    highlightLevel: upperQuantile(lumaHistogram, subjectPixels, 0.02),
    cast:
      unclipped === 0
        ? { a: 0, b: 0 }
        : labChroma(
            linearSum[0]! / unclipped,
            linearSum[1]! / unclipped,
            linearSum[2]! / unclipped,
          ),
    backgroundModel: model,
  };
}

/**
 * The subject's crop in a larger copy of the photo, and the scale that makes
 * the subject's longest side at most {@link qualityDetailEdge} pixels.
 */
export function detailCrop(
  overview: PhotoOverview,
  width: number,
  height: number,
): { region: PixelRegion; scale: number } {
  const x = Math.min(width - 1, Math.floor(overview.subject.x * width));
  const y = Math.min(height - 1, Math.floor(overview.subject.y * height));
  const region = {
    x,
    y,
    width: Math.max(
      1,
      Math.min(width - x, Math.ceil(overview.subject.width * width)),
    ),
    height: Math.max(
      1,
      Math.min(height - y, Math.ceil(overview.subject.height * height)),
    ),
  };
  const longest = Math.max(region.width, region.height);
  return { region, scale: Math.min(1, qualityDetailEdge / longest) };
}

/**
 * A no-reference blur estimate inside the subject (Crété-Roffet et al.,
 * "The blur effect: perception and estimation with a new no-reference
 * perceptual blur metric", 2007): the photo is blurred again, and the less
 * the differences between neighbouring pixels drop, the blurrier it already
 * was. 0 is sharp, 1 completely blurred. Only pixels whose whole re-blur
 * window lies inside the subject count, so the subject's outline and the
 * background do not.
 */
export function photoBlur(
  image: PixelImage,
  model: BackgroundModel | null,
): number {
  const { data, width, height, channels } = image;
  if (width < 2 * blurRadius + 3 || height < 2 * blurRadius + 3) return 0;
  const interior = erode(
    subjectMask(image, model),
    width,
    height,
    blurRadius + 1,
  );
  const grey = new Float32Array(width * height);
  for (let index = 0; index < grey.length; index += 1) {
    const offset = index * channels;
    grey[index] = luma(
      data[offset] ?? 0,
      data[offset + 1] ?? 0,
      data[offset + 2] ?? 0,
    );
  }
  const horizontal = boxBlur(grey, width, height, blurRadius, true);
  const vertical = boxBlur(grey, width, height, blurRadius, false);

  let sumFH = 0;
  let sumVH = 0;
  let sumFV = 0;
  let sumVV = 0;
  for (let y = 1; y < height; y += 1) {
    for (let x = 1; x < width; x += 1) {
      const index = y * width + x;
      if (interior[index] === 0) continue;
      const left = index - 1;
      const up = index - width;
      const dfh = Math.abs(grey[index]! - grey[left]!);
      const dbh = Math.abs(horizontal[index]! - horizontal[left]!);
      const dfv = Math.abs(grey[index]! - grey[up]!);
      const dbv = Math.abs(vertical[index]! - vertical[up]!);
      sumFH += dfh;
      sumVH += Math.max(0, dfh - dbh);
      sumFV += dfv;
      sumVV += Math.max(0, dfv - dbv);
    }
  }
  if (sumFH === 0 || sumFV === 0) return 1;
  return Math.max((sumFH - sumVH) / sumFH, (sumFV - sumVV) / sumFV);
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;

/** The statistics a photo's description records, rounded for a stable payload. */
export function toPhotoQuality(
  overview: PhotoOverview,
  blur: number,
  /** Set when the alpha channel holds the checking model's outline. */
  fromModel = false,
): PhotoQuality {
  return {
    version: photoQualityVersion,
    mask: fromModel ? "model" : overview.transparent ? "alpha" : "estimated",
    blur: round(blur),
    clipped_highlights: round(overview.clippedHighlights),
    highlight_level: overview.highlightLevel,
    cast_a: round(overview.cast.a),
    cast_b: round(overview.cast.b),
    edge_contact: round(overview.edgeContact),
  };
}

function forEachBandPixel(
  width: number,
  height: number,
  band: number,
  visit: (index: number) => void,
) {
  const depth = Math.min(band, Math.ceil(height / 2), Math.ceil(width / 2));
  for (let y = 0; y < height; y += 1) {
    const inRows = y < depth || y >= height - depth;
    for (let x = 0; x < width; x += 1) {
      if (inRows || x < depth || x >= width - depth) visit(y * width + x);
    }
  }
}

function erode(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Uint8Array {
  // A pixel survives when every pixel in its (2r+1)² window is subject:
  // separable running counts of subject pixels along rows, then columns.
  const size = 2 * radius + 1;
  const rows = new Uint16Array(width * height);
  for (let y = 0; y < height; y += 1) {
    let run = 0;
    const base = y * width;
    for (let x = -radius; x < width; x += 1) {
      const add = x + radius;
      const drop = x - radius - 1;
      if (add < width) run += mask[base + add]!;
      if (drop >= 0) run -= mask[base + drop]!;
      if (x >= 0) rows[base + x] = run;
    }
  }
  const out = new Uint8Array(width * height);
  for (let x = 0; x < width; x += 1) {
    let run = 0;
    for (let y = -radius; y < height; y += 1) {
      const add = y + radius;
      const drop = y - radius - 1;
      if (add < height) run += rows[add * width + x]! === size ? 1 : 0;
      if (drop >= 0) run -= rows[drop * width + x]! === size ? 1 : 0;
      if (y >= 0) out[y * width + x] = run === size ? 1 : 0;
    }
  }
  return out;
}

function boxBlur(
  grey: Float32Array,
  width: number,
  height: number,
  radius: number,
  horizontal: boolean,
): Float32Array {
  const out = new Float32Array(grey.length);
  const size = 2 * radius + 1;
  const lines = horizontal ? height : width;
  const length = horizontal ? width : height;
  const stride = horizontal ? 1 : width;
  for (let line = 0; line < lines; line += 1) {
    const base = horizontal ? line * width : line;
    // Edge pixels repeat, so the filter keeps its full size at the borders.
    const at = (position: number) =>
      grey[base + Math.min(length - 1, Math.max(0, position)) * stride]!;
    let run = 0;
    for (let position = -radius; position <= radius; position += 1) {
      run += at(position);
    }
    for (let position = 0; position < length; position += 1) {
      out[base + position * stride] = run / size;
      run += at(position + radius + 1) - at(position - radius);
    }
  }
  return out;
}

function histogramMedian(histogram: Uint32Array, count: number): number {
  let seen = 0;
  for (let value = 0; value < histogram.length; value += 1) {
    seen += histogram[value]!;
    if (seen * 2 >= count) return value;
  }
  return 0;
}

/** The value that the top `share` of `count` histogram entries reach. */
function upperQuantile(
  histogram: Uint32Array,
  count: number,
  share: number,
): number {
  if (count === 0) return 0;
  let seen = 0;
  for (let value = histogram.length - 1; value >= 0; value -= 1) {
    seen += histogram[value]!;
    if (seen >= count * share) return value;
  }
  return 0;
}

/** sRGB 8-bit to linear light. */
const linear = Float64Array.from({ length: 256 }, (_, value) => {
  const channel = value / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
});

function labChroma(red: number, green: number, blue: number) {
  // Linear sRGB to XYZ (D65), then CIELAB relative to the D65 white point.
  const x = (0.4124564 * red + 0.3575761 * green + 0.1804375 * blue) / 0.95047;
  const y = 0.2126729 * red + 0.7151522 * green + 0.072175 * blue;
  const z = (0.0193339 * red + 0.119192 * green + 0.9503041 * blue) / 1.08883;
  const f = (value: number) =>
    value > 216 / 24389 ? Math.cbrt(value) : ((24389 / 27) * value + 16) / 116;
  return { a: 500 * (f(x) - f(y)), b: 200 * (f(y) - f(z)) };
}

function luma(red: number, green: number, blue: number) {
  return 0.299 * red + 0.587 * green + 0.114 * blue;
}
