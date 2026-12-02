/**
 * Reads what a photo file is from its first bytes, before anything decodes
 * it: the real format (never the file name or the browser's guess), the
 * pixel size, whether it can carry transparency, whether it is animated,
 * and, for JPEG, the EXIF orientation and capture date.
 *
 * The form uses this to refuse unsupported or oversized files without
 * decoding them (a decompression-bomb guard, rule IMG-SIZE), to decode at
 * the right size, and to offer the capture date as "date photographed".
 * It never reads GPS or any other EXIF field: location is never taken from
 * photo metadata (submission plan section 5.6).
 */

export type SniffedType =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "image/heic"
  | "image/heif"
  | "image/avif"
  | "image/tiff"
  | "image/bmp"
  | "unknown";

export interface ImageHeader {
  mediaType: SniffedType;
  /** Stored pixel size, before EXIF orientation; null when unreadable. */
  width: number | null;
  height: number | null;
  /** The format and its header allow transparency (it may still be fully opaque). */
  alphaCapable: boolean;
  /** Frames in an animated PNG or WebP; 1 for a still image. */
  frames: number;
  /** EXIF orientation 1–8 (JPEG only); 1 when absent. */
  orientation: number;
  /** EXIF DateTimeOriginal as `YYYY-MM-DD` (JPEG only), when valid. */
  capturedOn: string | null;
}

const unknownHeader: ImageHeader = {
  mediaType: "unknown",
  width: null,
  height: null,
  alphaCapable: false,
  frames: 1,
  orientation: 1,
  capturedOn: null,
};

/** Reads the header of a file's bytes. Never throws; unreadable parts are null. */
export function readImageHeader(bytes: Uint8Array): ImageHeader {
  try {
    if (startsWith(bytes, [0xff, 0xd8, 0xff])) return readJpeg(bytes);
    if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      return readPng(bytes);
    }
    if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
      return readWebp(bytes);
    }
    if (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a") {
      return { ...unknownHeader, mediaType: "image/gif" };
    }
    if (ascii(bytes, 4, 4) === "ftyp") return readIsoBrand(bytes);
    if (
      startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
      startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])
    ) {
      return { ...unknownHeader, mediaType: "image/tiff" };
    }
    if (ascii(bytes, 0, 2) === "BM") {
      return { ...unknownHeader, mediaType: "image/bmp" };
    }
  } catch {
    // A truncated or malformed header falls through to "unknown".
  }
  return unknownHeader;
}

/** Pixel size after EXIF orientation: orientations 5–8 swap the sides. */
export function orientedSize(header: ImageHeader) {
  if (header.width === null || header.height === null) return null;
  return header.orientation >= 5
    ? { width: header.height, height: header.width }
    : { width: header.width, height: header.height };
}

function readJpeg(bytes: Uint8Array): ImageHeader {
  let width: number | null = null;
  let height: number | null = null;
  let orientation = 1;
  let capturedOn: string | null = null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1]!;
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // Standalone markers carry no length.
    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      offset += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break;
    const length = uint16(bytes, offset + 2, false);
    if (length < 2) break;
    const start = offset + 4;
    if (marker === 0xe1 && ascii(bytes, start, 6) === "Exif\0\0") {
      const exif = readExif(bytes, start + 6, start + length - 2);
      orientation = exif.orientation;
      capturedOn = exif.capturedOn;
    }
    const isFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isFrame) {
      height = uint16(bytes, start + 1, false);
      width = uint16(bytes, start + 3, false);
      break;
    }
    offset += 2 + length;
  }
  return {
    mediaType: "image/jpeg",
    width,
    height,
    alphaCapable: false,
    frames: 1,
    orientation,
    capturedOn,
  };
}

/**
 * Reads only IFD0's Orientation and the Exif IFD's DateTimeOriginal. The GPS
 * IFD pointer is never followed.
 */
function readExif(
  bytes: Uint8Array,
  tiff: number,
  end: number,
): { orientation: number; capturedOn: string | null } {
  const order = ascii(bytes, tiff, 2);
  if (order !== "II" && order !== "MM")
    return { orientation: 1, capturedOn: null };
  const little = order === "II";
  const read16 = (at: number) => uint16(bytes, tiff + at, little);
  const read32 = (at: number) => uint32(bytes, tiff + at, little);
  const limit = end - tiff;
  const entries = (ifd: number) => {
    if (ifd <= 0 || ifd + 2 > limit) return [];
    const count = read16(ifd);
    const list: { tag: number; type: number; count: number; value: number }[] =
      [];
    for (let index = 0; index < count && index < 512; index += 1) {
      const entry = ifd + 2 + index * 12;
      if (entry + 12 > limit) break;
      list.push({
        tag: read16(entry),
        type: read16(entry + 2),
        count: read32(entry + 4),
        value: entry + 8,
      });
    }
    return list;
  };

  let orientation = 1;
  let capturedOn: string | null = null;
  const ifd0 = entries(read32(4));
  const orientationEntry = ifd0.find((entry) => entry.tag === 0x0112);
  if (orientationEntry && orientationEntry.type === 3) {
    const value = read16(orientationEntry.value);
    if (value >= 1 && value <= 8) orientation = value;
  }
  const exifPointer = ifd0.find((entry) => entry.tag === 0x8769);
  if (exifPointer) {
    const original = entries(read32(exifPointer.value)).find(
      (entry) => entry.tag === 0x9003,
    );
    if (original && original.type === 2 && original.count >= 19) {
      // Nineteen ASCII characters never fit inline, so the value is an offset.
      const at = read32(original.value);
      if (at + 19 <= limit) {
        capturedOn = exifDate(ascii(bytes, tiff + at, 19));
      }
    }
  }
  return { orientation, capturedOn };
}

