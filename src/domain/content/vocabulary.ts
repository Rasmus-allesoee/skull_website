/** Controlled values shared by canonical sources, the flat field map and compiled records. */

export const recordSources = ["collection", "community"] as const;
export type RecordSource = (typeof recordSources)[number];

export const identificationConfidences = [
  "high",
  "medium",
  "low",
  "unassessed",
] as const;
export type IdentificationConfidence =
  (typeof identificationConfidences)[number];

export const identifiers = ["curator", "contributor"] as const;
export type Identifier = (typeof identifiers)[number];

export const acquisitionSources = [
  "roadkill",
  "beach_washup",
  "hunting",
  "found_remains",
  "captive",
  "donation",
  "purchase",
  "other",
  "unknown",
] as const;
export type AcquisitionSource = (typeof acquisitionSources)[number];

/**
 * Rights states. Collection records keep all rights reserved; community records
 * use the contributor licence (copyright stays with the contributor, who grants
 * a non-exclusive display licence; plan section 7.4).
 */
export const rightsStates = [
  "all_rights_reserved",
  "contributor_licence_v1",
] as const;
export type RightsState = (typeof rightsStates)[number];

export const mediaQualities = ["standard", "non_standard"] as const;
export type MediaQuality = (typeof mediaQualities)[number];

export const cutoutSources = ["curator", "contributor", "automatic"] as const;
export type CutoutSource = (typeof cutoutSources)[number];

/** `SUB-` followed by ten Crockford base-32 characters. */
export const submissionIdPattern = /^SUB-[0-9A-HJKMNP-TV-Z]{10}$/;
