/**
 * Reads a pasted coordinate pair, as copied from a map app or a GPS:
 * decimal degrees (`55.34, 8.45`, `55.34 8.45`, `55,34 ; 8,45`), signed or
 * with hemisphere letters, and degrees with minutes or seconds
 * (`55°20'24"N 8°27'E`, `55 20.4 N, 8 27 E`). Latitude comes first unless
 * hemisphere letters say otherwise.
 */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export function parseCoordinates(input: string): Coordinates | null {
  const text = input
    .trim()
    .replace(/[′’']/g, "'")
    .replace(/[″”"]|''/g, '"')
    .replace(/º/g, "°");
  if (text.length === 0 || text.length > 100) return null;
  return parseDecimalPair(text) ?? parseSexagesimalPair(text);
}

/** Decimal degrees, separated by a comma, semicolon or space. */
function parseDecimalPair(text: string): Coordinates | null {
  // Join hemisphere letters to their number: "55.3 N" → "55.3N", "N 55.3" → "N55.3".
  const compact = text
    .replace(/(\d)\s+([NSEW])\b/gi, "$1$2")
    .replace(/\b([NSEW])\s+(?=[+-]?\d)/gi, "$1");
  // A decimal comma is accepted only when another separator splits the pair.
  const parts = /[;\s]|,\s/.test(compact)
    ? compact
        .replace(/,\s+/g, ";")
        .split(/[;\s]+/)
        .filter(Boolean)
        .map((part) => part.replace(",", "."))
    : compact.split(",");
  if (parts.length !== 2) return null;
  const read = (part: string) => {
    const match = /^([NSEW])?([+-]?\d{1,3}(?:\.\d+)?)°?([NSEW])?$/i.exec(
      part.trim(),
    );
    if (!match || (match[1] && match[3])) return null;
    const hemisphere = (match[1] ?? match[3])?.toUpperCase() ?? null;
    if (hemisphere && match[2]!.startsWith("-")) return null;
    return { value: Number(match[2]), hemisphere };
  };
  const first = read(parts[0]!);
  const second = read(parts[1]!);
  if (!first || !second) return null;
  return orient(first, second);
}

function parseSexagesimalPair(text: string): Coordinates | null {
  const pattern =
    /(?<![\d.,])([+-]?\d{1,3})(?:°|\s)\s*(?:(\d{1,2}(?:[.,]\d+)?)(?:'|\s)\s*(?:(\d{1,2}(?:[.,]\d+)?)"?)?)?\s*([NSEWnsew])/g;
  const values: { value: number; hemisphere: string }[] = [];
  for (const match of text.matchAll(pattern)) {
    const degrees = Math.abs(Number(match[1]));
    const minutes = Number((match[2] ?? "0").replace(",", "."));
    const seconds = Number((match[3] ?? "0").replace(",", "."));
    if (minutes >= 60 || seconds >= 60) return null;
    const value = degrees + minutes / 60 + seconds / 3600;
    values.push({
      value: match[1]!.startsWith("-") ? -value : value,
      hemisphere: match[4]!.toUpperCase(),
    });
  }
  if (values.length !== 2) return null;
  return orient(values[0]!, values[1]!);
}

function orient(
  first: { value: number; hemisphere: string | null },
  second: { value: number; hemisphere: string | null },
): Coordinates | null {
  const isLongitude = (hemisphere: string | null) =>
    hemisphere === "E" || hemisphere === "W";
  const [latitudePart, longitudePart] =
    isLongitude(first.hemisphere) && !isLongitude(second.hemisphere)
      ? [second, first]
      : [first, second];
  if (isLongitude(latitudePart.hemisphere)) return null;
  if (
    longitudePart.hemisphere !== null &&
    !isLongitude(longitudePart.hemisphere)
  ) {
    return null;
  }
  const signed = (part: { value: number; hemisphere: string | null }) =>
    part.hemisphere === "S" || part.hemisphere === "W"
      ? -Math.abs(part.value)
      : part.value;
  const latitude = signed(latitudePart);
  const longitude = signed(longitudePart);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return {
    latitude: roundCoordinate(latitude),
    longitude: roundCoordinate(longitude),
  };
}

/** Seven decimals, about 1 cm: the precision ingest keeps. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}

/** Height of a generalization cell in degrees of latitude, about 11.1 km. */
const cellDegrees = 0.1;

/**
 * Generalizes a point for a threatened species (owner proposal P7): the
 * centre of a grid cell about 11 km on each side. Cells are 0.1° of
 * latitude high, and as wide in kilometres at their own latitude, so the
 * centre reveals no more than about 10 km in either direction and is never
 * more than about 7.9 km from the real point (half the cell's diagonal),
 * inside a 10 km uncertainty radius. The same point always gives the same
 * centre, so republishing never reveals more.
 */
export function generalizePoint({
  latitude,
  longitude,
}: Coordinates): Coordinates {
  const row = Math.min(
    Math.floor((latitude + 90) / cellDegrees),
    180 / cellDegrees - 1,
  );
  const centreLatitude = -90 + (row + 0.5) * cellDegrees;
  const width = Math.min(
    360,
    cellDegrees / Math.cos((centreLatitude * Math.PI) / 180),
  );
  const column = Math.floor((longitude + 180) / width);
  const start = -180 + column * width;
  // The last cell before the antimeridian may be narrower than the rest.
  const centreLongitude = (start + Math.min(start + width, 180)) / 2;
  return {
    latitude: Math.round(centreLatitude * 1e4) / 1e4,
    longitude: Math.round(centreLongitude * 1e4) / 1e4,
  };
}

/** A plain `55.3400000, 8.4500000`-style label without trailing zeros. */
export function formatCoordinates({ latitude, longitude }: Coordinates) {
  const format = (value: number) =>
    roundCoordinate(value)
      .toFixed(7)
      .replace(/\.?0+$/, "");
  return `${format(latitude)}, ${format(longitude)}`;
}
