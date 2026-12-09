/**
 * Perceptual fingerprints for duplicate-photo checks (rules IMG-DUP-SELF and
 * IMG-DUP-PUBLISHED). Pure arithmetic on decoded pixels, so the browser
 * (canvas `ImageData`), the server and the content build (Sharp raw output)
 * compute identical results from identical pixels.
 *
 * The fingerprint is a difference hash: the subject's pixels inside its
 * bounding box are averaged into a grid of grey cells, and each bit says
 * whether a cell is darker than its right-hand neighbour. Cropping to the
 * subject makes the hash insensitive to padding, weighting by the subject
 * mask makes it insensitive to the background colour, and box averaging
 * makes it insensitive to resizing and re-encoding. A mirrored hash catches
 * flipped copies.
 *
 * Callers downscale photos so the longest edge is at most
 * {@link fingerprintSourceEdge} pixels before calling, which keeps the cost
 * small and the results comparable between Sharp and canvas resampling.
 */

export const fingerprintSourceEdge = 512;
/** Grid width in bits per row; the hash has `gridSize²` bits. */
export const fingerprintGridSize = 16;

export interface PixelImage {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  /** 3 (RGB) or 4 (RGBA), interleaved. */
  channels: 3 | 4;
}

export interface PixelRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PhotoFingerprint {
  hash: string;
  mirrored: string;
}

/**
 * Pixels at or below this alpha are background. It is high enough to ignore
 * faint shadows and halos that a cut-out tool can leave around a subject.
 */
const alphaThreshold = 64;
/** RGB distance from the border colour that marks a subject pixel. */
const borderColourTolerance = 48;

/**
 * Per-pixel subject weight: the alpha of a transparent cut-out, or 1 for a
 * pixel that differs clearly from a plain background's colour. Background
 * pixels weigh 0, so the background's colour never enters the fingerprint:
 * a cut-out, the same photo flattened onto white and a screenshot on the
 * site's dark page give similar grey levels.
 */
export function subjectWeights(image: PixelImage): (offset: number) => number {
  const { data, width, height, channels } = image;
  if (channels === 4 && hasTransparency(image)) {
    return (offset) => {
      const alpha = data[offset + 3] ?? 0;
      return alpha > alphaThreshold ? alpha / 255 : 0;
    };
  }
  const corners = [
    0,
    (width - 1) * channels,
    (height - 1) * width * channels,
    (height * width - 1) * channels,
  ];
  const border = [0, 1, 2].map((channel) =>
    median(corners.map((offset) => data[offset + channel] ?? 0)),
  ) as [number, number, number];
  const limit = borderColourTolerance * borderColourTolerance;
  return (offset) => {
    const dr = (data[offset] ?? 0) - border[0];
    const dg = (data[offset + 1] ?? 0) - border[1];
    const db = (data[offset + 2] ?? 0) - border[2];
    return dr * dr + dg * dg + db * db > limit ? 1 : 0;
  };
}

/** The bounding box of the subject's pixels; the whole frame when none are found. */
export function subjectRegion(
  image: PixelImage,
  weight: (offset: number) => number = subjectWeights(image),
): PixelRegion {
  const { width, height, channels } = image;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (weight((y * width + x) * channels) === 0) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return { x: 0, y: 0, width, height };
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export function photoFingerprint(
  image: PixelImage,
  gridSize = fingerprintGridSize,
): PhotoFingerprint {
  const weight = subjectWeights(image);
  const region = subjectRegion(image, weight);
  const columns = gridSize + 1;
  const rows = gridSize;
  const cells = columns * rows;
  const sums = new Float64Array(cells);
  const weights = new Float64Array(cells);
  const mirroredSums = new Float64Array(cells);
  const mirroredWeights = new Float64Array(cells);
  const { data, width, channels } = image;

  for (let y = 0; y < region.height; y += 1) {
    const row = Math.min(rows - 1, Math.floor((y * rows) / region.height));
    for (let x = 0; x < region.width; x += 1) {
      const offset = ((region.y + y) * width + region.x + x) * channels;
      const pixelWeight = weight(offset);
      if (pixelWeight === 0) continue;
      const grey =
        pixelWeight *
        luma(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0);
      const cell =
        row * columns +
        Math.min(columns - 1, Math.floor((x * columns) / region.width));
      const mirroredCell =
        row * columns +
        Math.min(
          columns - 1,
          Math.floor(((region.width - 1 - x) * columns) / region.width),
        );
      sums[cell]! += grey;
      weights[cell]! += pixelWeight;
      mirroredSums[mirroredCell]! += grey;
      mirroredWeights[mirroredCell]! += pixelWeight;
    }
  }

  return {
    hash: differenceBits(sums, weights, columns, rows),
    mirrored: differenceBits(mirroredSums, mirroredWeights, columns, rows),
  };
}

/** Number of differing bits between two equal-length hexadecimal hashes. */
export function hammingDistance(left: string, right: string): number {
  if (left.length !== right.length) {
    throw new Error("Fingerprints of different sizes cannot be compared");
  }
  let distance = 0;
  for (let index = 0; index < left.length; index += 1) {
    let bits =
      Number.parseInt(left[index]!, 16) ^ Number.parseInt(right[index]!, 16);
    while (bits > 0) {
      distance += bits & 1;
      bits >>= 1;
    }
  }
  return distance;
}

/**
 * The smaller distance between two photos, allowing either to be mirrored.
 * Comparing a hash with the other photo's mirrored hash covers both cases.
 */
export function fingerprintDistance(
  left: PhotoFingerprint,
  right: PhotoFingerprint,
): number {
  return Math.min(
    hammingDistance(left.hash, right.hash),
    hammingDistance(left.hash, right.mirrored),
  );
}

function differenceBits(
  sums: Float64Array,
  weights: Float64Array,
  columns: number,
  rows: number,
): string {
  // A cell without subject pixels counts as darker than any subject pixel.
  const mean = (index: number) => {
    const weight = weights[index] ?? 0;
    return weight === 0 ? -1 : (sums[index] ?? 0) / weight;
  };
  let hex = "";
  let nibble = 0;
  let bitsInNibble = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const index = row * columns + column;
      nibble = (nibble << 1) | (mean(index) < mean(index + 1) ? 1 : 0);
      bitsInNibble += 1;
      if (bitsInNibble === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitsInNibble = 0;
      }
    }
  }
  return hex;
}

function hasTransparency(image: PixelImage): boolean {
  for (let offset = 3; offset < image.data.length; offset += 4) {
    if ((image.data[offset] ?? 255) < 250) return true;
  }
  return false;
}

function luma(red: number, green: number, blue: number) {
  return 0.299 * red + 0.587 * green + 0.114 * blue;
}

function median(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}
