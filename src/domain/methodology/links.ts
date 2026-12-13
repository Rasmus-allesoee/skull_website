import type {
  measurementDefinitions,
  MeasurementProfile,
} from "@/domain/content/types";

import type { MeasurementDiagram, MeasurementSegment } from "./types";

type DefinitionNumbers = Partial<
  Record<keyof typeof measurementDefinitions, number>
>;

export const methodologyDefinitionNumbers: DefinitionNumbers = {
  skullLength: 1,
  condylobasalLength: 2,
  maxillaryToothRowLength: 3,
  mandibularToothRowLength: 10,
  mandibleLength: 9,
  skullWidth: 12,
  craniumWidth: 13,
  postorbitalWidth: 14,
  interorbitalWidth: 15,
  rostrumWidth: 16,
  skullHeight: 17,
  mandibleRamusHeight: 18,
  mandibleBodyHeight: 19,
  maxillaryCanineLength: 20,
  mandibularCanineLength: 21,
};

export const birdDefinitionNumbers: DefinitionNumbers = {
  skullLength: 1,
  billLength: 2,
  billWidth: 3,
  interorbitalWidth: 4,
  orbitalWidth: 5,
  craniumWidth: 6,
  billHeight: 7,
  craniumHeight: 8,
  mandibleLength: 9,
};

export function methodologyHref(
  key: keyof typeof measurementDefinitions | null,
  profile: MeasurementProfile | null,
): string {
  const bird = profile === "bird";
  const path = bird ? "/methodology/birds" : "/methodology";
  const numbers = bird ? birdDefinitionNumbers : methodologyDefinitionNumbers;
  const number = key ? numbers[key] : undefined;
  return number
    ? `${path}#measurement-definition-${number}`
    : `${path}#measurement-table-title`;
}

/**
 * The diagram that shows a measurement best: skull length and condylobasal
 * length on the lateral skull, where their landmarks are clearest; any other
 * measurement on the first diagram that draws it.
 */
export function preferredDiagram<
  T extends Pick<MeasurementDiagram, "id" | "occurrences">,
>(diagrams: readonly T[], number: number): T | undefined {
  if (number === 1 || number === 2) {
    return diagrams.find(({ id }) => id === "lateral-skull");
  }
  return diagrams.find((diagram) =>
    diagram.occurrences.some((occurrence) => occurrence.number === number),
  );
}

type Point = readonly [x: number, y: number];

const samePoint = (first: Point, second: Point) =>
  first[0] === second[0] && first[1] === second[1];

/** Whether the point lies on the segment, within a coordinate unit. */
function onSegment(point: Point, segment: MeasurementSegment): boolean {
  const [x1, y1, x2, y2] = segment;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) return samePoint(point, [x1, y1]);
  const cross = (point[0] - x1) * dy - (point[1] - y1) * dx;
  const along = ((point[0] - x1) * dx + (point[1] - y1) * dy) / length;
  return Math.abs(cross) / length <= 1 && along >= -1 && along <= length + 1;
}

/**
 * The dashed landmark lines to draw when one measurement is shown alone,
 * as in the submission form. On the Measurements page, measurements that
 * share a landmark share one dashed line, drawn with the first of them (the
 * owner's review of 2026-08-31): condylobasal length (2) ends on skull
 * length's (1) anterior line, and the lower cheek tooth row (11) on the
 * lower tooth row's (10) posterior line. Shown alone, such an end borrows
 * that line from its own end to the landmark, the line's end that does not
 * touch its own measurement.
 */
export function standaloneExtensions(
  diagram: Pick<MeasurementDiagram, "occurrences">,
  number: number,
): MeasurementSegment[] {
  const occurrence = diagram.occurrences.find(
    (entry) => entry.number === number,
  );
  if (!occurrence) return [];
  const [x1, y1, x2, y2] = occurrence.line;
  const borrowed: MeasurementSegment[] = [];
  for (const end of [
    [x1, y1],
    [x2, y2],
  ] as const) {
    if (occurrence.extensions.some((extension) => onSegment(end, extension))) {
      continue;
    }
    for (const other of diagram.occurrences) {
      if (other === occurrence) continue;
      const extension = other.extensions.find((entry) => onSegment(end, entry));
      if (!extension) continue;
      const touchesLine = (point: Point) =>
        samePoint(point, [other.line[0], other.line[1]]) ||
        samePoint(point, [other.line[2], other.line[3]]);
      const start: Point = [extension[0], extension[1]];
      const finish: Point = [extension[2], extension[3]];
      if (touchesLine(start) === touchesLine(finish)) continue;
      const landmark = touchesLine(start) ? finish : start;
      if (samePoint(end, landmark)) continue;
      borrowed.push([end[0], end[1], landmark[0], landmark[1]]);
      break;
    }
  }
  return [...occurrence.extensions, ...borrowed];
}
