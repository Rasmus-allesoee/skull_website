import type { measurementDefinitions } from "@/domain/content/types";

import type { MeasurementDiagram } from "./types";

/**
 * The `/methodology` definition number for each measurement that has a
 * reviewed mammal definition and diagram. Bird measurements have none yet
 * (submission plan section 18, content dependency).
 */
export const methodologyDefinitionNumbers: Partial<
  Record<keyof typeof measurementDefinitions, number>
> = {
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

export function methodologyHref(
  key: keyof typeof measurementDefinitions | null,
): string {
  const number = key ? methodologyDefinitionNumbers[key] : undefined;
  return number
    ? `/methodology#measurement-definition-${number}`
    : "/methodology#measurement-table-title";
}

/** Reviewed definition text by measurement, for the submission form's ⓘ. */
export type MethodologyDefinitions = Partial<
  Record<keyof typeof measurementDefinitions, string>
>;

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
