import type { CanonicalView } from "@/domain/content/types";

import { rulesetIdentifier } from "@/domain/submissions/rules/registry";
import type {
  PhotoAnswer,
  Proposal,
  ProposalReview,
  SubmissionAnswers,
  SubmissionPayload,
  TaxonChoice,
} from "@/domain/submissions/schema";
import { rulesConfig } from "./repository";

/**
 * Submission fixtures. The GBIF matches are trimmed v2 responses recorded on
 * 2026-12-01 from https://api.gbif.org/v2/species/match with rank, kingdom
 * and class hints, mapped by the GBIF adapter.
 */

export const today = "2026-12-01";
export const submissionId = "SUB-7K3Q9XM2A4";
export const termsVersion = "contributor-terms-v1";

const animalia = { kingdom: "Animalia", phylum: "Chordata" };

export const lynxMatch: Extract<TaxonChoice, { kind: "gbif" }> = {
  kind: "gbif",
  queried_on: today,
  query: {
    scientific_name: "Lynx lynx",
    taxon_rank: "SPECIES",
    kingdom: "Animalia",
    class: "Mammalia",
  },
  match: {
    usage_key: 2435240,
    scientific_name: "Lynx lynx (Linnaeus, 1758)",
    canonical_name: "Lynx lynx",
    rank: "SPECIES",
    status: "ACCEPTED",
    confidence: 100,
    match_type: "EXACT",
    ...animalia,
    class: "Mammalia",
    order: "Carnivora",
    family: "Felidae",
    genus: "Lynx",
    species: "Lynx lynx",
    accepted_usage_key: null,
    accepted_canonical_name: null,
    iucn_category: "LC",
  },
  entered_name: "Felis lynx",
  english_name: "Eurasian lynx",
  danish_name: "Los",
};

export const corvusMatch: Extract<TaxonChoice, { kind: "gbif" }> = {
  kind: "gbif",
  queried_on: today,
  query: {
    scientific_name: "Corvus",
    taxon_rank: "GENUS",
    kingdom: "Animalia",
    class: "Aves",
  },
  match: {
    usage_key: 2482468,
    scientific_name: "Corvus Linnaeus, 1758",
    canonical_name: "Corvus",
    rank: "GENUS",
    status: "ACCEPTED",
    confidence: 100,
    match_type: "EXACT",
    ...animalia,
    class: "Aves",
    order: "Passeriformes",
    family: "Corvidae",
    genus: "Corvus",
    species: "",
    accepted_usage_key: null,
    accepted_canonical_name: null,
    iucn_category: "NE",
  },
  english_name: "Crow",
  danish_name: "Krage",
};

export const laridaeMatch: Extract<TaxonChoice, { kind: "gbif" }> = {
  kind: "gbif",
  queried_on: today,
  query: {
    scientific_name: "Laridae",
    taxon_rank: "FAMILY",
    kingdom: "Animalia",
    class: "Aves",
  },
  match: {
    usage_key: 9316,
    scientific_name: "Laridae",
    canonical_name: "Laridae",
    rank: "FAMILY",
    status: "ACCEPTED",
    confidence: 100,
    match_type: "EXACT",
    ...animalia,
    class: "Aves",
    order: "Charadriiformes",
    family: "Laridae",
    genus: "",
    species: "",
    accepted_usage_key: null,
    accepted_canonical_name: null,
    iucn_category: "NE",
  },
};

/** A transparent cut-out description; each view gets distinct bytes. */
export function photo(
  view: CanonicalView,
  overrides: Partial<PhotoAnswer> & { orientation?: "left" | "right" } = {},
): PhotoAnswer & { orientation?: "left" | "right" } {
  const index = [
    "lateral",
    "oblique",
    "frontal",
    "dorsal",
    "ventral",
    "mandible-dorsal",
  ].indexOf(view);
  return {
    file: `photos/${view}.png`,
    media_type: "image/png",
    bytes: 2_000_000 + index,
    width: 3000,
    height: 2000,
    sha256: String(index + 1).repeat(64),
    has_alpha: true,
    ...overrides,
  };
}

const allConsents = {
  photos: true,
  licence: true,
  possession: true,
  not_human: true,
  privacy: true,
};

