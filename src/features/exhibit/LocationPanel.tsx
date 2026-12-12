import borders from "../../../content/submissions/country-borders.json";
import {
  coordinateGeneralizationLabel,
  formatCoordinate,
} from "@/domain/content/display";
import type { SpecimenRecord } from "@/domain/content/types";
import { ExhibitIcon } from "./ExhibitIcon";

type Point = [number, number];

// Clip before emitting SVG. Even a small section of coastline can belong to
// a very large polygon, and the full border dataset stays on the server.
function clip(points: Point[], axis: 0 | 1, edge: number) {
  const result: Point[] = [];
  let previous = points.at(-1);
  if (!previous) return result;
  const inside = (p: Point) => (edge < 0 ? p[axis] >= edge : p[axis] <= edge);
  for (const point of points) {
    if (inside(previous) !== inside(point)) {
      const fraction = (edge - previous[axis]) / (point[axis] - previous[axis]);
      result.push([
        previous[0] + fraction * (point[0] - previous[0]),
        previous[1] + fraction * (point[1] - previous[1]),
      ]);
    }
    if (inside(point)) result.push(point);
    previous = point;
  }
  return result;
}

// North-up regional locator with the published point at the origin.
// Local equirectangular projection in kilometres, wrapped at the date line.
function coastline(latitude: number, longitude: number) {
  const kmPerDegree = 111.2;
  const east =
    kmPerDegree * Math.max(0.05, Math.cos((latitude * Math.PI) / 180));
  const paths: string[] = [];
  for (const { rings } of Object.values(borders.countries)) {
    for (const ring of rings) {
      const points: Point[] = [];
      for (let i = 0; i < ring.length; i += 2) {
        const x = ring[i]! - longitude;
        points.push([x * east, (latitude - ring[i + 1]!) * kmPerDegree]);
      }
      for (const shift of [0, -360 * east, 360 * east]) {
        if (
          !points.some(([x]) => x + shift >= -500) ||
          !points.some(([x]) => x + shift <= 500)
        )
          continue;
        const local: Point[] = shift
          ? points.map(([x, y]) => [x + shift, y])
          : points;
        const clipped = clip(
          clip(clip(clip(local, 0, -500), 0, 500), 1, -300),
          1,
          300,
        );
        if (clipped.length > 2)
          paths.push(
            "M" +
              clipped
                .map(([x, y]) => Math.round(x) + "," + Math.round(y))
                .join(" ") +
              "Z",
          );
      }
    }
  }
  return paths.join("");
}

export function LocationPanel({ specimen }: { specimen: SpecimenRecord }) {
  const {
    latitude,
    longitude,
    label,
    precision,
    uncertaintyM,
    generalization,
  } = specimen.location;
  const mappable =
    latitude !== null && longitude !== null && precision !== "unknown";
  const href = `/map?specimen=${specimen.specimenId}`;
  return (
    <section
      className="spec-panel location-panel"
      id="location"
      aria-labelledby="location-title"
    >
      <h2 id="location-title">
        <ExhibitIcon name="pin" />
        Collection location
      </h2>
      <div className="location-body">
        {mappable && (
          <div className="locator">
            <svg aria-hidden="true" viewBox="-450 -275 900 550">
              <path
                d={coastline(latitude, longitude)}
                fill="#36524a"
                stroke="#71958a"
                strokeWidth="2"
                fillRule="evenodd"
              />
              <path
                d="M-300-275v550M0-275v550M300-275v550M-450-150h900M-450 0h900M-450 150h900"
                stroke="#c1dfcf"
                strokeOpacity=".2"
                strokeWidth="2"
                strokeDasharray="9 9"
              />
              <circle
                r="40"
                fill="#efc177"
                fillOpacity=".22"
                stroke="#ffda91"
                strokeWidth="3"
              />
              <circle r="16" fill="#ffda91" stroke="#0b0d0c" strokeWidth="6" />
              <path
                d="M-405 203v14h100v-14"
                stroke="#eee5d3"
                strokeWidth="4"
                fill="none"
              />
              <text x="-405" y="188" fill="#eee5d3" fontSize="36">
                100 km
              </text>
            </svg>
            <a href={href}>
              View on map <span aria-hidden="true">↗</span>
            </a>
          </div>
        )}
        <dl>
          <div>
            <dt>Locality</dt>
            <dd>{label ?? "Not recorded"}</dd>
          </div>
          <div>
            <dt>
              <ExhibitIcon name="coordinates" />
              Coordinates
            </dt>
            <dd>
              {mappable ? (
                <>
                  {formatCoordinate(latitude, "latitude")},{" "}
                  {formatCoordinate(longitude, "longitude")}
                  <small>
                    {precision === "exact"
                      ? "Exact location"
                      : "Approximate location"}
                    {generalization
                      ? ` · ${coordinateGeneralizationLabel(generalization).toLowerCase()}`
                      : ""}
                    {precision === "approximate" && uncertaintyM
                      ? ` · uncertainty radius ${uncertaintyM.toLocaleString("en")} m`
                      : ""}
                  </small>
                </>
              ) : (
                "Not recorded"
              )}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
