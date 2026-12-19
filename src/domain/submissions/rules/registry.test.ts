import { beforeAll, describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";

import {
  communityCrowAnswers,
  communityGullAnswers,
  communityLynxAnswers,
  laridaeMatch,
  lynxMatch,
  photo,
  termsVersion,
  today,
} from "../../../../tests/fixtures/submissions/answers";
import {
  loadCountryBorders,
  loadSpecimenSources,
  loadTaxonSources,
  rulesConfig,
} from "../../../../tests/fixtures/submissions/repository";
import { collectionTaxaFromSources } from "../identification";
import { fingerprintGridSize } from "../photo-fingerprint";
import { buildReferenceRanges } from "../plausibility";
import { photoQualityVersion } from "../photo-metrics";
import type { PhotoAnswer, SubmissionAnswers } from "../schema";
import {
  evaluateSubmission,
  findingKey,
  ruleRegistry,
  rulesetIdentifier,
} from "./registry";
import {
  containsContactDetails,
  isAfter,
  isCalendarDate,
  looksLikeStreetAddress,
} from "./record";
import { decimalPlaces } from "./measurements";
import type { RuleContext, RuleInput } from "./types";

let context: RuleContext;

const hash = (fill: string) => fill.repeat(fingerprintGridSize ** 2 / 4);

/** Quality statistics of a well-exposed, sharp cut-out, with overrides. */
const cutout = (
  outcome: NonNullable<PhotoAnswer["cutout"]>["outcome"],
  reasons: NonNullable<PhotoAnswer["cutout"]>["reasons"],
): NonNullable<PhotoAnswer["cutout"]> => ({
  method: "birefnet-general@244",
  outcome,
  reasons,
  signals: {
    edge_contact: 0,
    agreement: reasons.includes("disagreement") ? 0.9 : 0.98,
    mirror: reasons.includes("reflection") ? 0.85 : 0.2,
    ring_luminance: 12,
    foreground: 0.3,
  },
});

/** The form's preview of a trimmed cut-out (checker.ts). */
const outline = (
  reasons: NonNullable<PhotoAnswer["outline"]>["reasons"],
): NonNullable<PhotoAnswer["outline"]> => ({
  method: "u2netp@309c846",
  reasons,
  signals: {
    edge_contact: reasons.includes("edge") ? 0.03 : 0,
    mirror: reasons.includes("reflection") ? 0.85 : 0.2,
    ring_luminance: 12,
  },
});

/** Sets skull width and length, which the base lynx answers lack. */
function widthAndLength(
  answers: SubmissionAnswers,
  width: number,
  length: number,
) {
  answers.measurements!.values!.skull_width_mm = {
    value: width,
    method: "calipers",
  };
  answers.measurements!.values!.skull_length_mm = {
    value: length,
    method: "calipers",
  };
}

const quality = (
  overrides: Partial<NonNullable<PhotoAnswer["quality"]>> = {},
): NonNullable<PhotoAnswer["quality"]> => ({
  version: photoQualityVersion,
  mask: "alpha",
  blur: 0.31,
  clipped_highlights: 0,
  highlight_level: 208,
  cast_a: -2.5,
  cast_b: 9.4,
  edge_contact: 0,
  ...overrides,
});

beforeAll(() => {
  context = {
    config: rulesConfig,
    today,
    taxa: collectionTaxaFromSources(loadTaxonSources(), loadSpecimenSources()),
    ranges: buildReferenceRanges(getCollection()),
    borders: loadCountryBorders(),
    publishedPhotos: {
      schema_version: 1,
      grid_size: fingerprintGridSize,
      photos: [
        {
          specimen_id: "SPEC-0001",
          view: "lateral",
          hash: hash("0"),
          mirrored: hash("f"),
        },
      ],
    },
  };
});

type Case = {
  name: string;
  base?: () => SubmissionAnswers;
  change?: (answers: SubmissionAnswers) => void;
  input?: Partial<RuleInput>;
  field?: string;
  fires: boolean;
};

const mammal = communityLynxAnswers;
const bird = communityGullAnswers;

/**
 * At least one firing case per rule, and passing neighbours where a
 * threshold or boundary matters. Mutations start from a valid lynx (mammal)
 * or gull (bird) submission.
 */
const cases: Record<string, Case[]> = {
  "CORRECTION-TARGET": [
    {
      name: "an unknown correction target",
      change: (a) => {
        a.correction = {
          specimen_id: "SPEC-9999",
          base_sha256: "0".repeat(64),
        };
      },
      fires: true,
    },
  ],
  "REQ-FIELD": [
    {
      name: "missing condition",
      change: (a) => delete a.biology!.condition,
      field: "biology.condition",
      fires: true,
    },
    {
      name: "blank credit name",
      change: (a) => (a.credit!.name = "   "),
      field: "credit.name",
      fires: true,
    },
    {
      name: "unticked consent",
      change: (a) => (a.consents!.privacy = false),
      field: "consents.privacy",
      fires: true,
    },
    {
      name: "missing snout direction",
      change: (a) =>
        delete (a.photos!.lateral as { orientation?: string }).orientation,
      field: "photos.lateral.orientation",
      fires: true,
    },
    {
      name: "missing email in hosted mode",
      input: { mode: "hosted" },
      field: "contact.email",
      fires: true,
    },
    {
      name: "email present in hosted mode",
      input: { mode: "hosted", contactEmail: "jane@example.org" },
      field: "contact.email",
      fires: false,
    },
    {
      name: "a fragmentary skull still needs the length of what remains",
      change: (a) => {
        delete a.measurements!.values!.skull_length_mm;
        a.biology!.condition = "fragmentary";
      },
      field: "measurements.values.skull_length_mm",
      fires: true,
    },
  ],
  "IDENT-UNKNOWN": [
    {
      name: "collection taxon ID that does not exist",
      change: (a) =>
        (a.identification!.taxon = {
          kind: "collection",
          taxon_id: "TAX-9999",
        }),
      fires: true,
    },
  ],
  "IDENT-CLASS": [
    {
      name: "a reptile",
      change: (a) =>
        (a.identification!.taxon = {
          ...lynxMatch,
          match: { ...lynxMatch.match, class: "Reptilia", order: "Testudines" },
        }),
      fires: true,
    },
  ],
  "IDENT-HUMAN": [
    {
      name: "genus Homo",
      change: (a) =>
        (a.identification!.taxon = {
          ...lynxMatch,
          match: {
            ...lynxMatch.match,
            canonical_name: "Homo sapiens",
            order: "Primates",
            family: "Hominidae",
            genus: "Homo",
          },
        }),
      fires: true,
    },
    {
      name: "family-level hominid",
      change: (a) =>
        (a.identification!.taxon = {
          ...laridaeMatch,
          match: {
            ...laridaeMatch.match,
            canonical_name: "Hominidae",
            class: "Mammalia",
            order: "Primates",
            family: "Hominidae",
          },
        }),
      fires: true,
    },
    {
      name: "a gorilla identified to genus",
      change: (a) =>
        (a.identification!.taxon = {
          ...lynxMatch,
          match: {
            ...lynxMatch.match,
            canonical_name: "Gorilla gorilla",
            order: "Primates",
            family: "Hominidae",
            genus: "Gorilla",
          },
        }),
      fires: false,
    },
  ],
  "IDENT-RANK": [
    {
      name: "an order",
      change: (a) =>
        (a.identification!.taxon = {
          ...laridaeMatch,
          match: {
            ...laridaeMatch.match,
            rank: "ORDER",
            canonical_name: "Charadriiformes",
          },
        }),
      base: bird,
      fires: true,
    },
  ],
  "IDENT-ACCEPTED": [
    {
      name: "a synonym match",
      change: (a) =>
        (a.identification!.taxon = {
          ...lynxMatch,
          match: {
            ...lynxMatch.match,
            status: "SYNONYM",
            canonical_name: "Felis lynx",
            accepted_canonical_name: "Lynx lynx",
            accepted_usage_key: 2435240,
          },
        }),
      fires: true,
    },
  ],
  "IDENT-SYNONYM": [
    { name: "entered under a synonym", fires: true },
    {
      name: "entered under the accepted name",
      change: (a) =>
        (a.identification!.taxon = { ...lynxMatch, entered_name: "Lynx lynx" }),
      fires: false,
    },
  ],
  "IDENT-MATCH": [
    {
      name: "a fuzzy match",
      change: (a) =>
        (a.identification!.taxon = {
          ...lynxMatch,
          match: { ...lynxMatch.match, match_type: "FUZZY" },
        }),
      fires: true,
    },
  ],
  "IDENT-UNSURE": [
    {
      name: "not sure of a species",
      change: (a) => (a.identification!.confidence = "low"),
      fires: true,
    },
    { name: "not sure of a family", base: bird, fires: false },
  ],
  "IDENT-UNMATCHED": [
    {
      name: "a name GBIF did not find",
      change: (a) =>
        (a.identification!.taxon = {
          kind: "unmatched",
          scientific_name: "Larus argentatus",
          family_name: "Laridae",
          class_name: "Aves",
        }),
      base: bird,
      fires: true,
    },
  ],
  "IDENT-COLLECTION": [
    { name: "new to the collection", fires: true },
    {
      name: "already in the collection",
      change: (a) =>
        (a.identification!.taxon = {
          kind: "collection",
          taxon_id: "TAX-0015",
        }),
      fires: true,
    },
  ],
  "IDENT-THREATENED": [
    {
      name: "an endangered species",
      change: (a) =>
        (a.identification!.taxon = {
          ...lynxMatch,
          match: { ...lynxMatch.match, iucn_category: "EN" },
        }),
      fires: true,
    },
    { name: "least concern", fires: false },
  ],
  "IMG-LATERAL": [
    {
      name: "no lateral photo",
      change: (a) => delete a.photos!.lateral,
      fires: true,
    },
  ],
  "IMG-TYPE": [
    {
      name: "HEIC",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", { media_type: "image/heic" })),
      fires: true,
    },
    {
      name: "GIF",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", { media_type: "image/gif" })),
      fires: true,
    },
    {
      name: "animated",
      change: (a) => (a.photos!.oblique = photo("oblique", { frames: 3 })),
      fires: true,
    },
  ],
  "IMG-SIZE": [
    {
      name: "too small",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", { width: 1599, height: 1200 })),
      fires: true,
    },
    {
      name: "exactly the minimum",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", { width: 1600, height: 1200 })),
      fires: false,
    },
    {
      name: "over 60 megapixels",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", { width: 10000, height: 6001 })),
      fires: true,
    },
  ],
  "IMG-DUP-SELF": [
    {
      name: "same bytes in two views",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          sha256: a.photos!.lateral!.sha256,
        })),
      field: "photos.oblique",
      fires: true,
    },
    {
      name: "same fingerprint, mirrored",
      change: (a) => {
        a.photos!.lateral = {
          ...a.photos!.lateral!,
          fingerprint: { hash: hash("3"), mirrored: hash("c") },
        };
        a.photos!.oblique = photo("oblique", {
          fingerprint: { hash: hash("c"), mirrored: hash("3") },
        });
      },
      field: "photos.oblique",
      fires: true,
    },
  ],
  "IMG-DUP-PUBLISHED": [
    {
      name: "a published photo",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          fingerprint: { hash: hash("0"), mirrored: hash("f") },
        })),
      fires: true,
    },
    {
      name: "a published photo, mirrored",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          fingerprint: { hash: hash("f"), mirrored: hash("0") },
        })),
      fires: true,
    },
  ],
  "IMG-SIMILAR-PUBLISHED": [
    {
      name: "15 bits from a published photo",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          fingerprint: {
            hash: `${"7".repeat(5)}${hash("0").slice(5)}`,
            mirrored: hash("8"),
          },
        })),
      fires: true,
    },
    {
      name: "8 bits away is a duplicate, not merely similar",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          fingerprint: { hash: `ff${hash("0").slice(2)}`, mirrored: hash("8") },
        })),
      fires: false,
    },
  ],
  "IMG-SUBJECT-RES": [
    {
      name: "a small skull in the frame",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          subject: { width: 1100, height: 700 },
        })),
      fires: true,
    },
  ],
  "IMG-SHARP": [
    {
      name: "a soft cut-out",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ blur: 0.62 }),
        })),
      fires: true,
    },
    {
      name: "a sharp cut-out at the published maximum",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ blur: 0.55 }),
        })),
      fires: false,
    },
    {
      name: "a soft photo with a background, outlined by the checking model",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          has_alpha: false,
          quality: quality({ blur: 0.7, mask: "model" }),
        })),
      fires: true,
    },
    {
      name: "a soft-looking photo with a background, whose outline is only estimated",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          has_alpha: false,
          quality: quality({ blur: 0.7, mask: "estimated" }),
        })),
      fires: false,
    },
  ],
  "IMG-EXPOSURE": [
    {
      name: "clipped highlights",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ clipped_highlights: 0.12 }),
        })),
      fires: true,
    },
    {
      name: "too dark",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ highlight_level: 120 }),
        })),
      fires: true,
    },
    {
      name: "the brightest published exposure",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ clipped_highlights: 0.033, highlight_level: 251 }),
        })),
      fires: false,
    },
  ],
  "IMG-FRAMING": [
    {
      name: "the skull touches the edge",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ edge_contact: 0.04 }),
        })),
      fires: true,
    },
    {
      name: "the checker's outline (skull or stand) touches the edge",
      change: (a) =>
        (a.photos!.dorsal = photo("dorsal", {
          has_alpha: false,
          quality: quality({ mask: "model", edge_contact: 0.04 }),
        })),
      fires: true,
    },
  ],
  "IMG-CAST": [
    {
      name: "a blue cast",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ cast_a: -3, cast_b: -9 }),
        })),
      fires: true,
    },
    {
      name: "a yellowed skull, as published",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          quality: quality({ cast_a: -2.7, cast_b: 17.7 }),
        })),
      fires: false,
    },
  ],
  "IMG-CUTOUT": [
    {
      name: "an uncertain outline on a dark background (rough edge)",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          has_alpha: false,
          cutout: cutout("rough-edge", ["disagreement"]),
        })),
      fires: true,
    },
    {
      name: "a reflection in a glass plate",
      change: (a) =>
        (a.photos!.lateral = photo("lateral", {
          has_alpha: false,
          cutout: cutout("retake", ["reflection"]),
        })),
      fires: true,
    },
    {
      name: "a clean automatic cut-out",
      change: (a) =>
        (a.photos!.oblique = photo("oblique", {
          has_alpha: false,
          cutout: cutout("clean", []),
        })),
      fires: false,
    },
    {
      name: "before Submit: a stand the trimmed cut-out would keep",
      change: (a) =>
        (a.photos!.frontal = photo("frontal", {
          has_alpha: false,
          quality: quality({ mask: "model" }),
          outline: outline(["edge"]),
        })),
      fires: true,
    },
    {
      name: "before Submit: a reflection the trimmed cut-out would keep",
      change: (a) =>
        (a.photos!.lateral = photo("lateral", {
          has_alpha: false,
          orientation: "left",
          quality: quality({ mask: "model" }),
          outline: outline(["reflection"]),
        })),
      fires: true,
    },
    {
      name: "before Submit: a skull touching the frame, which IMG-FRAMING reports",
      change: (a) =>
        (a.photos!.frontal = photo("frontal", {
          has_alpha: false,
          quality: quality({ mask: "model", edge_contact: 0.04 }),
          outline: outline(["edge"]),
        })),
      fires: false,
    },
    {
      name: "before Submit: nothing besides the skull",
      change: (a) =>
        (a.photos!.frontal = photo("frontal", {
          has_alpha: false,
          quality: quality({ mask: "model" }),
          outline: outline([]),
        })),
      fires: false,
    },
  ],
  "MEAS-PHOTO": [
    {
      name: "skull length and width swapped against the dorsal photo",
      change: (a) => {
        widthAndLength(a, 150, 85.5);
        a.photos!.dorsal = photo("dorsal", {
          subject: { width: 1140, height: 2000 },
        });
      },
      fires: true,
    },
    {
      name: "skull height far from the lateral photo's shape",
      change: (a) => {
        a.photos!.lateral = photo("lateral", {
          orientation: "left",
          subject: { width: 2000, height: 900 },
        });
        a.measurements!.values!.skull_height_mm = {
          value: 150,
          method: "calipers",
        };
      },
      fires: true,
    },
    {
      name: "an automatic cut-out that processing re-measured",
      change: (a) => {
        widthAndLength(a, 85.5, 150);
        a.photos!.dorsal = photo("dorsal", {
          has_alpha: false,
          subject: { width: 600, height: 2000 },
          quality: quality({ mask: "alpha" }),
        });
      },
      fires: true,
    },
    {
      name: "the checking model's outline in the form",
      change: (a) => {
        widthAndLength(a, 85.5, 150);
        a.photos!.dorsal = photo("dorsal", {
          has_alpha: false,
          subject: { width: 600, height: 2000 },
          quality: quality({ mask: "model" }),
        });
      },
      fires: true,
    },
    {
      name: "a dorsal photo with the same shape as the values",
      change: (a) => {
        widthAndLength(a, 85.5, 150);
        a.photos!.dorsal = photo("dorsal", {
          subject: { width: 1140, height: 2000 },
        });
      },
      fires: false,
    },
    {
      name: "a photo with a background, whose outline is only estimated",
      change: (a) => {
        widthAndLength(a, 85.5, 150);
        a.photos!.dorsal = photo("dorsal", {
          has_alpha: false,
          subject: { width: 600, height: 2000 },
          quality: quality({ mask: "estimated" }),
        });
      },
      fires: false,
    },
  ],
  "MEAS-VALUE": [
    {
      name: "zero",
      change: (a) =>
        (a.measurements!.values!.skull_mass_g = {
          value: 0,
          method: "calipers",
        }),
      fires: true,
    },
    {
      name: "three decimals",
      change: (a) =>
        (a.measurements!.values!.skull_mass_g = {
          value: 160.125,
          method: "calipers",
        }),
      fires: true,
    },
    {
      name: "two decimals",
      change: (a) =>
        (a.measurements!.values!.skull_mass_g = {
          value: 160.12,
          method: "calipers",
        }),
      fires: false,
    },
  ],
  "MEAS-PROFILE": [
    {
      name: "a bill on a mammal",
      change: (a) =>
        (a.measurements!.values!.bill_length_mm = {
          value: 40,
          method: "calipers",
        }),
      fires: true,
    },
    {
      name: "a zygomatic width on a bird",
      base: bird,
      change: (a) =>
        (a.measurements!.values!.skull_width_mm = {
          value: 40,
          method: "calipers",
        }),
      fires: true,
    },
  ],
  "MEAS-BOUND": [
    {
      name: "a 900 mm bird skull",
      base: bird,
      change: (a) =>
        (a.measurements!.values!.skull_length_mm = {
          value: 900,
          method: "calipers",
        }),
      fires: true,
    },
  ],
  "MEAS-PART": [
    {
      name: "skull heavier than the animal",
      change: (a) =>
        (a.measurements!.values!.body_mass_g = {
          value: 100,
          method: "approximate",
        }),
      fires: true,
    },
  ],
  "MEAS-RELATION": [
    {
      name: "cranium wider than the zygomatic width",
      change: (a) => {
        a.measurements!.values!.skull_width_mm = {
          value: 90,
          method: "calipers",
        };
        a.measurements!.values!.cranium_width_mm = {
          value: 95,
          method: "calipers",
        };
      },
      fires: true,
    },
  ],
  "MEAS-REMAINING": [
    {
      name: "a fragmentary skull without a condition description",
      change: (a) => {
        a.biology!.condition = "fragmentary";
        delete a.biology!.condition_description;
      },
      fires: true,
    },
    {
      name: "a fragmentary skull that says what is missing",
      change: (a) => {
        a.biology!.condition = "fragmentary";
        a.biology!.condition_description =
          "Rostrum and left zygomatic arch missing.";
      },
      fires: false,
    },
    {
      name: "a complete skull",
      change: (a) => {
        a.biology!.condition = "good";
        delete a.biology!.condition_description;
      },
      fires: false,
    },
  ],
  "MEAS-UNIT": [
    {
      name: "skull length in centimetres",
      change: (a) =>
        (a.measurements!.values!.skull_length_mm = {
          value: 14,
          method: "calipers",
        }),
      fires: true,
    },
  ],
  "MEAS-RANGE": [
    {
      name: "a 600 mm carnivore skull",
      change: (a) =>
        (a.measurements!.values!.skull_length_mm = {
          value: 600,
          method: "calipers",
        }),
      fires: true,
    },
    {
      // Below the widened Carnivora range (38–230 mm), and too small to be centimetres.
      name: "a small fragment of a lynx skull",
      change: (a) => {
        a.measurements!.values!.skull_length_mm = {
          value: 2,
          method: "calipers",
        };
        a.biology!.condition = "fragmentary";
      },
      fires: false,
    },
    {
      name: "the same length on a complete lynx skull",
      change: (a) => {
        a.measurements!.values!.skull_length_mm = {
          value: 2,
          method: "calipers",
        };
        a.biology!.condition = "good";
      },
      fires: true,
    },
    {
      name: "a fragment longer than any related skull",
      change: (a) => {
        a.measurements!.values!.skull_length_mm = {
          value: 600,
          method: "calipers",
        };
        a.biology!.condition = "fragmentary";
      },
      fires: true,
    },
  ],
  "TEXT-LENGTH": [
    {
      name: "a long place name",
      change: (a) => (a.location!.place_name = "x".repeat(121)),
      fires: true,
    },
  ],
  "TEXT-CONTROL": [
    {
      name: "a line break in a credit name",
      change: (a) => (a.credit!.name = "Jane\nD."),
      fires: true,
    },
    {
      name: "a bidirectional override in the story",
      change: (a) => (a.location!.story = "Found ‮ecalp"),
      fires: true,
    },
    {
      name: "line breaks in the story",
      change: (a) =>
        (a.location!.story = "Found on a beach.\nCleaned at home."),
      fires: false,
    },
  ],
  "TEXT-CONTACT": [
    {
      name: "an email in the story",
      change: (a) => (a.location!.story = "Ask me at jane@example.org"),
      fires: true,
    },
    {
      name: "a phone number in the place name",
      change: (a) => (a.location!.place_name = "Call +45 12 34 56 78"),
      fires: true,
    },
    {
      name: "dates are not phone numbers",
      change: (a) =>
        (a.location!.story = "Found 2024-06-14, cleaned 2024-2025."),
      fires: false,
    },
    {
      name: "the private curator note may hold contact details",
      input: { contactNote: "Call me on 12345678" },
      fires: false,
    },
  ],
  "TEXT-ADDRESS": [
    {
      name: "a Danish street address",
      change: (a) => (a.location!.place_name = "Nørregade 12, Ribe"),
      fires: true,
    },
    {
      name: "a town",
      change: (a) => (a.location!.place_name = "Henne Kirkeby, Denmark"),
      fires: false,
    },
  ],
  "DATE-INVALID": [
    {
      name: "30 February",
      change: (a) => (a.location!.date_found = "2023-02-30"),
      fires: true,
    },
    {
      name: "month 13",
      change: (a) => (a.credit!.photographed_on = "2023-13"),
      fires: true,
    },
  ],
  "DATE-FUTURE": [
    {
      name: "next year",
      change: (a) => (a.location!.date_found = "2027"),
      fires: true,
    },
    {
      name: "this month",
      change: (a) => (a.location!.date_found = "2026-12"),
      fires: false,
    },
  ],
  "DATE-HISTORIC": [
    {
      name: "1885",
      change: (a) => (a.location!.date_found = "1885-05"),
      fires: true,
    },
  ],
  "LOC-COUNTRY": [
    {
      name: "not a country code",
      change: (a) => (a.location!.country = "XX"),
      fires: true,
    },
    {
      name: "unknown",
      change: (a) => (a.location!.country = "unknown"),
      fires: false,
    },
  ],
  "LOC-POINT": [
    {
      name: "latitude out of range",
      change: (a) =>
        (a.location!.point = {
          latitude: 95,
          longitude: 8,
          precision: "exact",
        }),
      fires: true,
    },
    {
      name: "null island",
      change: (a) =>
        (a.location!.point = { latitude: 0, longitude: 0, precision: "exact" }),
      fires: true,
    },
  ],
  "LOC-OUTSIDE": [
    {
      name: "a Swedish pin with Denmark chosen",
      change: (a) => (a.location!.country = "DK"),
      field: "location.point",
      fires: true,
    },
    {
      name: "latitude and longitude swapped",
      change: (a) =>
        (a.location!.point = {
          latitude: 14.6,
          longitude: 63.2,
          precision: "10km",
        }),
      fires: true,
    },
    {
      name: "a pin 5 km over the border",
      change: (a) => {
        a.location!.country = "DK";
        a.location!.point = {
          latitude: 54.78,
          longitude: 9.43,
          precision: "exact",
        };
      },
      fires: false,
    },
    {
      name: "Lübeck, 95 km from Denmark, exact",
      change: (a) => {
        a.location!.country = "DK";
        a.location!.point = {
          latitude: 53.87,
          longitude: 10.69,
          precision: "exact",
        };
      },
      fires: true,
    },
    {
      name: "Lübeck with a 100 km precision",
      change: (a) => {
        a.location!.country = "DK";
        a.location!.point = {
          latitude: 53.87,
          longitude: 10.69,
          precision: "100km",
        };
      },
      fires: false,
    },
    {
      name: "a country without a border",
      change: (a) => (a.location!.country = "BV"),
      fires: false,
    },
    {
      name: "an unknown country",
      change: (a) => (a.location!.country = "unknown"),
      fires: false,
    },
  ],
  "OBS-DESCRIPTION": [
    {
      name: "pathology yes without description",
      change: (a) => (a.biology!.pathology = { status: "yes" }),
      fires: true,
    },
    {
      name: "trauma description without yes",
      change: (a) =>
        (a.biology!.trauma = { status: "no", description: "A crack." }),
      fires: true,
    },
  ],
  "TEETH-COUNT": [
    {
      name: "fractional",
      change: (a) => (a.biology!.missing_teeth_count = 1.5),
      fires: true,
    },
    {
      name: "on a bird",
      base: bird,
      change: (a) => (a.biology!.missing_teeth_count = 0),
      fires: true,
    },
  ],
  "PREP-CLEANED": [
    {
      name: "already cleaned with methods",
      change: (a) => (a.preparation!.defleshing = ["maceration"]),
      fires: true,
    },
  ],
  "PREP-METHODS": [
    {
      name: "none with another agent",
      change: (a) => (a.preparation = { degreasing: ["none", "acetone"] }),
      fires: true,
    },
    {
      name: "whitening time without whitening",
      change: (a) =>
        (a.preparation = {
          whitening: ["none"],
          whitening_duration: { value: 5, unit: "hours" },
        }),
      fires: true,
    },
    {
      name: "peroxide strength without peroxide",
      change: (a) =>
        (a.preparation = {
          whitening: ["other"],
          hydrogen_peroxide_percent: { value: 3 },
        }),
      fires: true,
    },
  ],
  "PREP-AMOUNT": [
    {
      name: "120% peroxide",
      change: (a) =>
        (a.preparation = { hydrogen_peroxide_percent: { value: 120 } }),
      fires: true,
    },
    {
      name: "a negative duration",
      change: (a) =>
        (a.preparation = {
          degreasing_duration: { value: -2, unit: "days" },
        }),
      fires: true,
    },
  ],
  "CREDIT-EMAIL": [
    {
      name: "an email as credit",
      change: (a) => (a.credit!.name = "jane@example.org"),
      fires: true,
    },
  ],
  "CREDIT-PHOTOGRAPHER": [
    {
      name: "photographer did not agree",
      change: (a) =>
        (a.credit!.photographer = { name: "J. Doe", agreed: false }),
      fires: true,
    },
  ],
  "CONTACT-EMAIL": [
    {
      name: "not an email",
      input: { mode: "hosted", contactEmail: "jane at example" },
      fires: true,
    },
    {
      name: "a display name with a second address",
      input: {
        mode: "hosted",
        contactEmail: "jane<x@example.org>@example.org",
      },
      fires: true,
    },
    {
      name: "a valid address with capitals and spaces around it",
      input: { mode: "hosted", contactEmail: " Jane.Doe@Example.org " },
      fires: false,
    },
  ],
  "TERMS-VERSION": [
    {
      name: "licence without terms version",
      input: { termsVersion: undefined },
      fires: true,
    },
  ],
};

