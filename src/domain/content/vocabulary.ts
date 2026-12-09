/** Controlled values shared by canonical sources, the flat field map and compiled records. */

/**
 * Publishable exhibit ranks. A `family` taxon is an identification to family
 * only (qualifier `indet`); it has no genus and attaches under its family node.
 */
export const taxonRanks = ["subspecies", "species", "genus", "family"] as const;
export type TaxonRank = (typeof taxonRanks)[number];

/** `sp` marks a genus-level taxon and `indet` a family-level one. */
export const identificationQualifiers = [
  "confirmed",
  "probable",
  "uncertain",
  "sp",
  "indet",
] as const;
export type IdentificationQualifier = (typeof identificationQualifiers)[number];

export const recordSources = ["collection", "community"] as const;
export type RecordSource = (typeof recordSources)[number];

/**
 * Why a published point is coarser than the one recorded: a community
 * specimen of a threatened species is published at about 10 km (owner
 * proposal P7). The reason is shown wherever the location is.
 */
export const coordinateGeneralizations = ["threatened_species"] as const;
export type CoordinateGeneralization =
  (typeof coordinateGeneralizations)[number];
/** The smallest uncertainty radius of a generalized point, in metres. */
export const generalizedUncertaintyM = 10_000;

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
