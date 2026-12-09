import { isThreatened } from "../identification";
import type { RuleDefinition } from "./types";

const everywhere = ["browser", "server", "processing"] as const;

export const identificationRules: RuleDefinition[] = [
  {
    id: "IDENT-UNKNOWN",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "The chosen collection taxon does not exist",
    runsIn: everywhere,
    check: ({ answers, identification }) =>
      answers.identification?.taxon?.kind === "collection" && !identification
        ? [
            {
              field: "identification.taxon",
              message:
                "This species is no longer in the collection list. Search for it again.",
            },
          ]
        : [],
  },
  {
    id: "IDENT-CLASS",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "Only mammal and bird skulls are accepted",
    guide: { page: "data-guide", anchor: "what-we-accept" },
    runsIn: everywhere,
    check: ({ identification }) =>
      identification && identification.profile === null
        ? [
            {
              field: "identification.taxon",
              message:
                "We currently accept mammal and bird skulls only. Please contact us about other animals.",
            },
          ]
        : [],
  },
  {
    id: "IDENT-HUMAN",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "Human remains are refused",
    guide: { page: "data-guide", anchor: "what-we-accept" },
    runsIn: everywhere,
    check: ({ identification }) => {
      if (!identification) return [];
      const human =
        identification.genusName === "Homo" ||
        identification.scientificName.split(/\s+/)[0] === "Homo" ||
        // A family-level hominid cannot exclude a human skull.
        (identification.rank === "family" &&
          identification.familyName === "Hominidae");
      return human
        ? [
            {
              field: "identification.taxon",
              message:
                identification.rank === "family"
                  ? "Hominid skulls must be identified to genus, because human remains are not accepted."
                  : "Human remains are not accepted.",
            },
          ]
        : [];
    },
  },
  {
    id: "IDENT-RANK",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "The identification must be a species, genus or family",
    guide: { page: "data-guide", anchor: "identification" },
    runsIn: everywhere,
    check: ({ identification }) =>
      identification && identification.rank === null
        ? [
            {
              field: "identification.taxon",
              message:
                "Choose a species, a genus or a family. Family is the least specific identification we can publish.",
            },
          ]
        : [],
  },
  {
    id: "IDENT-ACCEPTED",
    revision: 1,
    scope: "field",
    severity: "block",
    title: "A new taxon uses GBIF's accepted name",
    runsIn: everywhere,
    check: ({ answers }) => {
      const taxon = answers.identification?.taxon;
      return taxon?.kind === "gbif" &&
        !["ACCEPTED", "DOUBTFUL"].includes(taxon.match.status)
        ? [
            {
              field: "identification.taxon",
              message: taxon.match.accepted_canonical_name
                ? `GBIF lists ${taxon.match.canonical_name} as a synonym of ${taxon.match.accepted_canonical_name}. Choose the accepted name.`
                : `GBIF does not list ${taxon.match.canonical_name} as an accepted name. Choose the accepted name.`,
            },
          ]
        : [];
    },
  },
  {
    id: "IDENT-SYNONYM",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "The name entered was a synonym and was replaced",
    runsIn: everywhere,
    check: ({ answers }) => {
      const taxon = answers.identification?.taxon;
      return taxon?.kind === "gbif" &&
        taxon.entered_name &&
        taxon.entered_name !== taxon.match.canonical_name
        ? [
            {
              field: "identification.taxon",
              message: `${taxon.entered_name} is a synonym of ${taxon.match.canonical_name}; the record will use ${taxon.match.canonical_name}.`,
            },
          ]
        : [];
    },
  },
  {
    id: "IDENT-MATCH",
    revision: 1,
    scope: "field",
    severity: "warn",
    title: "GBIF matched the name only approximately",
    runsIn: everywhere,
    check: ({ answers }) => {
      const taxon = answers.identification?.taxon;
      return taxon?.kind === "gbif" && taxon.match.match_type !== "EXACT"
        ? [
            {
              field: "identification.taxon",
              message: `GBIF's match for "${taxon.query.scientific_name}" is ${taxon.match.match_type.toLowerCase()} (${taxon.match.canonical_name}). Check that this is the animal you mean.`,
            },
          ]
        : [];
    },
  },
  {
    id: "IDENT-UNSURE",
    revision: 1,
    scope: "cross-field",
    severity: "warn",
    title: "A species identification marked as not sure",
    guide: { page: "data-guide", anchor: "identification" },
    runsIn: everywhere,
    check: ({ answers, identification }) =>
      answers.identification?.confidence === "low" &&
      (identification?.rank === "species" ||
        identification?.rank === "subspecies")
        ? [
            {
              field: "identification.confidence",
              message:
                "You are not sure of the species. Consider choosing the genus instead.",
            },
          ]
        : [],
  },
  {
    id: "IDENT-UNMATCHED",
    revision: 1,
    scope: "field",
    severity: "tip",
    title: "The curator resolves a name that was not found",
    runsIn: everywhere,
    check: ({ answers }) =>
      answers.identification?.taxon?.kind === "unmatched"
        ? [
            {
              field: "identification.taxon",
              message:
                "We could not find this name, so the curator will check it before publication.",
            },
          ]
        : [],
  },
  {
    id: "IDENT-COLLECTION",
    revision: 1,
    scope: "field",
    severity: "tip",
    title: "Whether the taxon is new to the collection",
    runsIn: everywhere,
    check: ({ identification }) => {
      if (!identification || identification.kind === "unmatched") return [];
      const count = identification.existing?.specimenCount ?? 0;
      return [
        {
          field: "identification.taxon",
          message:
            count === 0
              ? "New to the collection."
              : `In the collection · ${count} ${count === 1 ? "specimen" : "specimens"} · more are welcome.`,
        },
      ];
    },
  },
  {
    id: "IDENT-THREATENED",
    revision: 1,
    scope: "cross-field",
    severity: "tip",
    title: "A threatened species: the public location is generalized",
    guide: { page: "data-guide", anchor: "location" },
    runsIn: everywhere,
    check: ({ identification }) =>
      identification && isThreatened(identification.iucnCategory)
        ? [
            {
              field: "location.point",
              message: `This species is listed as threatened (IUCN ${identification.iucnCategory}). Its public location will be shown generalized to about 10 km, so keep the place name and your story general too, such as the nearest town.`,
            },
          ]
        : [],
  },
];
