/**
 * The plain-language answers the submission form offers, each mapped to its
 * canonical value (submission plan sections 4.2 and 4.3). "Not recorded" is
 * never a choice: an untouched answer is omitted from the record.
 *
 * Labels are draft form copy that the owner reviews with the form (Gate 7).
 */

/** "How did you get it?" `unknown` is offered but compiles to an omission. */
export const acquisitionSourceChoices = [
  { value: "roadkill", label: "Roadkill" },
  { value: "beach_washup", label: "Washed up on a beach" },
  { value: "found_remains", label: "Found in nature" },
  { value: "hunting", label: "Hunting" },
  { value: "captive", label: "Captive animal (zoo, farm, pet)" },
  { value: "donation", label: "Gift or donation" },
  { value: "purchase", label: "Purchased" },
  { value: "other", label: "Other" },
  { value: "unknown", label: "Unknown" },
] as const;

export type AcquisitionSourceAnswer =
  (typeof acquisitionSourceChoices)[number]["value"];

/** Pathology and trauma: "Not assessed" compiles to an omission. */
export const observationChoices = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "not_assessed", label: "Not assessed" },
] as const;

export type ObservationAnswer = (typeof observationChoices)[number]["value"];

export const sexChoices = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "unknown", label: "Unknown" },
] as const;

export type SexAnswer = (typeof sexChoices)[number]["value"];

/** "Did you keep the rest of the skeleton?" */
export const skeletonChoices = [
  { value: "full", label: "Full skeleton" },
  { value: "partial", label: "Part of it" },
  { value: "none", label: "No" },
] as const;

export type SkeletonAnswer = (typeof skeletonChoices)[number]["value"];

/**
 * Map-point precision, the stops of the form's slider from smallest to
 * largest (owner feedback, 2026-12-16; it replaced six chips, whose values
 * all remain). Each maps to the canonical precision and an uncertainty
 * radius in metres; `exact` records no radius.
 */
export const pointPrecisionChoices = [
  { value: "exact", label: "Exact", precision: "exact", uncertaintyM: null },
  {
    value: "10m",
    label: "About 10 m",
    precision: "approximate",
    uncertaintyM: 10,
  },
  {
    value: "25m",
    label: "About 25 m",
    precision: "approximate",
    uncertaintyM: 25,
  },
  {
    value: "50m",
    label: "About 50 m",
    precision: "approximate",
    uncertaintyM: 50,
  },
  {
    value: "100m",
    label: "About 100 m",
    precision: "approximate",
    uncertaintyM: 100,
  },
  {
    value: "250m",
    label: "About 250 m",
    precision: "approximate",
    uncertaintyM: 250,
  },
  {
    value: "500m",
    label: "About 500 m",
    precision: "approximate",
    uncertaintyM: 500,
  },
  {
    value: "1km",
    label: "About 1 km",
    precision: "approximate",
    uncertaintyM: 1000,
  },
  {
    value: "2.5km",
    label: "About 2.5 km",
    precision: "approximate",
    uncertaintyM: 2500,
  },
  {
    value: "5km",
    label: "About 5 km",
    precision: "approximate",
    uncertaintyM: 5000,
  },
  {
    value: "10km",
    label: "About 10 km",
    precision: "approximate",
    uncertaintyM: 10000,
  },
  {
    value: "25km",
    label: "About 25 km",
    precision: "approximate",
    uncertaintyM: 25000,
  },
  {
    value: "50km",
    label: "About 50 km",
    precision: "approximate",
    uncertaintyM: 50000,
  },
  {
    value: "100km",
    label: "About 100 km",
    precision: "approximate",
    uncertaintyM: 100000,
  },
] as const;

export type PointPrecisionAnswer =
  (typeof pointPrecisionChoices)[number]["value"];

export const defleshingChoices = [
  { value: "maceration", label: "Maceration (soaking in water)" },
  { value: "dermestid_beetles", label: "Dermestid beetles" },
  { value: "burial", label: "Burial" },
  { value: "simmering", label: "Simmering" },
  { value: "manual", label: "Manual cleaning" },
  { value: "natural", label: "Natural decomposition" },
  { value: "other", label: "Other" },
] as const;

export const degreasingChoices = [
  { value: "dish_soap", label: "Dish soap" },
  { value: "ammonia", label: "Ammonia" },
  { value: "acetone", label: "Acetone" },
  { value: "other", label: "Other" },
  { value: "none", label: "Not degreased" },
] as const;

export const whiteningChoices = [
  { value: "hydrogen_peroxide", label: "Hydrogen peroxide" },
  { value: "other", label: "Other" },
  { value: "none", label: "Not whitened" },
] as const;
