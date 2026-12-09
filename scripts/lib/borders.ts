import type { CountryBorder } from "../../src/domain/submissions/borders";
import type { Ring } from "./shapefile";

const kmPerDegreeLatitude = 110.574;
const kmPerDegreeLongitude = 111.32;

/** Kilometres from `p` to the segment `a`–`b`, in a frame local to `p`. */
function segmentDistanceKm(
  p: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const xScale =
    kmPerDegreeLongitude * Math.max(0.01, Math.cos((p[1] * Math.PI) / 180));
  const ax = (a[0] - p[0]) * xScale;
  const ay = (a[1] - p[1]) * kmPerDegreeLatitude;
  const dx = (b[0] - a[0]) * xScale;
  const dy = (b[1] - a[1]) * kmPerDegreeLatitude;
  const length = dx * dx + dy * dy;
  const t =
    length === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** Douglas–Peucker on an open polyline, with the tolerance in kilometres. */
function simplifyLine(points: Ring, toleranceKm: number): Ring {
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let farthest = -1;
    let farthestDistance = toleranceKm;
    for (let index = first + 1; index < last; index += 1) {
      const distance = segmentDistanceKm(
        points[index]!,
        points[first]!,
        points[last]!,
      );
      if (distance > farthestDistance) {
        farthest = index;
        farthestDistance = distance;
      }
    }
    if (farthest >= 0) {
      keep[farthest] = 1;
      stack.push([first, farthest], [farthest, last]);
    }
  }
  return points.filter((_, index) => keep[index] === 1);
}

/**
 * Simplifies a closed ring. It is split at the point farthest from its
 * start, so the two halves keep the ring's extent; a ring smaller than the
 * tolerance collapses to a short segment, which still counts for distance.
 */
export function simplifyRing(ring: Ring, toleranceKm: number): Ring {
  const open =
    ring.length > 1 &&
    ring[0]![0] === ring.at(-1)![0] &&
    ring[0]![1] === ring.at(-1)![1]
      ? ring.slice(0, -1)
      : ring;
  if (open.length <= 3) return open;
  let split = 1;
  let splitDistance = -1;
  for (let index = 1; index < open.length; index += 1) {
    const distance = segmentDistanceKm(open[index]!, open[0]!, open[0]!);
    if (distance > splitDistance) {
      split = index;
      splitDistance = distance;
    }
  }
  const head = simplifyLine(open.slice(0, split + 1), toleranceKm);
  const tail = simplifyLine([...open.slice(split), open[0]!], toleranceKm);
  return [...head, ...tail.slice(1, -1)];
}

/** One country's rings, simplified, rounded and with their bounding box. */
export function buildCountryBorder(
  rings: Ring[],
  toleranceKm: number,
  decimals: number,
): CountryBorder {
  const factor = 10 ** decimals;
  const round = (value: number) => Math.round(value * factor) / factor;
  const simplified = rings.map((ring) => {
    const flat: number[] = [];
    for (const [longitude, latitude] of simplifyRing(ring, toleranceKm)) {
      const x = round(longitude);
      const y = round(latitude);
      // Rounding can make neighbours equal; keep each vertex once.
      if (flat.at(-2) === x && flat.at(-1) === y) continue;
      flat.push(x, y);
    }
    return flat;
  });
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const ring of simplified) {
    for (let index = 0; index < ring.length; index += 2) {
      west = Math.min(west, ring[index]!);
      east = Math.max(east, ring[index]!);
      south = Math.min(south, ring[index + 1]!);
      north = Math.max(north, ring[index + 1]!);
    }
  }
  return { bbox: [west, south, east, north], rings: simplified };
}