/** `2025:01:18 17:35:00` → `2025-01-18`, or null for a blank or impossible date. */
export function exifDate(value: string): string | null {
  const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match as unknown as [
    string,
    string,
    string,
    string,
  ];
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    Number(year) < 1900 ||
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return `${year}-${month}-${day}`;
}

function readPng(bytes: Uint8Array): ImageHeader {
  const width = uint32(bytes, 16, false);
  const height = uint32(bytes, 20, false);
  const colourType = bytes[25] ?? 0;
  let alphaCapable = colourType === 4 || colourType === 6;
  let frames = 1;
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = uint32(bytes, offset, false);
    const type = ascii(bytes, offset + 4, 4);
    if (type === "tRNS") alphaCapable = true;
    if (type === "acTL") frames = Math.max(1, uint32(bytes, offset + 8, false));
    if (type === "IDAT" || type === "IEND") break;
    offset += 12 + length;
  }
  return {
    ...unknownHeader,
    mediaType: "image/png",
    width,
    height,
    alphaCapable,
    frames,
  };
}

function readWebp(bytes: Uint8Array): ImageHeader {
  const chunk = ascii(bytes, 12, 4);
  const data = 20;
  if (chunk === "VP8X") {
    const flags = bytes[data] ?? 0;
    const width = 1 + uint24(bytes, data + 4);
    const height = 1 + uint24(bytes, data + 7);
    const animated = (flags & 0x02) !== 0;
    return {
      ...unknownHeader,
      mediaType: "image/webp",
      width,
      height,
      alphaCapable: (flags & 0x10) !== 0,
      frames: animated ? countWebpFrames(bytes) : 1,
    };
  }
  if (chunk === "VP8L") {
    // Signature 0x2f, then 14-bit width-1, 14-bit height-1 and the alpha hint.
    const bits =
      (bytes[data + 1] ?? 0) |
      ((bytes[data + 2] ?? 0) << 8) |
      ((bytes[data + 3] ?? 0) << 16) |
      ((bytes[data + 4] ?? 0) << 24);
    return {
      ...unknownHeader,
      mediaType: "image/webp",
      width: (bits & 0x3fff) + 1,
      height: ((bits >>> 14) & 0x3fff) + 1,
      alphaCapable: ((bits >>> 28) & 1) === 1,
    };
  }
  if (chunk === "VP8 ") {
    // Key frame: 3-byte tag, start code 9d 01 2a, then 14-bit sizes.
    return {
      ...unknownHeader,
      mediaType: "image/webp",
      width: uint16(bytes, data + 6, true) & 0x3fff,
      height: uint16(bytes, data + 8, true) & 0x3fff,
    };
  }
  return { ...unknownHeader, mediaType: "image/webp" };
}

function countWebpFrames(bytes: Uint8Array): number {
  let frames = 0;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset, 4);
    const size = uint32(bytes, offset + 4, true);
    if (type === "ANMF") frames += 1;
    offset += 8 + size + (size % 2);
  }
  return Math.max(2, frames);
}

function readIsoBrand(bytes: Uint8Array): ImageHeader {
  const brands = [ascii(bytes, 8, 4)];
  const boxSize = uint32(bytes, 0, false);
  for (let offset = 16; offset + 4 <= Math.min(boxSize, 64); offset += 4) {
    brands.push(ascii(bytes, offset, 4));
  }
  const mediaType: SniffedType = brands.some((brand) =>
    ["avif", "avis"].includes(brand),
  )
    ? "image/avif"
    : brands.some((brand) => ["heic", "heix", "hevc", "hevx"].includes(brand))
      ? "image/heic"
      : brands.some((brand) => ["mif1", "msf1", "heif"].includes(brand))
        ? "image/heif"
        : "unknown";
  return { ...unknownHeader, mediaType };
}

function startsWith(bytes: Uint8Array, prefix: number[]) {
  return prefix.every((value, index) => bytes[index] === value);
}

function ascii(bytes: Uint8Array, offset: number, length: number) {
  let text = "";
  for (let index = offset; index < offset + length; index += 1) {
    text += String.fromCharCode(bytes[index] ?? 0);
  }
  return text;
}

function uint16(bytes: Uint8Array, offset: number, little: boolean) {
  const a = bytes[offset] ?? 0;
  const b = bytes[offset + 1] ?? 0;
  return little ? a | (b << 8) : (a << 8) | b;
}

function uint24(bytes: Uint8Array, offset: number) {
  return (
    (bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16)
  );
}

function uint32(bytes: Uint8Array, offset: number, little: boolean) {
  const a = bytes[offset] ?? 0;
  const b = bytes[offset + 1] ?? 0;
  const c = bytes[offset + 2] ?? 0;
  const d = bytes[offset + 3] ?? 0;
  return little
    ? (a | (b << 8) | (c << 16) | (d << 24)) >>> 0
    : ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
}