/** The owner's red fox, linked to TAX-0015, with every optional answer used. */
export function collectionFoxAnswers(): SubmissionAnswers {
  return {
    identification: {
      taxon: { kind: "collection", taxon_id: "TAX-0015" },
      confidence: "high",
    },
    photos: {
      lateral: photo("lateral", { orientation: "left" }),
      frontal: photo("frontal"),
      dorsal: photo("dorsal"),
      "mandible-dorsal": photo("mandible-dorsal"),
    },
    measurements: {
      values: {
        skull_length_mm: { value: 150, method: "calipers" },
        skull_width_mm: { value: 85.5, method: "calipers" },
        cranium_width_mm: { value: 50, method: "calipers" },
        mandible_length_mm: { value: 112, method: "calipers" },
        skull_mass_g: { value: 98, method: "calipers" },
        body_mass_g: { value: 6200, method: "approximate" },
      },
    },
    biology: {
      condition: "good",
      condition_description: "  Small chip on the left zygomatic arch.  ",
      age_class: "adult",
      age_detail: "Moderate wear on the carnassials.",
      sex: "male",
      pathology: { status: "no" },
      trauma: {
        status: "yes",
        description: "Healed fracture of the right nasal bone.",
      },
      missing_teeth_count: 2,
      skeleton: "partial",
    },
    location: {
      country: "DK",
      place_name: "Near Ribe",
      point: {
        latitude: 55.3312345678,
        longitude: 8.7654321,
        precision: "1km",
      },
      date_found: "2025-10",
      acquisition_source: "roadkill",
      found_by: "A. Friend",
      story: "Found on a field road after a storm.\r\nCollected the next day.",
    },
    preparation: {
      defleshing: ["maceration"],
      defleshing_duration: { value: 30, unit: "days", approximate: true },
      degreasing: ["dish_soap"],
      degreasing_duration: { value: 2, unit: "weeks" },
      whitening: ["hydrogen_peroxide"],
      hydrogen_peroxide_percent: { value: 3 },
      whitening_duration: { value: 1, unit: "days" },
      notes: "Rinsed between baths.",
    },
    credit: {
      name: "Rasmus",
      own_label: "Fox 7",
      photographed_on: "2025-11-20",
    },
    consents: allConsents,
  };
}

/** A contributor's lynx, new to the collection, entered under a synonym. */
export function communityLynxAnswers(): SubmissionAnswers {
  return {
    identification: { taxon: lynxMatch, confidence: "medium" },
    photos: {
      lateral: photo("lateral", { orientation: "right" }),
      oblique: photo("oblique"),
      frontal: photo("frontal"),
      ventral: photo("ventral"),
    },
    measurements: {
      values: {
        skull_length_mm: { value: 140, method: "approximate" },
        skull_mass_g: { value: 160, method: "calipers" },
      },
    },
    biology: {
      condition: "excellent",
      age_class: "young_adult",
      sex: "female",
    },
    location: {
      country: "SE",
      place_name: "Jämtland",
      point: { latitude: 63.2, longitude: 14.6, precision: "10km" },
      acquisition_source: "purchase",
    },
    preparation: { already_cleaned: true },
    credit: {
      name: "Jane D.",
      photographer: { name: "J. Doe", agreed: true },
    },
    consents: allConsents,
  };
}

/** A contributor's crow, identified to genus only; the minimum answers. */
export function communityCrowAnswers(): SubmissionAnswers {
  return {
    identification: { taxon: corvusMatch, confidence: "medium" },
    photos: { lateral: photo("lateral", { orientation: "right" }) },
    measurements: {
      values: {
        skull_length_mm: { value: 95, method: "calipers" },
        bill_length_mm: { value: 50, method: "calipers" },
      },
    },
    biology: { condition: "fair" },
    location: { country: "unknown" },
    credit: { name: "Corvid Fan" },
    consents: allConsents,
  };
}

/** A contributor's gull or tern, identified to family only. */
export function communityGullAnswers(): SubmissionAnswers {
  return {
    identification: { taxon: laridaeMatch, confidence: "low" },
    photos: {
      lateral: photo("lateral", { orientation: "right" }),
      dorsal: photo("dorsal"),
    },
    measurements: {
      values: {
        skull_length_mm: { value: 100, method: "calipers" },
        bill_length_mm: { value: 55, method: "approximate" },
        cranium_width_mm: { value: 30, method: "calipers" },
      },
    },
    biology: {
      condition: "good",
      pathology: { status: "not_assessed" },
    },
    location: {
      country: "DK",
      point: { latitude: 55.1234567, longitude: 8.4567891, precision: "exact" },
      date_found: "2024-06-14",
      acquisition_source: "beach_washup",
    },
    credit: { name: "Beachcomber" },
    consents: allConsents,
  };
}

export function payload(
  answers: SubmissionAnswers,
  overrides: Partial<SubmissionPayload> = {},
): SubmissionPayload {
  return {
    schema_version: 1,
    submission_id: submissionId,
    revision: 1,
    mode: "package",
    submitted_on: today,
    ruleset: rulesetIdentifier(rulesConfig),
    terms_version: termsVersion,
    answers,
    acknowledgements: [],
    ...overrides,
  };
}

export function proposal(
  answers: SubmissionAnswers,
  review: Partial<ProposalReview> = {},
): Proposal {
  return {
    proposal_version: 1,
    submission_id: submissionId,
    revision: 1,
    submitted_on: today,
    ruleset: rulesetIdentifier(rulesConfig),
    terms_version: termsVersion,
    answers,
    acknowledgements: [],
    // Processing has checked the Red List category with GBIF: none listed.
    review: { record_source: "community", iucn_category: null, ...review },
  };
}