function evaluate(testCase: Case) {
  const answers = structuredClone((testCase.base ?? mammal)());
  testCase.change?.(answers);
  return evaluateSubmission(
    {
      answers,
      mode: "package",
      termsVersion,
      ...testCase.input,
    },
    context,
  );
}

describe("rule registry", () => {
  it("gives every rule a unique ID and at least one firing test case", () => {
    const ids = ruleRegistry.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(
        cases[id]?.some((testCase) => testCase.fires),
        `${id} has no firing case`,
      ).toBe(true);
    }
    expect(Object.keys(cases).sort()).toEqual([...ids].sort());
  });

  it("passes the valid mammal and bird baselines without blocks", () => {
    for (const base of [mammal, bird, communityCrowAnswers]) {
      const result = evaluate({ name: "baseline", base, fires: false });
      expect(result.blocking).toEqual([]);
    }
  });

  for (const [rule, ruleCases] of Object.entries(cases)) {
    for (const testCase of ruleCases) {
      it(`${rule}: ${testCase.name}`, () => {
        const findings = evaluate(testCase).findings.filter(
          (finding) =>
            finding.rule === rule &&
            (testCase.field === undefined || finding.field === testCase.field),
        );
        expect(findings.length > 0, JSON.stringify(findings)).toBe(
          testCase.fires,
        );
        for (const finding of findings) {
          expect(finding.message.length).toBeGreaterThan(10);
          expect(finding.severity).toBe(
            ruleRegistry.find((entry) => entry.id === rule)!.severity,
          );
        }
      });
    }
  }
});

