# Content and data model

**Status:** Approved contract; schema version 8 (per-record sources, community provenance, specimen-level identification) is implemented

**Last reviewed:** 2026-12-01

## 1. Purpose

This document defines how taxonomic identities, physical specimens, measurements, provenance, preparation, editorial profiles, citations, and media relate. It is the contract between human-maintained content and the application.

The current `agent_context/skulls_meta.csv` is an incomplete illustrative working sheet. The `agent_context/metadata_csv/*.csv` exports are retained only as ignored Phase 6 evidence. Since schema version 8, each taxon and specimen is one JSON file ([ADR 0017](decisions/0017-per-record-canonical-sources.md)). The [specimen submission system](plans/specimen-submission-system.md) writes these files; `pnpm content:table` produces read-only spreadsheet views. The validated `species_name` and `specimen_id_raw` crosswalk keeps the owner's legacy per-taxon numbering reviewable without replacing permanent public IDs.

## 2. Sources of truth

| Source | Owns | Does not own |
|---|---|---|
| `content/taxa/{taxon-id}.json` | One taxon: identity, names, rank, hierarchy, taxonomy references, slug, default specimen, publication state | Physical measurements, acquisition, preparation, identification certainty |
| `content/specimens/{specimen-id}.json` | One physical skull: record source, identification certainty, biology, condition/observations, provenance, preparation, measurements, rights, publication state | Shared species prose or hierarchy definitions |
| `content/profiles/{taxon-id}.mdx` | Optional review-gated overview and skull-identification prose | Record fields that need filtering or validation |
| `content/guides/*.mdx` | Cited editorial guides | Taxon/specimen facts |
| `content/media/{specimen-id}.json` | Canonical views, lateral orientation, alt text, cut-out provenance, photo quality flag, and reviewed comparison-calibration spans | Pixel-derived dimensions/bounds; rights, which come from the specimen record |
| `content/references/{reference-id}.json` | Stable comparison-reference identity, display/search terms, approximate measurements, default state, orientation, reviewed calibration, credit, and rights | Specimen/taxon identity or universal biological claims |
| `content/home/home-media.json` | Stable Home-only editorial thumbnail identities, public paths, alt text, credit, and reserved-rights state | Specimen identity, source pixels, or preparation instructions |
| Media manifests generated from public assets | Dimensions, canonical view, path, subject bounds, alpha-derived Home/specimen/reference hit paths, technical validation | Rights/provenance source decisions |
| Reviewed taxonomy snapshot | External match evidence and review state | Immutable local identity or curated vernacular names |
| `content/submissions/rules-config.json` | Reviewed thresholds for the submission rules (section 20) | Rule logic, which lives in code, or any record data |

Compiled JSON, search indexes, and GeoJSON are generated views. They are never edited as sources.

## 3. File and encoding contract

### Per-record JSON sources (schema version 8)

- One UTF-8 JSON file per record with LF line endings, named exactly `{taxon-id}.json` or `{specimen-id}.json`.
- Keys are the lower-case ASCII `snake_case` field names documented below. Unknown keys fail validation, so misspelled fields are never silently ignored.
- Values are typed: numbers are JSON numbers with a period decimal, lists are arrays, and booleans are booleans. Canonical units stay in the field names (`_mm`, `_g`, `_days`, `_hours`, `_percent`).
- **Omission is the only way to state a missing value.** An omitted field compiles to its documented missing value (section 6, "Omitted fields"). A file never states a default explicitly; `"sex": "not_recorded"`, empty strings, empty lists, empty objects and `false` flags are rejected. Every record therefore has exactly one canonical form.
- Free text is non-empty, has no leading or trailing whitespace, and keeps meaningful internal whitespace. List items are unique and never contain a semicolon.
- Spreadsheet formulas are never valid input; public text that starts with `=`, `+` or `@` fails validation.
- Files are written by the canonical serializer in `src/domain/content/sources.ts`: keys in schema order, Prettier-identical formatting, and short leaf objects such as `{ "value": 119, "status": "measured" }` on one line. A unit test verifies that every committed record is in that form.
- The loader converts each file to the flat canonical field map defined by `taxonHeaders` and `specimenHeaders` in `src/domain/content/schemas.ts`. The compiler, invalid fixtures and spreadsheet export consume that map, so their field names match this document.

### Spreadsheet views and other CSV files

- `pnpm content:table` writes `.generated/tables/taxa.csv` and `.generated/tables/specimens.csv`: one row per record, columns in flat field order, with every derived missing value spelled out. They are ignored, read-only views, written as UTF-8 with BOM and CRLF; leading formula characters are neutralized while negative numbers stay numeric. They are never imported back.
- Both definition CSVs in `content/methodology/` use UTF-8, LF line endings and the same validated header order.
- The `/compare` download is a derived, user-selected export rather than a new
  canonical CSV. It emits original source measurement column names and numeric
  values, with a measured/approximate status, in long or wide form; blanks are
  never converted to zero or UI-derived Difference text. Spreadsheet-facing
  downloads use UTF-8 with BOM and CRLF row endings for compatibility, while
  canonical source files retain the LF-only contract above.
- Records have stable explicit IDs; file order and row position are never identity.

Phase 2 fixed the committed header order in `src/domain/content/schemas.ts` and added strict executable validation. Phase 2.1 advanced the generated contract to version 2; Phase 2.2 advanced it to version 3; and Phase 3 advanced it to version 4 for class-aware measurements. Phase 6 advanced it to version 5 for the curator crosswalk, exact missing-tooth counts, postorbital width, mammal interorbital width, and the final reviewed metadata migration. The release review advanced it to version 6 by replacing the mistakenly public `distinguishing_features` field with the purpose-specific `condition_description`; schema version 7 adds reviewed per-view comparison calibration to the media/reference contracts. Schema version 8 replaces the two CSVs with per-record JSON files and adds community provenance (`record_source`, `submission_id`, `contributor_credit`), specimen-level identification (`identification_confidence`, `identified_by`, moved from the taxon), the `contributor_licence_v1` rights value, the `purchase` acquisition source, and media cut-out provenance and quality (media declaration schema version 4). The loss-free migration is recorded in project status section 0.44. Schema changes require the change-management process in section 18; do not create parallel class-specific specimen tables.

## 4. Identity, slugs, and references

### Taxon IDs

Format: `TAX-` plus four or more zero-padded ASCII digits, for example `TAX-0001`.

- Assigned once by the curator/tooling.
- Never derived from scientific name.
- Never reused after deletion or merging.
- Preserved through re-identification; a material split/merge is a reviewed migration.

### Specimen IDs

Format: `SPEC-` plus four or more zero-padded ASCII digits, for example `SPEC-0001`.

- Identifies one physical prepared skull/associated mandible set.
- Printed labels and image filenames should use the same ID.
- Never changes when taxonomy, ownership wording, or measurements are corrected.
- Never reused.

### Public slugs

- Lower-case ASCII words separated by hyphens.
- Curated and unique among published taxa.
- Stable after publication; scientific-name changes use display data plus explicit redirect aliases.
- Specimens use immutable IDs in nested URLs rather than a second mutable slug.

### External identifiers

GBIF and Catalogue of Life identifiers are nullable verification references. They may change or disagree and are never used as relational keys.

## 5. Taxon records (`content/taxa/{taxon-id}.json`)

`taxonSourceSchema` in `src/domain/content/sources.ts` is the machine-readable source contract and `rawTaxonSchema` in `schemas.ts` the flat field contract; this document owns their meaning. Every file also carries `"schema_version": 8`. "Required" fields must be present; other fields are omitted when not recorded.

| Field | Type | Required for published | Meaning and constraints |
|---|---|---:|---|
| `taxon_id` | ID | Yes | Immutable local taxon identity |
| `slug` | slug | Yes | Stable public route segment |
| `scientific_name` | string | Yes | Display identification, italicized where appropriate |
| `taxon_rank` | enum | Yes | `subspecies`, `species`, `genus`, or `family` for publishable exhibit taxa |
| `identification_qualifier` | enum | Yes | `confirmed`, `probable`, `uncertain`, `sp` (required for genus rank) or `indet` (required for family rank, and only there); describes the name's rank qualifier, not a specimen's certainty |
| `taxonomic_status` | enum | Yes | `accepted`, `synonym`, or `unresolved`; omitted means `not_checked` |
| `english_name` | string | Conditional | Required when an established English common name is used |
| `danish_name` | string | No | Curated Danish common name |
| `aliases` | string array | No | Search synonyms/alternate spellings |
| `class_name` | string | Yes | Accepted class label |
| `class_slug` | slug | Yes | Stable class route segment |
| `order_name` | string | Conditional | Accepted order when known/applicable |
| `order_slug` | slug | Conditional | Required with `order_name` |
| `family_name` | string | Conditional | Accepted family when known/applicable |
| `family_slug` | slug | Conditional | Required with `family_name` |
| `genus_name` | string | Conditional | Accepted/display genus; required unless the rank is `family`, and absent for a family-level taxon |
| `genus_slug` | slug | Conditional | Stable genus route segment; present exactly when `genus_name` is |
| `gbif_taxon_key` | positive integer number | No | Reviewed GBIF reference |
| `col_taxon_id` | string | No | Reviewed Catalogue of Life reference |
| `taxonomy_checked_on` | ISO date | Conditional | Required when status is not `not_checked` |
| `taxonomy_snapshot_id` | string | Conditional | Links reviewed snapshot evidence |
| `default_specimen_id` | specimen ID | Yes | Exactly one linked published specimen |
| `previous_slugs` | slug array | No | Explicit redirect aliases |
| `publication_status` | enum | Yes | `draft`, `review`, `published`, or `archived` |
| `published_on` | ISO date | Conditional | Required for `published` after first release |
| `updated_on` | ISO date | Conditional | Curated public record update date, not Git timestamp |

