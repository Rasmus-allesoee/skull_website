import { z } from "zod";

/**
 * Country borders for the point-outside-country warning (LOC-OUTSIDE,
 * submission plan section 5.6): simplified Natural Earth admin-0 polygons,
 * which are public domain. `pnpm submissions:borders` builds the reviewed
 * file `content/submissions/country-borders.json` from the downloaded
 * shapefile; the content build splits it into one public file per country
 * for the form, which loads only the country a person chose.
 *
 * Distances use a local equirectangular projection around the point, which
 * is accurate to well under a kilometre at the distances the rule decides
 * on (tens of kilometres) and away from the poles.
 */

/** Rings as flat `[longitude, latitude, longitude, latitude, …]` arrays. */
export interface CountryBorder {
  /** `[west, south, east, north]` in degrees. */
  bbox: [number, number, number, number];
  rings: number[][];
}

export type CountryBorders = Readonly<Record<string, CountryBorder>>;

const degrees = z.number().min(-180).max(180);

export const countryBorderSchema = z.strictObject({
  bbox: z.tuple([degrees, degrees, degrees, degrees]),
  rings: z
    .array(
      z
        .array(degrees)
        .min(2)
        .refine((ring) => ring.length % 2 === 0, "Rings hold coordinate pairs"),
    )
    .min(1),
});

export const countryBordersFileSchema = z.strictObject({
  schema_version: z.literal(1),
  source: z.strictObject({
    name: z.string().min(1),
    version: z.string().min(1),
    url: z.url(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    licence: z.string().min(1),
  }),
  /** Douglas–Peucker tolerance, in kilometres. */
  simplification_km: z.number().positive(),
  /** Decimal places kept in each coordinate. */
  coordinate_decimals: z.number().int().min(1).max(7),
  countries: z.record(z.string().regex(/^[A-Z]{2}$/), countryBorderSchema),
  /**
   * Territories that Natural Earth draws inside another country's shape,
   * such as French Guiana inside France: their code uses that shape.
   */
  aliases: z.record(
    z.string().regex(/^[A-Z]{2}$/),
    z.string().regex(/^[A-Z]{2}$/),
  ),
});

export type CountryBordersFile = z.infer<typeof countryBordersFileSchema>;

/** Every country code's border, territories resolved to their shape. */
export function bordersByCode(file: CountryBordersFile): CountryBorders {
  const borders: Record<string, CountryBorder> = { ...file.countries };
  for (const [code, shape] of Object.entries(file.aliases)) {
    const border = file.countries[shape];
    if (border) borders[code] = border;
  }
  return borders;
}

const kmPerDegreeLatitude = 110.574;
const kmPerDegreeLongitude = 111.32;

export interface Point {
  latitude: number;
  longitude: number;
}

/** Longitude difference folded into −180…180, so the antimeridian is near. */
function longitudeDelta(from: number, to: number): number {
  let delta = to - from;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

/** Even–odd point-in-polygon over every ring, so holes and enclaves count. */
function contains(border: CountryBorder, point: Point): boolean {
  let inside = false;
  for (const ring of border.rings) {
    const count = ring.length / 2;
    if (count < 3) continue;
    for (let index = 0, previous = count - 1; index < count;) {
      const x1 = ring[index * 2]!;
      const y1 = ring[index * 2 + 1]!;
      const x2 = ring[previous * 2]!;
      const y2 = ring[previous * 2 + 1]!;
      if (
        y1 > point.latitude !== y2 > point.latitude &&
        point.longitude < ((x2 - x1) * (point.latitude - y1)) / (y2 - y1) + x1
      ) {
        inside = !inside;
      }
      previous = index;
      index += 1;
    }
  }
  return inside;
}

/**
 * Kilometres from the point to the nearest part of the country: 0 inside
 * it, otherwise the distance to its nearest border or coast.
 */
export function distanceToCountryKm(
  border: CountryBorder,
  point: Point,
): number {
  if (contains(border, point)) return 0;
  const xScale =
    kmPerDegreeLongitude *
    Math.max(0.01, Math.cos((point.latitude * Math.PI) / 180));
  const project = (longitude: number, latitude: number) =>
    [
      longitudeDelta(point.longitude, longitude) * xScale,
      (latitude - point.latitude) * kmPerDegreeLatitude,
    ] as const;
  let best = Infinity;
  for (const ring of border.rings) {
    const count = ring.length / 2;
    let [ax, ay] = project(ring[0]!, ring[1]!);
    if (count === 1) best = Math.min(best, Math.hypot(ax, ay));
    for (let index = 1; index <= count; index += 1) {
      // Close the ring by returning to its first point.
      const at = (index % count) * 2;
      const [bx, by] = project(ring[at]!, ring[at + 1]!);
      const dx = bx - ax;
      const dy = by - ay;
      // An edge on the far side of the globe straddles the frame's fold and
      // would project as a line through the point; it is thousands of
      // kilometres away, so it can never be the nearest edge.
      if (Math.abs(dx) <= 180 * xScale) {
        const length = dx * dx + dy * dy;
        const t =
          length === 0
            ? 0
            : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length));
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
      }
      ax = bx;
      ay = by;
    }
  }
  return best;
}

/**
 * Whether the point lies in the country or within `km` of it. A cheap
 * bounding-box test settles most points far away before any ring is read.
 */
export function isNearCountry(
  border: CountryBorder,
  point: Point,
  km: number,
): boolean {
  const [west, south, east, north] = border.bbox;
  const latitudeMargin = km / kmPerDegreeLatitude;
  const longitudeMargin =
    km /
    (kmPerDegreeLongitude *
      Math.max(0.01, Math.cos((point.latitude * Math.PI) / 180)));
  // A country wider than half the world (the United States, Russia, Fiji,
  // split at the antimeridian) skips the longitude test.
  const spansWorld = east - west > 180;
  if (
    point.latitude < south - latitudeMargin ||
    point.latitude > north + latitudeMargin ||
    (!spansWorld &&
      (longitudeDelta(west, point.longitude) < -longitudeMargin ||
        longitudeDelta(east, point.longitude) > longitudeMargin))
  ) {
    return false;
  }
  return distanceToCountryKm(border, point) <= km;
}

/** A reading of the same numbers that a common slip would produce. */
export interface PointCorrection {
  point: Point;
  /** What changed, in words: "Swap latitude and longitude". */
  label: string;
}

/**
 * Corrections to try when a point falls outside its country: latitude and
 * longitude swapped, and a hemisphere sign lost (a missing minus for west
 * or south). The first that lands in the country is offered.
 */
export function suggestedCorrections(point: Point): PointCorrection[] {
  const { latitude, longitude } = point;
  const candidates: PointCorrection[] = [
    {
      point: { latitude: longitude, longitude: latitude },
      label: "Swap latitude and longitude",
    },
    {
      point: { latitude, longitude: -longitude },
      label:
        longitude > 0
          ? "Make the longitude west (negative)"
          : "Make the longitude east (positive)",
    },
    {
      point: { latitude: -latitude, longitude },
      label:
        latitude > 0
          ? "Make the latitude south (negative)"
          : "Make the latitude north (positive)",
    },
    {
      point: { latitude: -latitude, longitude: -longitude },
      label: "Change both hemispheres",
    },
  ];
  return candidates.filter(
    ({ point: candidate }) =>
      Math.abs(candidate.latitude) <= 90 &&
      Math.abs(candidate.longitude) <= 180 &&
      (candidate.latitude !== latitude || candidate.longitude !== longitude),
  );
}
