import type { measurementDefinitions } from "@/domain/content/types";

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