Hierarchy fields are denormalized deliberately for readable review and fast validation. The compiler verifies that repeated rank name/slug pairs are consistent across records. Identification certainty moved to the specimen in schema version 8: several contributors may hold specimens of one taxon with different certainty.

## 6. Specimen records (`content/specimens/{specimen-id}.json`)

`specimenSourceSchema` in `src/domain/content/sources.ts` is the machine-readable source contract and `rawSpecimenSchema` in `schemas.ts` the flat field contract. Every file carries `"schema_version": 8`.

### Identity and publication

| Field | Type | Required for published | Meaning and constraints |
|---|---|---:|---|
| `specimen_id` | ID | Yes | Immutable physical specimen identity |
| `taxon_id` | taxon ID | Yes | Must resolve to one taxon |
| `species_name` | string | Yes | Review-only readable mirror of the linked taxon identity; genus-level records end with `sp.` and family-level records with `indet.` (`Laridae indet.`) |
| `previous_taxon_ids` | string list | No | Distinct former published or archived taxa, excluding the current ID. All their slugs resolve this specimen (ADR 0005). |
| `correction_ids` | string list | No | Reviewed changes in publication order. Each SUB ID is unique across originals and corrections. Never replace the original submission ID. |
| `specimen_id_raw` | string | No | Owner's legacy per-taxon specimen label (ADR 0006); when present, unique together with `species_name`; never used in public URLs |
| `record_source` | enum | Yes | `collection` (the curator's own specimen) or `community` (contributed through a reviewed submission) |
| `submission_id` | `SUB-` + ten Crockford base-32 characters | Conditional | Required for `community`; optional for collection records entered through the form; unique; links to the private review history |
| `publication_status` | enum | Yes | `draft`, `review`, `published`, or `archived` |
| `is_type_or_reference_specimen` | boolean | No | Descriptive collection flag only; written only as `true`; must not imply formal taxonomic type status |
| `identification_confidence` | enum | No | `high`, `medium`, or `low`; omitted means `unassessed`. Certainty of this specimen's identification to its linked taxon |
| `identified_by` | enum | Yes | `curator` or `contributor` |
| `condition` | enum | Yes | `excellent`, `good`, `fair`, `poor`, or `fragmentary`, presented as levels 1–5; omitted means `not_recorded` |
| `condition_description` | public string | No | Reviewed evidence that explains or qualifies the assigned condition level. Private identification/distinguishing notes remain outside canonical and generated public data. |

### Biological context

| Field | Type | Required | Meaning |
|---|---|---:|---|
| `sex` | enum | No | `female`, `male`, `intersex`, or `unknown` (examined, undetermined); omitted means `not_recorded` |
| `age_class` | enum | No | `neonate`, `juvenile`, `subadult`, `young_adult`, `adult`, `old_adult`, or `indeterminate`; omitted means `not_recorded`. `neonate` (added 2026-12-04 at the owner's request) covers newborn, hatchling and unborn young |
| `age_detail` | public string | No | Evidence or more precise age statement |
| `pathology_status` | enum | No | `yes` or `no`; omitted means `not_recorded`; independent of physical condition |
| `pathology_description` | public string | Conditional | Required when pathology is `yes`; otherwise omitted |
| `trauma_status` | enum | No | `yes` or `no`; omitted means `not_recorded`; bite marks, projectile damage, or other observed trauma |
| `trauma_description` | public string | Conditional | Required when trauma is `yes`; otherwise omitted |
| `missing_teeth_count` | non-negative integer | No | Exact observed number of missing teeth; omitted means not recorded, and birds display not applicable |
| `skeleton_completeness` | enum | No | `full`, `partial`, or `none`; omitted means `not_recorded` |
| `body_mass_g` | measurement | No | Animal body mass, separate from skull mass; lives in `measurements` |

Condition records preservation/completeness, while pathology and trauma record separate observations. Natural abnormalities, age-related tooth loss, and developmental features do not lower condition by themselves. `not_recorded` is required unless the specimen was actually assessed; absence of a note must never be compiled as `no`, `complete`, or `none`.

### Acquisition and provenance

| Field | Type | Required for published | Meaning |
|---|---|---:|---|
| `acquisition_source` | enum | Yes | `roadkill`, `beach_washup`, `hunting`, `found_remains`, `captive`, `donation`, `purchase`, or `other`; omitted means `unknown` |
| `acquisition_date` | partial date | No | `YYYY`, `YYYY-MM`, or `YYYY-MM-DD` only |
| `acquisition_date_precision` | derived enum | — | Not stored: `year`, `month` or `day` from the date's format, `unknown` when the date is omitted |
| `location_label` | public string | No | Human-readable public locality |
| `country_code` | ISO 3166-1 alpha-2 | No | Initially usually `DK` |
| `latitude` | decimal | Conditional | WGS84, range -90 to 90; paired with longitude |
| `longitude` | decimal | Conditional | WGS84, range -180 to 180; paired with latitude |
| `coordinate_precision` | enum | Conditional | `exact` or `approximate`; required with coordinates; omitted means `unknown` |
| `coordinate_uncertainty_m` | non-negative number | No | Optional uncertainty radius |
| `coordinate_generalization` | enum | No | Why the published point is coarser than the recorded one: `threatened_species` (owner proposal P7). Only ingest writes it; it requires `approximate` coordinates with a radius of at least 10,000 m, and every page and map popup that shows the location says "Generalized to about 10 km to protect the species". Omitted means not generalized |
| `collector_credit` | public string | No | Person/source credit approved for display |
| `contributor_credit` | public string | Conditional | Required for `community` records and forbidden for `collection` records: the public credit name the contributor chose |
| `owner_credit` | public string | Yes | Current public owner/collection credit |
| `collection_history` | public string | No | Curated, non-sensitive provenance narrative |

Coordinates are published only from explicit reviewed fields. The compiler never extracts them from EXIF or guesses them from `location_label`.

### Preparation and publication history

The first eight fields live in an optional `preparation` object; an omitted object means nothing about preparation is recorded.

| Field | Type | Required | Meaning |
|---|---|---:|---|
| `defleshing_method` | enum array | No | `maceration`, `dermestid_beetles`, `burial`, `simmering`, `manual`, `natural`, `other`; omitted means `not_recorded` |
| `defleshing_duration_days` | measurement | No | Duration when recorded |
| `degreasing_agents` | enum array | No | `dish_soap`, `ammonia`, `acetone`, `other`, or `none` alone; omitted means `not_recorded` |
| `degreasing_duration_days` | measurement | No | Duration when recorded; compiles to `not_applicable` when agents are `none` |
| `whitening_method` | enum array | No | `hydrogen_peroxide`, `other`, or `none` alone; omitted means `not_recorded` |
| `hydrogen_peroxide_percent` | measurement | Conditional | Only when safely and reliably recorded and `hydrogen_peroxide` is a whitening method; compiles to `not_applicable` when recorded methods exclude it |
| `whitening_duration_hours` | measurement | No | Duration when recorded; compiles to `not_applicable` when whitening is `none` |
| `preparation_notes` | public string | No | Curated observations, not procedural safety advice |
| `photographed_on` | partial date | No | Capture date; precision derived from the format |
| `uploaded_on` | ISO date | Conditional | Public site record creation date after launch |

### Skull measurements and class profiles

All numeric values are non-negative decimal numbers in canonical units. A source file records a value in its `measurements` object as `{ "value": n, "status": "measured" | "approximate" }`; the flat field map gives each field an adjacent `_status` field. The compiler derives a specimen's `mammal`, `bird`, or fallback `other` profile from its linked taxon's canonical class rather than trusting a duplicate class field on the specimen.

| Field | Unit | Profiles | Meaning |
|---|---|---|---|
| `skull_mass_g` | g | All | Prepared skull/mandible configuration defined in methodology |
| `skull_length_mm` | mm | All | Approved total skull-length landmark pair |
| `cranium_width_mm` | mm | All | Approved cranium-width landmark pair |
| `mandible_length_mm` | mm | All | Approved maximum mandible-length landmark pair |
| `condylobasal_length_mm` | mm | Mammal | Anterior premaxilla to posterior occipital-condyle landmark pair |
| `skull_width_mm` | mm | Mammal | Approved maximum skull-width landmark pair |
| `skull_height_mm` | mm | Mammal | Approved skull-height landmark pair |
| `rostrum_width_mm` | mm | Mammal | Recorded transverse rostrum width |
| `postorbital_width_mm` | mm | Mammal | Minimum transverse width immediately posterior to the orbits |
| `interorbital_width_mm` | mm | Mammal, bird | Recorded minimum width between the orbits |
| `maxillary_tooth_row_length_mm` | mm | Mammal | Recorded upper-jaw tooth-row length |
| `mandibular_tooth_row_length_mm` | mm | Mammal | Recorded lower-jaw tooth-row length |
| `mandible_ramus_height_mm` | mm | Mammal | Straight-line ramus height |
| `mandible_body_height_mm` | mm | Mammal | Mandibular body height at the final molar |
| `maxillary_canine_length_mm` | mm | Mammal | Exposed/defined upper-canine measurement |
| `mandibular_canine_length_mm` | mm | Mammal | Exposed/defined lower-canine measurement |
| `cranium_height_mm` | mm | Bird | Approved vertical cranium-height record |
| `orbital_width_mm` | mm | Bird | Span across the outer tips of both postorbital processes |
| `bill_length_mm` | mm | Bird | Approved bill-length landmark pair |
| `bill_width_mm` | mm | Bird | Approved transverse bill-width record |
| `bill_height_mm` | mm | Bird | Approved vertical bill-height record |

Profile rules:

- `Mammalia` (including approved slugs `mammal`, `mammals`, or `mammalia`) resolves to `mammal`; `Aves` (including `bird`, `birds`, or `aves`) resolves to `bird`; every other class resolves to the conservative shared-field `other` profile until reviewed.
- An omitted applicable field compiles to `not_recorded`; an omitted field outside the profile compiles to `not_applicable`. A specimen whose taxon is missing compiles every omitted field to `not_recorded`, so only the broken link is reported.
- Recording a value for a field outside the resolved profile is a blocking diagnostic. This catches accidental mammal fields on birds, and bird fields on mammals.
- Mammal primary presentation uses maximum length/width/height, cranium width, maximum mandible length, and prepared mass. Bird primary presentation uses maximum length, bill length/width/height, cranium width/height, orbital width, maximum mandible length, and prepared mass. Less central applicable values remain progressively disclosed.
- `body_mass_g` remains biological context shared by all profiles and is not confused with prepared skull mass.

The illustrated reference below defines the landmarks used in each class.

### Rights, credit, and notes

| Field | Type | Required for published | Meaning |
|---|---|---:|---|
| `specimen_credit` | public string | Yes | Structured record/specimen credit; owner is displayed from `owner_credit` |
| `data_rights` | enum | Yes | `all_rights_reserved` for collection records; `contributor_licence_v1` for community records (the contributor keeps copyright and grants a non-exclusive display licence) |
| `media_credit` | public string | Yes | Default photographer name, overridable per asset later; UI prefixes it with `Photo:` |
| `media_rights` | enum | Yes | Same rule as `data_rights` |
| `public_notes` | public string | No | Reviewed facts suitable for publication |
| `source_references` | citation-key array | No | Structured references for record-specific claims |

No field named simply `notes` is allowed in a public record because it encourages accidental export of private working commentary. Private notes, contributor email addresses and submission manifests remain outside every Git repository.

### Omitted fields

| Omitted field | Compiles to |
|---|---|
| `taxonomic_status` | `not_checked` |
| `identification_confidence` | `unassessed` |
| `is_type_or_reference_specimen` | `false` |
| `condition`, `sex`, `age_class`, `pathology_status`, `trauma_status`, `skeleton_completeness` | `not_recorded` |
| `acquisition_source` | `unknown` |
| `coordinate_precision` | `unknown` (with coordinates, this is a blocking diagnostic) |
| A date | Empty, precision `unknown` |
| `defleshing_method`, `degreasing_agents`, `whitening_method` | `["not_recorded"]` |
| A preparation duration or peroxide percentage | `not_recorded`, or `not_applicable` when the methods rule it out (see the preparation table) |
| A measurement | `not_recorded` inside the profile, `not_applicable` outside it |
| Any optional text, number or list | Null or an empty list |

## 7. Conceptual domain types

The concrete TypeScript types in `src/domain/content/types.ts` express, without weakening, these shapes:

```ts
type PublicationStatus = "draft" | "review" | "published" | "archived";

type MeasurementProfile = "mammal" | "bird" | "other";

type Measurement =
  | { status: "measured"; value: number; unit: "mm" | "g" | "days" | "hours" | "percent" }
  | { status: "approximate"; value: number; unit: "mm" | "g" | "days" | "hours" | "percent" }
  | { status: "not_recorded"; value: null; unit: string }
  | { status: "not_applicable"; value: null; unit: string };

type PartialDate =
  | { value: `${number}`; precision: "year" }
  | { value: `${number}-${number}`; precision: "month" }
  | { value: `${number}-${number}-${number}`; precision: "day" }
  | { value: null; precision: "unknown" };

interface TaxonRecord {
  taxonId: string;
  slug: string;
  scientificName: string;
  rank: "subspecies" | "species" | "genus";
  identificationQualifier: "confirmed" | "probable" | "uncertain" | "sp";
  names: { english: string | null; danish: string | null; aliases: string[] };
  hierarchy: TaxonomicHierarchy;
  defaultSpecimenId: string;
  publicationStatus: PublicationStatus;
}

interface Specimen {
  specimenId: string;
  taxonId: string;
  recordSource: "collection" | "community";
  submissionId: string | null;
  identification: {
    confidence: "high" | "medium" | "low" | "unassessed";
    identifiedBy: "curator" | "contributor";
  };
  contributorCredit: string | null;
  condition: "excellent" | "good" | "fair" | "poor" | "fragmentary" | "not_recorded";
  pathology: { status: "yes" | "no" | "not_recorded"; description: string | null };
  trauma: { status: "yes" | "no" | "not_recorded"; description: string | null };
  missingTeethCount: number | null;
  skeletonCompleteness: "full" | "partial" | "none" | "not_recorded";
  measurements: Record<MeasurementKey, Measurement>;
  location: SpecimenLocation;
  preparation: PreparationRecord;
  rights: RightsRecord;
  publicationStatus: PublicationStatus;
}

interface MediaAsset {
  specimenId: string;
  view: CanonicalView;
  width: number;
  height: number;
  subjectBounds: { x: number; y: number; width: number; height: number };
  hitPath?: string; // normalized alpha-derived SVG path for Home hit testing
  orientation: "left" | "right" | null;
  comparisonCalibration: ComparisonViewCalibration | null;
  alt: string;
  credit: string;
  rights: "all_rights_reserved" | "contributor_licence_v1";
  quality: "standard" | "non_standard";
  cutoutSource: "curator" | "contributor" | "automatic";
  cutoutMethod: string | null; // method@version for automatic cut-outs
  publicPath: string;
}

interface ComparisonReferenceRecord {
  referenceId: string;
  label: string;
  isDefault: boolean;
  aliases: string[];
  note: string;
  measurementProfile: MeasurementProfile;
  measurements: Record<ComparisonMeasurementKey, Measurement>;
  media: {
    width: number;
    height: number;
    subjectBounds: { x: number; y: number; width: number; height: number };
    orientation: "left" | "right";
    comparisonCalibration: ComparisonViewCalibration;
    alt: string;
    credit: string;
    rights: "all_rights_reserved";
    publicPath: string;
  };
}
```

Public route models may format these types, but must not collapse their distinctions.

## 8. Missing, approximate, and non-applicable values

Legacy import semantics:

| Source token | Canonical meaning | Display behavior |
|---|---|---|
| empty or `X` | `not_recorded` | “Not recorded” inside a populated group |
| `N/A` | `not_applicable` | “Not applicable” |
| numeric value | `measured` | Formatted with canonical unit |
| explicit approximate numeric syntax approved by schema | `approximate` | Approximation marker plus value |

Rules:

- Missing values never become zero, `false`, or 1 January.
- Unknown records are excluded only while a corresponding numeric filter is active.
- A wholly empty optional section may be hidden; an unknown field inside a meaningful group remains visible.
- Approximation is data, not visual styling alone; assistive text must expose it.
- `not_applicable` is validated against the linked taxon's measurement profile; it is not a generic synonym for blank.
- “Unknown” and “not recorded” can differ in controlled vocabularies when the distinction is scientifically useful, but must not proliferate inconsistently.
- In per-record sources a missing value is stated only by omission (section 3); the compiled records keep the explicit tokens above.

## 9. Partial dates

- Accept only `YYYY`, `YYYY-MM`, or `YYYY-MM-DD` with real calendar validation.
- Store the literal partial value and precision; do not convert to a fabricated full date.
- Display locale-neutral public text such as “2024,” “August 2024,” or “12 August 2024.”
- Sorting uses the lowest possible instant only as an internal deterministic key and never implies that fabricated date publicly.
- Date ranges require an explicit later schema rather than overloading one partial date.

## 10. Taxonomy and names

- `scientific_name` is the curator's display identification after review.
- `taxon_rank`, `identification_qualifier`, each specimen's identification confidence, and external match status remain independent.
- A record such as *Larus* sp. has rank `genus` and qualifier `sp`; it is not rendered as a confirmed species.
- A record identified only to family (schema 8, owner decision OD3) has rank `family`, qualifier `indet`, a `scientific_name` equal to its family name, no genus fields, and the reserved slug `{family_slug}-indet`, so each family has at most one. It is written "Laridae, genus undetermined" in roman type, because names above genus are not italicized. Its lineage ends at the family: the drawer, the no-JavaScript list and the family rank page list it directly under the family, and no genus node includes it. The curator later moves its specimens to a genus or species taxon (plan Gate 9).
- Common names are curated display terms. Search aliases can include historic names, alternate spellings, and language variants but are not all displayed as accepted names.
- Danish diacritics are preserved. A normalized search field may additionally match ASCII input.
- Taxonomy refresh records evidence; a human accepts any scientific-name or hierarchy change. A snapshot is `schema_version` 1 (GBIF's deprecated v1 match) or 2 (`/v2/species/match`). Version 2 also stores the query's rank, kingdom and class hints, a synonym's `accepted_usage_key` and `accepted_canonical_name`, and `iucn_category`. Both share the `match` fields the compiler compares; a family match has an empty genus and species.

### Generated catalog-search projection

`pnpm content:build` projects published canonical records into a versioned artifact; it never accepts search-only source rows.

- `rank` documents contain the canonical class/order/family/genus name, slug, descendant taxon IDs, stable rank URL, and a deterministic published representative lateral image when one exists.
- `taxon` documents contain curated English/scientific/Danish display values, taxon ID, aliases/previous slugs, hierarchy text, stable taxon URL, default lateral asset, and reviewed profile text only when such prose exists.
- `specimen` documents contain the immutable specimen ID, linked taxon names/aliases/hierarchy, exact nested URL, and that specimen's canonical lateral asset.
- Matching-only values use NFKD/diacritic, case, punctuation, and whitespace normalization. Display labels and URLs remain untouched.
- Draft/archived taxa, specimens, and profiles are absent. The artifact cannot assign identity, change taxonomy, or make a record publishable.
- `.generated/search-documents.json` and `public/generated/catalog-search-v1.json` are ignored replaceable copies of the same deterministic document set. They are validated by schema/version at load and never hand-edited.

## 11. Editorial profiles and citations

One optional profile file is keyed by taxon ID, for example `content/profiles/TAX-0001.mdx`.

Expected frontmatter:

```yaml
taxon_id: TAX-0001
review_status: draft
last_reviewed: 2026-08-12
summary: Concise internal profile state or reviewed page description.
citations: []
```

A reviewed profile replaces the empty citation list with entries such as:

```yaml
citations:
  - key: example-reference
    title: Example title
    authors: Example author
    year: 2026
    url: https://example.org/reference
    accessed: 2026-08-12
```

Expected sections:

- overview;
- skull identification;
- comparison notes where supported; and
- references.

Rules:

- Profiles are optional. A published taxon and specimen do not require an editorial profile.
- A `draft` profile retains the four canonical headings but may have empty sections and an empty citation list; it is compiled for authoring checks and omitted from the public page.
- Only `reviewed` profiles may render publicly. They require at least one citation; their Overview, Skull identification, and Comparison notes sections must be non-empty, useful, and supported where claims require it.
- Species-level external facts require citations near the claim.
- Specimen observations are labelled as observations and remain in structured/public specimen fields where filterable.
- MDX components are allowlisted; arbitrary scripts and raw HTML are forbidden.
- References use stable primary/authoritative sources where possible and include access dates for web sources.
- Missing profile prose must not block or add placeholder copy to a valid specimen display.

## 12. Guide content

Guide MDX uses explicit title, slug, summary, review date, safety-review status, and citations. Preparation guidance must distinguish documented personal/community practice from established safety guidance. Chemical concentrations, animal handling, disease, legal collection rules, and disposal claims require current authoritative review before publication. The owner-authorized `/guides/skull-preparation` implementation now uses `content/guides/skull-preparation.mdx` and the restricted compiler described in [skull_preparation_guide.md](skull_preparation_guide.md). `review_status: reviewed` and `safety_review: source-checked` record editorial source checking, not independent professional certification. Literal Figure/Aside/Details/Disclosure components, optional Details media attributes, internal Subheading blocks, stable explicit heading and disclosure IDs, flat lists, tables, claim-level `[cite:key]` markers, and descriptive media links in the form `[label](asset:asset-id)` compile to typed blocks without executing MDX. Details thumbnails render in a compact left gutter beside (rather than inside) their native summary, outside the case divider lines, so the image control is not nested in the disclosure control. Disclosures can contain non-nested callouts/details but not another disclosure or authored heading. Unresolved/unused/duplicate citations, bad workflow targets, duplicate anchors, malformed tables, undeclared/unused media, and unsupported executable syntax fail the build. Undated guide citations use a null year and render `n.d.`; existing taxon-profile requirements are unchanged.

Preparation media lives in `content/guides/preparation-media.json`: eighteen stable editorial IDs with paths, alt text, captions, credits, rights, and `owner-photograph`/`ai-illustration` provenance. `pnpm media:process:preparation` processes the maintenance source map into full-aspect-ratio sRGB WebPs under `public/media/preparation/` (1000–1600 px longest edge, maximum 750 kB each, no EXIF/GPS/ICC/IPTC/XMP), trying deterministic size/quality fallbacks for large photographic sources. Content/media checks validate public files and declaration/use parity; normal builds never read the ignored `agent_context/preparation_page/` masters. The generated guide is `.generated/preparation-guide-v1.json`. Condition-table media tokens, descriptive links and Details thumbnails use the same declarations and share a native body-level lightbox with focus restoration. Without JavaScript they remain direct WebP links. No collection ID, measurement, or specimen preparation field is changed.

### Measurement methodology reference

- `content/methodology/measurement-definitions.csv` is the canonical 21-row definition source for `/methodology`, with the exact ordered headers `Number`, `Measurement`, and `Exact landmarks / method`.
- `content/methodology/measurement-reference.json` owns five stable diagram IDs, public media declarations, original canvas dimensions, one non-destructive in-bounds presentation viewport per diagram, and 24 independently addressable SVG occurrences. Definition numbers are unique; occurrences may repeat a number across distinct views.
- Mammal build validation requires definitions 1–21 exactly once, at least one occurrence for every definition, one definition for every occurrence, unique per-view numbers, non-zero in-bounds geometry and viewports, explicit credit/rights, and five declared WebP derivatives. Source verification additionally covers the owner-corrected lateral and mandible dashed guides.
- `bird-measurement-definitions.csv` and `bird-measurement-reference.json` in the same directory own the nine numbered bird methods and 12 occurrences on SPEC-0004. Compilation resolves each view from the specimen’s media, checks the native dimensions and rights, and enforces the same geometry and definition checks with numbers 1–9. The three JPEGs in ignored `agent_context/measurement_page/annotated/` supply the positions. Dorsal numbers 1–6 are retained. Lateral 3, 4 and 5 become 7, 8 and 9. The separate mandible’s 1 becomes 9. Coordinates refer to the public WebPs, especially for the differently framed lateral view.
- Keep the annotated mammal label coordinates for source verification. The board computes the midpoint of each mammal `line` for display, including transverse widths. Birds retain the declared labels and optional `label_leader` segments. Store caliper landmark guides in `extensions`. Standalone submission diagrams draw the dimension and its own or shared landmark guides.
- The bird methods describe exposed bone and the caliper directions in those illustrations. Orbital width (5) spans the paired postorbital tips. Cranium width (6) is the posterior breadth at ear level. Mandible length (9) uses the axial projection in the supplied views. Comparison image calibration uses a separate landmark span. Method references are [Lebedel, M1–M8 and M20tot](https://www.oniris-nantes.fr/fileadmin/Etude/CAC/numero8/Lebe__del_C_C8.pdf#page=24) and [Mourer-Chauviré et al., Table 6](https://pdfs.semanticscholar.org/e7c8/a4fd0e934d7afa5b831640c7aa6b966058f0.pdf#page=24).
- This reference model defines terminology and illustrated landmarks; it does not add or migrate specimen measurement values and never changes the specimen-record profile contract.
- The profile-specific specimen guide remains the concise index of stored fields. A shared label does not by itself prove that a legacy stored value followed every more detailed landmark shown on `/methodology`; value-level reconciliation remains part of the audited migration when source evidence requires it.
- Source-only parentheticals have been removed from the published definition descriptions; any future source attribution remains owner-provided context until it is promoted to a reviewed citation record. Do not invent URLs, authors, or stronger protocol claims without reviewed sources.
- Raw and annotated source PNGs remain ignored under `agent_context/measurement_page/`. Only unannotated processed derivatives are public; the annotated images are positional evidence and must never be displayed or committed as production media.

## 13. Media contract

### Canonical views

| Token | Description |
|---|---|
| `lateral` | True side view; required publication hero |
| `oblique` | Lateral-frontal three-quarter view |
| `frontal` | Centered front view |
| `dorsal` | Top view of cranium |
| `ventral` | Underside/palatal view |
| `mandible-dorsal` | Dorsal/occlusal view of mandibles |

### File naming and processing

- Staging input: `{specimen-id}__{view}.png` using ASCII lower-case tokens.
- Master: `{specimen-id}__{view}.webp`, written to ignored `.staging/photos/outgoing/{specimen-id}/` and published to the photo host ([ADR 0021](decisions/0021-specimen-photos-on-a-free-static-host.md)) as `specimens/{specimen-id}/{view}-{hash}/{width}.webp` (the hash covers the master's SHA-256 and the variant settings), with WebP variants 320, 480, 640, 800, 1,024 and 1,600 px wide (quality 85) below the master's width. A published folder never changes; a replaced photo gets a new folder.
- `content/media-files/{specimen-id}.json` (schema version 1, `src/domain/content/photoFiles.ts`) records what was published: the host `origin`, and per view the folder, master width, height, bytes and SHA-256, subject bounds, normalized hit path, duplicate fingerprint with its settings, and each variant's width, height, bytes and SHA-256. Only `pnpm media:publish` (or ingest, through the same library) writes it; the build reads it instead of image files. A declared view without a record, a record without a declaration, variants that are not exactly the fixed widths below the master's, or a committed WebP under `public/media/specimens/` fail validation.
- A schema-version-4 specimen media declaration records an explicit `left`/`right` orientation for the lateral asset and optional reviewed comparison calibration per asset. Other views have no lateral orientation value. Runtime heuristics must not guess direction or calibration.
- Each asset records `cutout_source`: `curator`, `contributor`, or `automatic`. An automatic cut-out also records `cutout_method` as `method@version`; other sources must not. `quality: "non_standard"` marks a photo the curator accepted outside the photo guide; omitted quality is `standard`. Asset credit and rights come from the specimen record's `media_credit` and `media_rights`.
- No common names, scientific names, spaces, Danish letters, or mutable slugs in filenames.
- The processing command converts to sRGB, normalizes orientation, strips metadata, and writes a maximum 3200 px transparent WebP at quality 90/alpha 100. Publication validates transparency, transparent corners, sRGB, stripped metadata and dimensions on that master before upload, and records its subject bounds.
- For the current SPEC-0007 ventral WebP only, bounds use alpha above 50 instead of 8 to ignore faint residue along the right and lower margins. The 885 × 1,800 px frame starts at (1,131, 149). The catalog, gallery and reviewed height-based comparison share it. Recheck this exception if the derivative changes.
- Lateral is mandatory. Missing optional views generate authoring warnings; unexpected view tokens are errors.
- Every asset resolves to a specimen and has alt text, credit, rights, dimensions, and deterministic sort order.

Mammal methodology reference derivatives use stable diagram IDs under `public/media/methodology/`. They preserve the registered source aspect ratio, transparency, and sRGB pixels; strip EXIF/IPTC/XMP; stay within the 1200–3200 px longest-edge contract and 5 MB per-file budget; and are validated against the canonical methodology declaration. Their coordinate system remains the original raw/annotated canvas rather than the smaller public pixel dimensions; the declared presentation viewport crops only layout-time empty canvas and never rewrites the derivative.

Home editorial derivatives use stable IDs and declared paths under `public/media/home/`. The 3D models thumbnail uses an annotated wide render and a magnified render of the actual European hare scan. Its composite PNG master stays in ignored maintenance context. The catalog thumbnail captures the published catalog. The measurements thumbnail pairs the published dorsal mammal and lateral bird diagrams. The Contribute thumbnail is a generated editorial illustration of photo, record and review steps. The owner-authorized Home thumbnail sources remain ignored staging input; `pnpm media:process:home` accepts the reviewed JPEG/PNG sources, normalizes orientation, converts to sRGB, fits each image inside a 1200 px longest edge without stretching or cropping, and strips EXIF/GPS/ICC/IPTC/XMP. Normal content and media validation checks all declared derivatives and generates the typed Home manifest; the browser never reads the source files or `agent_context`.

Phase 3.2 corrected the committed lateral/oblique pixels for SPEC-0003, SPEC-0013, and SPEC-0018 by rebuilding exactly those six changed derivatives from the already right-facing clean masters through the 104-entry staging map and ordinary processor. No display-time filename/flip exception or manual WebP edit was introduced. The regenerated manifest recomputes subject bounds, so galleries, cards, suggestions, and comparisons share the corrected framing wherever each canonical asset is used.

Alt text describes the useful view and visible specimen condition without repeating the nearby name mechanically. Decorative duplicates use empty alt only when the same information is already adjacent and the image adds no independent function.

### Comparison references and calibrated eligibility

- Comparison references have stable ASCII IDs, declaration filenames that match those IDs, and public paths derived from those IDs under `public/media/references/`.
- Exactly one reference has `is_default = true`. Phase 2.2 uses `adult-human-skull` as that default.
- The adult-human reference stores fixed approximate values: maximum length 182 mm, maximum width 124 mm, height 133 mm, prepared mass 800 g, cranium width 138 mm, and maximum mandible length 117 mm. Its note explicitly says these are representative approximate dimensions, not a universal human average.
- Reference declaration schema version 3 records `measurement_profile` and a reviewed lateral comparison calibration. It requires that profile's complete comparison suite—six mammal, nine bird, or four shared fallback measurements—plus explicit lateral orientation, alt text, credit, rights, and a validated transparent WebP with compiled subject bounds. Fields outside the profile compile to `not_applicable`.
- Every published specimen may be an eligible comparison subject when it has a validated lateral asset, explicit orientation, reviewed calibration, and a positive measured or explicitly approximate maximum skull length. Eligibility is not restricted to a taxon's default specimen.
- Reference records sort before specimen records in the scoped comparison selector; the current specimen is excluded. That selector matches its eligible reference/specimen labels, names, aliases, and IDs within its own route-specific record set rather than querying the global catalog index.
- Calibrated rendering divides each reviewed pixel span by its linked physical measurement, then applies one shared world-pixels-per-millimetre factor to the complete image canvas. Lateral uses maximum skull length and reviewed subject-bound width; dorsal/ventral use maximum skull length and reviewed subject-bound height; frontal uses maximum skull width for mammals or cranium width for birds/fallback; mandible dorsal uses a normalized diagonal landmark span and maximum mandible length. Oblique has no comparison calibration. Source aspect ratio and all anatomical endpoints remain intact.
- Approximate reference measurements retain `status = approximate` in the compiled record and display approximation markers. Ratios and differences are derived values, never source measurements.
- `note` belongs to each comparison record and renders only while that record is selected; specimen records do not inherit the adult-human wording. The difference-level approximation explanation renders only when at least one available displayed difference has an approximate source status.

Comparison difference matrices:

| Pair | Rows |
|---|---|
| Mammal ↔ mammal | Maximum length, maximum width, maximum height, cranium width, maximum mandible length, prepared skull mass |
| Bird ↔ bird | Maximum length, bill length, bill width, bill height, cranium width, cranium height, orbital width, maximum mandible length, prepared skull mass |
| Bird ↔ mammal | Maximum length; orbital width ↔ maximum width; cranium height ↔ skull height; cranium width; maximum mandible length; prepared skull mass |
| Any pair involving `other` | The four shared fields only |

Bird/mammal width and height compare different named landmarks for a practical descriptive contrast. The UI states that limitation; the mapping must never be described as homologous or silently relabelled as the same anatomical measurement.

## 14. Public location policy

The owner approved exact public coordinates when known. Therefore:

- `exact` means the entered point represents the known collection location at the recorded precision;
- `approximate` means the source itself is uncertain/generalized and must be visibly labelled;
- `unknown` means no point is generated;
- precision is never downgraded silently as privacy theatre, and never upgraded through geocoding;
- a submitted map pin is published where the person placed it, and the chosen precision is the uncertainty radius around it; the form says so before submission and never moves the pin (owner decision Q2, 2026-12-02, in the [submission plan](plans/specimen-submission-system.md) section 16);
- a community specimen of a threatened species (IUCN VU, EN or CR, as GBIF reports it to the server) is published at the centre of a grid cell about 11 km across, with a radius of at least 10 km and `coordinate_generalization: threatened_species`, which is shown wherever the location is (owner proposal P7). This is the one deliberate downgrade, and it is always labelled; the owner's own specimens keep their recorded point. Contributor requests may later need a similar explicit exception; and
- locality text and coordinate display are reviewed together for accidental private-address disclosure.

## 15. Validation rules

### All records

- Each file parses, matches its filename to its ID, and satisfies the source schema, including the omission rules.
- IDs, enum values, booleans, numbers, units, and dates parse without coercive guessing.
- No duplicate IDs or public slugs.
- Paired fields are complete (name/slug, latitude/longitude, date/precision).
- Public text contains no forbidden control characters, formulas, or private-field markers.

### Published taxa

- Valid stable slug, scientific identification, rank/qualifier, hierarchy, and reviewed publication state. Family-level taxa follow the rules in section 10.
- Exactly one linked published default specimen.
- No duplicate accepted rank path caused by inconsistent spelling.
- Required profile/citation warnings are distinguished from blocking record errors.

### Published specimens

- Linked published taxon exists.
- Lateral media exists and all media passes validation.
- Rights and credits are explicit.
- Coordinates and precision agree; numbers are in range.
- Measurements are finite, non-negative, and use canonical semantics.
- Class-profile applicability and each measurement's value/status pairing agree.
- `pathology_status = yes` and `trauma_status = yes` each require a public description; `no` or `not_recorded` forbid a description so status and prose cannot contradict.
- A `community` record requires a valid `submission_id`, a `contributor_credit` and `contributor_licence_v1` for data and media. A `collection` record has no contributor credit and keeps `all_rights_reserved`. A submission ID is unique across records.
- Notes and provenance fields are marked public-safe.

### Cross-record

- Every published default points back to the same taxon.
- Repeated class/order/family/genus name, slug, and parent relationships are consistent across all canonical taxon rows.
- A published specimen cannot link to a draft/archived taxon.
- Previous slugs do not collide with current or previous slugs.
- Media names contain only linked specimen IDs and canonical views.
- Every lateral specimen asset has explicit orientation; all non-lateral specimen assets have `orientation = null` in compiled output.
- Every published lateral asset and comparison reference has reviewed calibration; each optional calibrated view uses its view/profile-specific measurement, and every mandible calibration uses distinct normalized diagonal landmark endpoints.
- Exactly one valid comparison reference is default and every declared reference asset passes the media contract.
- Generated search URLs and map URLs resolve to generated routes.

Errors include the source, row/key, field, invalid value, rule, and suggested correction. Warnings never replace a failure when publication integrity is at risk.

## 16. Phase 2 representative curation record

The vertical slice intentionally established identities and semantics without turning a legacy row position or filename into general import behavior:

| Evidence | Curated result | Reason |
|---|---|---|
| staging species `Nyctereutes procyonoides`, row `ID = 1` | `TAX-0001`, slug `raccoon-dog`, and physical `SPEC-0001` | Stable local identities were explicitly assigned; neither comes from a mutable name or row number |
| `01/11/2025` plus separate month/year columns | `2025-11`, precision `month` | The legacy sheet frequently uses day `01` as a placeholder; no exact day was asserted |
| coordinates plus `location_uncertainty_meters = 25000` | source point retained, precision `approximate`, 25,000 m uncertainty | Precision is source evidence, not inferred from the number of decimals |
| locality phrase `ved vadehavet` in the private narrative | public label `Wadden Sea region, Denmark` | Only the non-identifying locality fact was curated; personal names and anecdotal detail stayed outside Git |
| `Source = Shot` | `acquisition_source = hunting` | Canonical controlled vocabulary preserves the event meaning |
| sex/body mass `X`; whitening product diluted with water | explicit `not_recorded` states | Missing values are not zero; the product label is not misreported as the final peroxide concentration |
| age `4` | `age_class = adult`; legacy stage number not displayed as evidence | The source supports the broad class, while the owner's review requires a separately documented age-estimation method rather than an unexplained internal stage |
| owner review of overall preservation | `condition = good`; no public condition description recorded | The five-level preservation scale remains public while private identification notes stay outside canonical data |
| no reviewed staging values for pathology, trauma, teeth completeness, or retained skeleton | explicit `not_recorded` states | Missing observations are not inferred as negative or complete |

The user-provided context establishes private ownership and original photography for this selected slice. Canonical `owner_credit`, `specimen_credit`, and `media_credit` store `Rasmus`; the page renders `Owner: Rasmus`, `Photo: Rasmus`, and the global `© 2026 Rasmus. All rights reserved.` footer. Collection data and media remain reserved under `RIGHTS.md` even though the earlier large rights panel is no longer displayed.

Phase 2.2 adds only a separate visual comparison reference; it does not identify a second collection specimen. Its ignored PNG source was processed through the reference-media command, and the committed declaration/derivative preserve explicit approximate-measurement, credit, rights, orientation, bounds, and metadata-stripping semantics.

### Phase 3 class-aware schema decision

The supplied `specimens_birds_measurements_raw.csv` demonstrated that mammal-only columns do not describe bird skulls adequately. Phase 3 therefore incorporated its nine requested bird fields into the one canonical specimen schema and added the missing mammal rostrum/maxillary-tooth-row fields seen in the broader export. Phase 3.0 did not copy any raw row value into public records. The raccoon-dog row explicitly marks bird-only fields `not_applicable` and retains unrecorded applicable mammal fields as `not_recorded`.

### Phase 3.1 review-slice migration

Phase 3.1 deliberately normalized a bounded subset of the same ignored exports after matching them to the owner's cleaned image sets. The result is 15 published taxon identities (13 species-level and two explicit genus-level `sp.` records) linked to 18 published specimens and 104 validated media assets. This is an auditable review expansion, not a declaration that all source rows are complete.

- The accepted `TAX-0002`–`TAX-0015` and `SPEC-0002`–`SPEC-0018` IDs participate in public URLs and were preserved through Phase 6.
- `Gavia` and `Larus` are canonical genus names; the separate qualifier renders them as *Gavia* sp. and *Larus* sp. without changing the external taxonomy match.
- Applicable values copied from a source measurement remain `measured`. Blank applicable fields remain `not_recorded`; out-of-profile fields are `not_applicable`.
- Ambiguous body-mass units and numeric tooth counts were initially deferred. Phase 6 later incorporated the owner's explicit gram conversions and modeled the tooth values as exact missing-tooth counts.
- Explicit coordinates were retained with their supplied uncertainty semantics; no locality or EXIF geocoding occurred.
- All accepted rows use the repository's reserved rights value and the supplied owner/photographer credit; Phase 6 re-audited those decisions.
- Four published records legitimately lack an optional frontal view. The compiler reports them as warnings while lateral media remains blocking.

The complete accepted/blocked record matrix and transformation rationale are in [phase_3_1_migration_audit.md](phase_3_1_migration_audit.md).

## 17. Phase 6 migration result

Phase 6 reconciled all 22 raw taxon rows, 52 raw specimen rows, 12 bird-measurement rows, and 104 reviewed source PNGs. The release retains 15 published taxa and 18 published specimens, defers 31 specimen rows lacking reviewed media, and rejects three explicitly unsupported/not-retained rows. No new public ID or URL was assigned.

The canonical sheet then included the validated `species_name + specimen_id_raw` review crosswalk from ADR 0006; schema version 8 keeps it as optional per-record fields. A new physical specimen receives the next unused collection-wide `SPEC-####` only when it passes review. Dates, names, weights, or file order never determine that ID.

The accepted proposal preserves numeric missing-tooth counts, two owner-confirmed body masses in grams, the owner-classified `SPEC-0014` trauma observation, corrected skull measurements, class applicability, preparation data, locations, rights, and credits. See [phase_6_migration_audit.md](phase_6_migration_audit.md) for exact source fingerprints and dispositions. Raw exports and masters remain ignored evidence, not production inputs.

## 18. Change management

- Adding an optional field requires schema, type, documentation, tests, and rendering-state review.
- Renaming/removing a field requires a versioned migration.
- ID/URL semantics, licensing, location policy, or source-of-truth changes require an ADR.
- Controlled vocabulary changes must define how existing values migrate.
- Source key order follows the schema and the canonical serializer. The flat field order in `schemas.ts` is the spreadsheet-export column order and stays stable for readable reviews.
- Any executable schema divergence from this approved contract must update this document and `AGENTS.md` where agents need the new rule.

## 19. Model declarations (schema 2)

`content/models/{modelId}.json` declares one active model revision and an immutable `modelId`. `taxonId` references a published taxon. `specimenId` is null while the exact record is pending. A populated `specimenId` must reference a published specimen of that taxon and may belong to only one active model. A `SPEC-####` model ID matches its linked specimen for existing specimen-keyed declarations. An independent `MODEL-####` ID stays in place after linkage, including in `/models/{modelId}/{revision}/` asset paths.

Optional model `field` stores the same-origin transparent WebP paths `still` and `motion` and their SHA-256 values `stillHash` and `motionHash`. The build verifies identity, dimensions, transparency, size, hashes and stripped metadata. The 1000 × 580 still matches frame zero of the 8 × 9 sheet of 320 × 186 views. The 72 frames cover one full turn in 5° steps. The optional `sweeps` list holds the SHA-256 digests of four AVIF sheets: negative yaw near and far from the poster, then positive yaw near and far. Each `{modelId}-sweep-{0–3}.avif` holds 61 transparent 256 × 148 frames in 0.5° steps on an 8 × 8 grid, covering 30°. Neighbouring sheets on one side repeat the frame at 30°. Generate all views from the packaged mesh with `pnpm models:turntable --field` (ADR 0014).

A declaration contains publication status, source SHA-256, title, description, credit, rights, a validated rendered WebP poster, the entry file, a resource inventory with MIME, bytes and SHA-256, required glTF extensions, and orientation/calibration settings. This separate schema leaves the specimen record, photo and comparison contracts intact. Optional `statistics` records public GLB inspection facts such as triangle, vertex, and texture dimensions. `pnpm models:prepare` extracts these facts alongside the hash-checked package. A nullable `captureImageCount` is curated only when documented for the source. Model Info exposes these facts before the model download. Optional `turntable` declares the card-preview sheet at `/media/models/{modelId}-turntable.webp`: `frames` (12–72), `columns`, `rows`, `frameWidth`, `frameHeight`, `bytes` and `sha256`. Frames fill the grid row by row and frame 0 is the poster's pose. Builds verify the WebP dimensions, byte count, hash and stripped metadata. Only `pnpm models:turntable` writes the poster, sheet and field together (ADR 0014). Optional `articulation` declares a model with separate parts: `skullNode` and `mandibleNode` (distinct glTF node indices), `hinge` (the two jaw joint centres in source scene-root space, distinct: the mandibular condyles in mammals and the quadrates' condyles in birds), `maxOpenDegrees` (5–80), and a provenance `note` (ADR 0015).

Every resource path is relative and traversal-free. The entry must exist in a unique resource inventory. Individual files must fit the free 25 MiB limit. A published declaration requires a live-verified HTTPS origin and inventory fingerprint. `content/model-assets.json` retains published resource paths for production and preview rollback. Normal builds validate declarations, posters, and collection relationships offline and emit `.generated/models-v2.json` with eligible models only. The local inspector can open a draft before its first poster is prepared. The catalog, gallery, and dedicated viewer serve the small prepared model WebP directly. This allows a replacement render at its stable path to revalidate independently of the Next.js image optimizer.

The source hash identifies the untouched archival GLB; each resource hash identifies its publication-safe package bytes. The pilot's `-web1` revision removes embedded JPEG metadata without changing decoded image pixels or any non-image buffer view. Those invariants are checked during preparation and recorded in ignored inspection evidence. KTX2 is a recognized experimental declaration extension, but publication requires a CSP-compatible Basis transcoder and is currently rejected; do not confuse format recognition with tested runtime support.

The new calibration root sits above imported glTF transforms. Coordinates are right-handed/Y-up; anterior is +X after reviewed orientation. Store a unit quaternion, translation, and two reference endpoints in source scene-root space after glTF transforms. The reference key is `skullLength`; its value remains solely in the canonical specimen measurement. The compiler derives uniform metres/source-unit as `(reference_mm / 1000) / source_landmark_distance`. Rebuilding after a reference edit recomputes scale. Coincident endpoints, invalid rotations, missing positive reference values, and unsafe origins fail validation. Unverified calibration remains explicit rather than being inferred from bounding boxes or filenames.

The hare and marten use manually selected skull-length reference landmarks for the recorded 98 mm and 82 mm lengths. Calibration confidence describes the reference measurement. Unlinked scans have unverified scale and pending specimen facts.

Optional `orientationReference` stores three non-collinear source scene-root midline points and a note. Validation checks that the declared quaternion aligns them to the XY plane within a relative tolerance. They document the viewing frame independently of the two scale endpoints. The camera centres its lateral Z coordinate on the reviewed plane. `models:apply-calibration` preserves the evidence unless an explicit replacement or null is supplied.

Catalog `SpecimenCardRecord.model` is an optional server-derived ID, href, poster, and nullable `turntable` media (hash-versioned sheet URL and grid layout). The Species 3D mode uses an exact specimen that satisfies all filters and search. The dedicated 3D catalog also includes independent models. Missing specimen data displays “Not recorded” and only confirmed specimen records can supply Compare actions or gallery entries.

## 20. Specimen submissions (payload schema 1)

The [specimen submission plan](plans/specimen-submission-system.md) adds one way to create records for the owner and contributors alike. Its pure domain lives in `src/domain/submissions/`; the shared answer criteria live in `src/domain/vocabulary/`. Nothing in this section changes the record schemas above: a submission becomes ordinary schema-8 files.

### Submission ID, payload and proposal

- **Submission ID:** `SUB-` plus ten Crockford base-32 characters (50 random bits), for example `SUB-7K3Q9XM2A4`. It names a submission in links, the review repository and the published record's `submission_id`; it grants no access by itself. Typed IDs are normalized for case and the look-alikes I, L and O.
- **Payload** (`submissionPayloadSchema`, schema version 1): what the form saves. `answers` hold the person's answers in the form's own terms (a measurement method rather than a status, a precision stop rather than an uncertainty radius). Every answer is optional in the schema, so drafts parse; completeness is decided by the field registry and the rules. The payload also carries the submission ID, revision, mode (`hosted` or `package`), date, the ruleset identifier, the accepted terms version, acknowledged warnings and, in hosted mode only, `contact` (email and a private note).
- **Proposal** (`proposalSchema`): the payload without `contact`, plus the curator's `review` block: record source, an optional taxon override, confirmed identification, reference status, non-standard views, the new taxon's slug and names, automatic cut-out methods, and `iucn_category`, the Red List category GBIF gave the server (null when GBIF lists none). The server's GBIF check also replaces a browser's GBIF match that differs from GBIF's own answer, through the taxon override. Proposals hold no personal data.

### From answers to a record

`ingestProposal` re-runs every rule, refuses any blocking finding and writes the canonical files with the canonical serializer. It allocates the next unused `TAX-` and `SPEC-` IDs after every existing and reserved ID, and links a GBIF match to an existing taxon with the same GBIF key or name instead of creating a duplicate.

| Answer | Canonical result |
|---|---|
| Collection taxon, or GBIF match | `taxon_id`; `species_name` from the crosswalk spelling (`Larus sp.`, `Laridae indet.`) |
| New GBIF taxon | A taxon file: English and Danish names in the collection's sentence case ("Harbour Porpoise" from iNaturalist becomes "Harbour porpoise"; possessives, abbreviations and place adjectives keep their capital) unless the reviewer spells them; slug from the English name (`eurasian-lynx`), else the scientific name; `{genus}-sp` or `{family}-indet` for genus and family level; qualifier `confirmed`, `sp` or `indet`; existing rank slugs reused, and a conflicting parent refused; a version-2 snapshot accepted with the review |
| How sure | `identification_confidence` high, medium or low; `identified_by` is `contributor` for community records until the curator confirms it |
| Measurement + method | `{ value, status }`: calipers → `measured`, ruler or tape → `approximate`. A Poor or Fragmentary skull records the greatest length of what remains as its skull length, so its lateral photo keeps a calibration (owner decision Q1) |
| Observation Yes / No / Not assessed | `yes`, `no`, or omitted |
| How obtained "Unknown"; country "Unknown" | Omitted |
| Map point + precision slider | The pin as placed, kept to seven decimals and never snapped (owner decision Q2); Exact → `exact` without a radius; about 10 m, 25 m, 50 m, 100 m, 250 m, 500 m, 1 km, 2.5 km, 5 km, 10 km, 25 km, 50 km or 100 km → `approximate` with that radius. A threatened species' community point is generalized instead (section 14, P7): the centre of its grid cell, `approximate`, the larger of 10,000 m and the chosen radius, and `coordinate_generalization: threatened_species` |
| Already cleaned | No preparation fields |
| Cleaning time + unit | Defleshing and degreasing in days, whitening in hours. Days, weeks and hours convert exactly and keep their status; months convert at the average month (30.44 days), rounded to whole days and always `approximate`. Drafts and packages saved before 2026-12-04 used `defleshing_days`, `degreasing_days` and `whitening_hours`; they still read, as durations in that unit |
| Credit name; photographer | `owner_credit`, `specimen_credit` and, for community records, `contributor_credit`; `media_credit` is the photographer when named |
| Own label | `specimen_id_raw`; omitted when not given |
| Record source | Community: `contributor_licence_v1` for data and media; collection: `all_rights_reserved` |
| Photos | A media declaration: canonical order, templated alt text, lateral orientation, cut-out source (`curator` or `contributor` for a transparent upload, `automatic` with its `method@version`), `non_standard` where the curator chose it, and default calibrations (lateral, dorsal and ventral against skull length; frontal against skull width for mammals and cranium width for birds) |

Photos with a background are cut out automatically before the rules run ([ADR 0018](decisions/0018-automatic-cutouts-python-worker.md)). The checking model (u2netp, [ADR 0019](decisions/0019-checking-model-in-the-form-and-trimmed-cutouts.md)) then trims both cut-out models' masks to the skull it finds, which removes the stands and reflections BiRefNet keeps; a trim that would remove more than 30% of the cut-out is not applied and the reason `subject` asks for a person's decision. Processing fills in the photo's `cutout`: `method`, `outcome` (`clean`, `rough-edge` or `retake`), `reasons` (`empty`, `edge`, `reflection`, `disagreement`, `light-background`, `subject`) and `signals` (edge contact, the two models' agreement, the mirror correlation under lateral and oblique views, the luminance just outside the mask, and the foreground share), all measured after the trim. It also re-measures `fingerprint`, `subject` and `quality` from the cut-out, so `quality.mask` becomes `alpha`. A package's own values are never trusted. The media declaration's `cutout_method` is `birefnet-dynamic@2803060` for a cut-out used as is, `birefnet-dynamic-rough@2803060` for the rough edge, and `birefnet-dynamic-reflection-cut@2803060` when the owner cut at a reflection's mirror line. A trimmed cut-out names the checker too: `birefnet-dynamic-u2netp@2803060.309c846`, `birefnet-dynamic-u2netp-rough@2803060.309c846` and `birefnet-dynamic-u2netp-reflection-cut@2803060.309c846`.

System fields: `publication_status` published, `uploaded_on` and the new taxon's `published_on` and `updated_on` are the ingest date. Ingest refuses, with a reason: an unresolved name; a photo without transparency and without an automatic cut-out; a community location whose Red List category GBIF has not given the server (`review.iucn_category`, set by `src/server/submissions/gbifCheck.ts` in processing, publication and community package ingest); a link to an unpublished taxon.

### Rules and thresholds

`content/submissions/rules-config.json` holds every tunable threshold: text limits, the earliest plausible year, the country buffer, photo type, size and duplicate distances, the automatic cut-out checks (`photos.cutout`), the checking model's file, checksum and thresholds (`photos.checker`; the model itself is `content/submissions/checker/u2netp.onnx`), absolute measurement maxima per class, measurement relations, the photo-consistency bands and the plausibility tolerances. Its schema refuses a blocking relation that is not part–whole by definition; today that is only prepared skull mass ≤ body mass. The ruleset identifier, `rules-` plus a hash of the rules' IDs, revisions and severities and of this file, changes with any edit and is recorded with each submission.

| Area | Block | Warn | Tip |
|---|---|---|---|
| Required answers | REQ-FIELD, IMG-LATERAL | — | — |
| Identification | IDENT-UNKNOWN, IDENT-CLASS, IDENT-HUMAN (genus *Homo*, or a family-level hominid), IDENT-RANK, IDENT-ACCEPTED | IDENT-SYNONYM, IDENT-MATCH, IDENT-UNSURE | IDENT-UNMATCHED, IDENT-COLLECTION, IDENT-THREATENED |
| Photos | IMG-TYPE, IMG-SIZE, IMG-DUP-SELF, IMG-DUP-PUBLISHED | IMG-SIMILAR-PUBLISHED, IMG-SUBJECT-RES, IMG-SHARP, IMG-EXPOSURE, IMG-FRAMING (these three need an exact outline; see below), IMG-CUTOUT (processing only) | IMG-CAST |
| Measurements | MEAS-VALUE, MEAS-PROFILE, MEAS-BOUND, MEAS-PART | MEAS-RELATION, MEAS-UNIT (with a one-click conversion), MEAS-RANGE (for a Poor or Fragmentary skull, only values above the range), MEAS-PHOTO (skull width or height ÷ length against the dorsal or lateral outline, on exact outlines) | MEAS-REMAINING (an incomplete skull without a condition description) |
| Text | TEXT-LENGTH, TEXT-CONTROL | TEXT-CONTACT (not for the private note), TEXT-ADDRESS | — |
| Dates and location | DATE-INVALID, DATE-FUTURE, LOC-COUNTRY, LOC-POINT | DATE-HISTORIC, LOC-OUTSIDE (a pin more than 25 km, or its precision radius, outside the chosen country; offers swapped coordinates or a lost minus sign when either lands inside) | — |
| Biology and preparation | OBS-DESCRIPTION, TEETH-COUNT, PREP-CLEANED, PREP-METHODS, PREP-AMOUNT | — | — |
| Credit, contact and terms | CREDIT-PHOTOGRAPHER, CONTACT-EMAIL, TERMS-VERSION | CREDIT-EMAIL | — |

Countries are the 249 ISO 3166-1 alpha-2 codes plus `XK` (Kosovo), from a fixed list in `src/domain/vocabulary/countries.ts`.

`content/submissions/country-borders.json` (schema version 1) holds simplified Natural Earth admin-0 borders (public domain; notice in `licenses/`): its source with version, URL and SHA-256, the simplification tolerance and decimals, one entry per ISO code with a bounding box and flat `[longitude, latitude, …]` rings, and `aliases` for territories drawn inside another code's shape. It is built only by `pnpm submissions:borders` from the downloaded shapefile, never edited by hand. LOC-OUTSIDE checks a code only when it has a border, so a code without one never warns.

A photo's description may carry `quality` (version 1): `mask` (`alpha` for a cut-out, `model` for a photo with a background outlined by the checking model in the form, `estimated` when only the background colour located the subject), `blur` (0 sharp to 1 blurred), `clipped_highlights` (share of subject pixels), `highlight_level` (luma the brightest 2% of the subject reaches), `cast_a` and `cast_b` (CIELAB) and `edge_contact` (share of the border the subject touches). `src/domain/submissions/photo-metrics.ts` computes them in the browser and again in ingest, which never trusts a package's values. The quality rules and MEAS-PHOTO read them only when `mask` is `alpha` (a transparent upload, or a photo processing re-measured from its automatic cut-out) or `model`. The plan's section 17 records why and how the thresholds were calibrated, and why the checking model's outline is reliable enough.

A photo with a background may also carry `outline`, the form's preview of its automatic cut-out: `method` (the checking model, `u2netp@309c846`), `reasons` (`edge`, `reflection`: what the trimmed cut-out would still keep besides the skull) and `signals` (edge contact, mirror correlation, luminance just outside the outline). IMG-CUTOUT warns from it before Submit; processing makes the real cut-out and ignores it.

### Generated inputs

The content build writes two replaceable artifacts to `.generated/`:

- `submission-reference-ranges-v1.json`: for every measurement, the count, minimum, maximum and median of published values per taxon, genus, family, order and class (keyed by taxon ID and scientific names). Poor and Fragmentary skulls are left out, because their values describe what remains.
- `submission-photo-fingerprints-v1.json`: a 256-bit difference hash and its mirror for each published photograph, computed by `src/domain/submissions/photo-fingerprint.ts` at 512 px. A cache keyed by each file's SHA-256 keeps rebuilds fast.

It also writes `public/generated/country-borders/{CODE}.json`, one border per country code (aliases resolved), so the form fetches only the country a person chose.

### The form

`/contribute/submit` (package mode, Gate 3) writes the payload in the browser. Each photo is normalized first: decoded upright, drawn through a canvas (which drops all metadata, EXIF GPS included), capped at 3,200 px for a cut-out or 4,096 px otherwise, and stored as PNG for a cut-out or JPEG at quality 0.92 otherwise. Its description carries the size, SHA-256, transparency, fingerprint, subject size and `quality` of that normalized file. A licence consent records `terms_version` `contributor-terms-v1`, the draft terms published with Gate 7. In package mode there is no `contact` block: the person sends the file to the curator.

### Packages

A package is a ZIP file holding `submission.json` and the photos under `photos/`. Reading refuses unexpected names, more than 12 files, a payload over 1 MB, a photo over 60 MB or an archive over 300 MB, and checks every photo's size and SHA-256 against the payload. `pnpm submissions:ingest` then re-reads each photo's type, dimensions and transparency with Sharp and refuses a mismatch, recomputes the fingerprint, writes the files and the public WebP masters, and runs media validation and the content build, removing everything it wrote if either fails.


### Gate 7 guide illustrations

`src/domain/submissions/photoViews.ts` declares each view’s instruction and example plus a separate set of quality illustrations. The 21 WebPs (762 × 508) under `public/media/contribute/` are ImageGen teaching examples based on SPEC-0003. The photo guide links the genuine specimen and uses its published silhouettes. These illustrations are outside the specimen data model, photo host and duplicate index. `pnpm validate:media` checks the files, dimensions, format and absence of embedded metadata.

### Correction proposals

`answers.correction` carries a published `specimen_id`, a SHA-256 digest of the canonical source (`base_sha256`) and a review-only reason. CORRECTION-TARGET rejects a missing, stale or unchanged target, replacement photos or credits, and edits to generalized pins. The same factual answers, rules, acceptance version and private contact boundary apply. The private review may resolve a per-taxon label collision using `review.replacement_label`. Keep the original `submission_id` and append each approved correction to `correction_ids`. On a move preserve earlier taxa, refresh the review name and image descriptions, and retain the physical assets.

## 21. Published skull references

Each source of reference measurements is one file, `content/skull-references/REF-####.json`, validated by `src/domain/statistics/schema.ts`. IDs are never reused. See [ADR 0022](decisions/0022-published-skull-references.md) for the decisions and [the plan](plans/skull-statistics.md) for how to add a source.

A source states its authors, year, title, container, URL, optional DOI, licence, access date, `read_from` (table or page) and optional `reading_notes`. Use `not_stated` when the source gives no licence.

A sample is one group of skulls: taxon, sex (`male`, `female` or `mixed`), `age_group` with the source's own `age_label`, region, `area` and optional period. `mixed` also covers skulls of unknown sex. Use `unspecified` when the source gives no age.

`area` groups regions for choosing the nearest population. `south_scandinavia` holds Denmark and southern Sweden, `nordic` the rest of Scandinavia and Finland, and `east_asia` the native range of the raccoon dog. `mediterranean_islands` keeps island samples behind the mainland next to them, because island animals often differ in size.

State values as printed, in one of four forms:

| Form | Fields |
| --- | --- |
| Averages | `n`, `mean`, exactly one of `sd`, `se`, `cv` or `variance`, optional `min` and `max` |
| Subgroups to combine | `strata`, each with `label`, `n`, `mean` and `sd`, and optional `min` and `max` |
| Counts per size step | `bin_width`, `bins` at each step's midpoint, and the `printed` total and mean |
| Single skulls | `skull_columns`, `skulls` and a `fit` per column |

`fit` is `same` when the landmarks match the collection's definition and `close` when they may differ slightly. Leave out a measurement whose end points clearly differ. Set `n` to null only when the source does not state it.

A sample of averages may state `correlations`, each with the two measurements in `between` and the printed `r`. It tilts the oval in the length and width graph. Leave it out when the source prints none.

The build rejects a spread below 0.7 or above 16 per cent of the mean, because that nearly always means a standard error or a wrong unit.