describe("evaluation", () => {
  it("orders findings by severity, then by form order", () => {
    const answers = mammal();
    delete answers.biology!.condition;
    answers.location!.place_name = "Nørregade 12";
    const result = evaluateSubmission(
      { answers, mode: "package", termsVersion },
      context,
    );
    const severities = result.findings.map((finding) => finding.severity);
    expect(severities).toEqual(
      [...severities].sort(
        (a, b) =>
          ["block", "warn", "tip"].indexOf(a) -
          ["block", "warn", "tip"].indexOf(b),
      ),
    );
    expect(result.blocking[0]?.field).toBe("biology.condition");
  });

  it("unlocks Submit only when warnings are acknowledged and drops stale acknowledgements", () => {
    const input: RuleInput = {
      answers: mammal(),
      mode: "package",
      termsVersion,
    };
    const first = evaluateSubmission(input, context);
    expect(first.blocking).toEqual([]);
    expect(first.unacknowledged.map((finding) => finding.rule)).toEqual([
      "IDENT-SYNONYM",
    ]);
    expect(first.canSubmit).toBe(false);

    const acknowledged = evaluateSubmission(input, context, [
      {
        rule: "IDENT-SYNONYM",
        field: "identification.taxon",
        note: "Checked.",
      },
      { rule: "MEAS-RANGE", field: "measurements.values.skull_length_mm" },
    ]);
    expect(acknowledged.canSubmit).toBe(true);
    expect(acknowledged.staleAcknowledgements.map(findingKey)).toEqual([
      "MEAS-RANGE|measurements.values.skull_length_mm",
    ]);
  });

  it("offers a one-click conversion for a unit slip", () => {
    const answers = mammal();
    answers.measurements!.values!.skull_length_mm = {
      value: 14,
      method: "calipers",
    };
    const finding = evaluateSubmission(
      { answers, mode: "package", termsVersion },
      context,
    ).warnings.find((entry) => entry.rule === "MEAS-UNIT");
    expect(finding?.fix).toEqual({
      field: "measurements.values.skull_length_mm",
      value: 140,
      label: "Convert to 140 mm",
    });
    expect(finding?.message).toContain("the order Carnivora");
  });

  it("offers to swap coordinates that land in the chosen country swapped", () => {
    const answers = mammal();
    answers.location!.country = "DK";
    answers.location!.point = {
      latitude: 8.7654321,
      longitude: 55.3312345678,
      precision: "1km",
    };
    const finding = evaluateSubmission(
      { answers, mode: "package", termsVersion },
      context,
    ).warnings.find((entry) => entry.rule === "LOC-OUTSIDE");
    expect(finding?.fix).toEqual({
      field: "location.point",
      // Seven decimals, as ingest keeps them.
      point: { latitude: 55.3312346, longitude: 8.7654321 },
      label: "Swap latitude and longitude",
    });
    expect(finding?.message).toBe(
      "The pin is far outside Denmark, the country chosen above. Swap latitude and longitude (55.3312346, 8.7654321) would put it in Denmark.",
    );
  });

  it("offers a lost minus sign for a pin in the western hemisphere", () => {
    const answers = mammal();
    answers.location!.country = "US";
    answers.location!.point = {
      latitude: 39,
      longitude: 100,
      precision: "10km",
    };
    const finding = evaluateSubmission(
      { answers, mode: "package", termsVersion },
      context,
    ).warnings.find((entry) => entry.rule === "LOC-OUTSIDE");
    expect(finding?.fix).toMatchObject({
      point: { latitude: 39, longitude: -100 },
      label: "Make the longitude west (negative)",
    });
  });

  it("names the distance to the chosen country when no correction fits", () => {
    const answers = mammal();
    answers.location!.country = "DK";
    answers.location!.point = {
      latitude: 53.87,
      longitude: 10.69,
      precision: "exact",
    };
    const finding = evaluateSubmission(
      { answers, mode: "package", termsVersion },
      context,
    ).warnings.find((entry) => entry.rule === "LOC-OUTSIDE");
    expect(finding?.fix).toBeUndefined();
    expect(finding?.message).toMatch(
      /^The pin is about \d+ km outside Denmark, the country chosen above\. Check the pin and the country\.$/,
    );
  });

  it("changes the ruleset identifier when a threshold changes", () => {
    const base = rulesetIdentifier(rulesConfig);
    expect(base).toMatch(/^rules-[0-9a-f]{8}$/);
    expect(rulesetIdentifier(structuredClone(rulesConfig))).toBe(base);
    expect(
      rulesetIdentifier({
        ...rulesConfig,
        photos: { ...rulesConfig.photos, min_long_edge_px: 1500 },
      }),
    ).not.toBe(base);
  });
});

describe("rule helpers", () => {
  it("counts decimals as typed", () => {
    expect(decimalPlaces(84.5)).toBe(1);
    expect(decimalPlaces(0.1 + 0.2)).toBeGreaterThan(2);
    expect(decimalPlaces(120)).toBe(0);
    expect(decimalPlaces(1e-7)).toBe(7);
  });

  it("validates calendar dates and compares partial dates at their precision", () => {
    expect(isCalendarDate("2024-02-29")).toBe(true);
    expect(isCalendarDate("2023-02-29")).toBe(false);
    expect(isCalendarDate("2023")).toBe(true);
    expect(isAfter("2026", "2026-12-01")).toBe(false);
    expect(isAfter("2026-12-02", "2026-12-01")).toBe(true);
  });

  it("recognizes contact details and street addresses", () => {
    expect(containsContactDetails("www.example.org")).toBe(true);
    expect(containsContactDetails("Skull length 84 mm")).toBe(false);
    expect(looksLikeStreetAddress("12 Station Road")).toBe(true);
    expect(looksLikeStreetAddress("Strandvejen 5")).toBe(true);
    expect(looksLikeStreetAddress("Wadden Sea region, Denmark")).toBe(false);
  });
});
