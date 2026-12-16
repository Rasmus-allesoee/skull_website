import { describe, expect, it } from "vitest";

import { buildContent } from "../../../scripts/lib/content";
import { calculateSubjectBounds } from "../../../scripts/lib/media";
import { classifyTaxonomyMatch, compileCollection } from "./compiler";
import { parseStrictCsv } from "./csv";
import { parseProfile } from "./profile";
import { mediaSourceSchema, rawTaxonSchema, taxonHeaders } from "./schemas";
import type { SpecimenSource, TaxonSource } from "./sources";
import {
  specimenSourceToRaw,
  taxonSourceSchema,
  taxonSourceToRaw,
} from "./sources";
import { ValidationError } from "./types";
import { toReferenceCollection } from "../../../scripts/lib/reference-collection";

describe("content compiler", () => {
  it("compiles stable IDs, links, partial dates, missing values, rights, and media naming", async () => {
    const content = await buildContent();
    const { warnings } = content;
    // Later publications must not change these expectations.
    const collection = toReferenceCollection(content.collection);
    const hare = collection.media.find(
      (asset) => asset.specimenId === "SPEC-0007" && asset.view === "ventral",
    );
    expect(hare?.subjectBounds).toEqual({
      x: 1131,
      y: 149,
      width: 885,
      height: 1800,
    });
    expect(hare?.comparisonCalibration?.pixelSpan).toBe(1800);
    const taxon = collection.taxa[0]!;
    const specimen = collection.specimens[0]!;

    expect(taxon.taxonId).toMatch(/^TAX-\d{4,}$/);
    expect(specimen.specimenId).toMatch(/^SPEC-\d{4,}$/);
    expect(taxon.defaultSpecimenId).toBe(specimen.specimenId);
    expect(specimen.taxonId).toBe(taxon.taxonId);
    expect(specimen.acquisitionDate).toEqual({
      value: "2025-11",
      precision: "month",
    });
    expect(specimen.measurements.bodyMass).toEqual({
      status: "not_recorded",
      value: null,
      unit: "g",
    });
    expect(collection.schemaVersion).toBe(8);
    expect(specimen.recordSource).toBe("collection");
    expect(specimen.submissionId).toBeNull();
    expect(specimen.contributorCredit).toBeNull();
    expect(specimen.identification).toEqual({
      confidence: "high",
      identifiedBy: "curator",
    });
    expect(
      collection.specimens.find(({ taxonId }) => taxonId === "TAX-0004")
        ?.identification.confidence,
    ).toBe("unassessed");
    expect(specimen.condition).toBe("good");
    expect(specimen.conditionDescription).toBeNull();
    expect(specimen.ageDetail).toBeNull();
    expect(specimen.pathology).toEqual({
      status: "not_recorded",
      description: null,
    });
    expect(specimen.trauma).toEqual({
      status: "not_recorded",
      description: null,
    });
    expect(specimen.missingTeethCount).toBe(3);
    expect(
      collection.specimens.find(({ specimenId }) => specimenId === "SPEC-0010")
        ?.measurements.bodyMass,
    ).toEqual({ status: "measured", value: 8050, unit: "g" });
    expect(
      collection.specimens.find(({ specimenId }) => specimenId === "SPEC-0014")
        ?.trauma,
    ).toEqual({
      status: "yes",
      description:
        "The left mandible has a hole surrounded by healed bone on the outer surface just posterior to the last molar.",
    });
    expect(specimen.ownerCredit).toBe("Rasmus");
    expect(specimen.rights.mediaCredit).toBe("Rasmus");
    expect(specimen.rights).toEqual(
      expect.objectContaining({
        dataRights: "all_rights_reserved",
        mediaRights: "all_rights_reserved",
      }),
    );
    expect(collection.media).toHaveLength(110);
    expect(
      collection.media.every(
        (asset) =>
          asset.quality === "standard" &&
          asset.cutoutSource === "curator" &&
          asset.cutoutMethod === null,
      ),
    ).toBe(true);
    expect(
      collection.media.every((asset) => asset.hitPath?.startsWith("M")),
    ).toBe(true);
    expect(collection.media[0]?.orientation).toBe("right");
    expect(collection.media[0]?.comparisonCalibration).toEqual(
      expect.objectContaining({
        measurementKey: "skullLength",
        pixelSpan: expect.any(Number),
      }),
    );
    expect(
      collection.media.every((asset) =>
        asset.view === "lateral"
          ? asset.orientation === "right"
          : asset.orientation === null,
      ),
    ).toBe(true);
    expect(collection.comparisonReferences).toEqual([
      expect.objectContaining({
        referenceId: "adult-human-skull",
        isDefault: true,
        measurementProfile: "mammal",
        measurements: expect.objectContaining({
          skullLength: { status: "approximate", value: 182, unit: "mm" },
        }),
        media: expect.objectContaining({
          publicPath: "/media/references/adult-human-skull.webp",
          orientation: "right",
          comparisonCalibration: expect.objectContaining({
            measurementKey: "skullLength",
            pixelSpan: 847,
          }),
          subjectBounds: { x: 283, y: 122, width: 847, height: 777 },
        }),
      }),
    ]);
    expect(
      collection.media.every((asset) =>
        new RegExp(
          `/specimens/${asset.specimenId}/${asset.view}-[0-9a-f]{12}/${asset.width}\\.webp$`,
        ).test(asset.publicPath),
      ),
    ).toBe(true);
    expect(warnings).toHaveLength(4);
    expect(
      warnings.every(
        (warning) =>
          warning.field === "media" &&
          warning.rule === "Optional canonical views are missing",
      ),
    ).toBe(true);
  }, 60_000);

  it("classifies only exact accepted species matches as automatic candidates", () => {
    expect(
      classifyTaxonomyMatch({
        match_type: "EXACT",
        status: "ACCEPTED",
        rank: "SPECIES",
        confidence: 99,
      }),
    ).toBe("exact_accepted");
    expect(
      classifyTaxonomyMatch({
        match_type: "FUZZY",
        status: "ACCEPTED",
        rank: "SPECIES",
        confidence: 98,
      }),
    ).toBe("requires_review");
    expect(
      classifyTaxonomyMatch({
        match_type: "EXACT",
        status: "SYNONYM",
        rank: "SPECIES",
        confidence: 100,
      }),
    ).toBe("requires_review");
    expect(
      classifyTaxonomyMatch({
        match_type: "EXACT",
        status: "ACCEPTED",
        rank: "GENUS",
        confidence: 100,
      }),
    ).toBe("requires_review");
  });

  it("rejects an unknown CSV header with an actionable canonical-header diagnostic", () => {
    const invalidHeaders: string[] = [...taxonHeaders];
    invalidHeaders[2] = "scientificname";
    const row = invalidHeaders.map(() => "").join(",");
    expect(() =>
      parseStrictCsv({
        text: `${invalidHeaders.join(",")}\n${row}\n`,
        source: "invalid-taxa.csv",
        headers: taxonHeaders,
        schema: rawTaxonSchema,
      }),
    ).toThrowError(ValidationError);

    try {
      parseStrictCsv({
        text: `${invalidHeaders.join(",")}\n${row}\n`,
        source: "invalid-taxa.csv",
        headers: taxonHeaders,
        schema: rawTaxonSchema,
      });
    } catch (error) {
      expect((error as ValidationError).diagnostics[0]).toEqual(
        expect.objectContaining({
          field: "header",
          suggestion: expect.stringContaining("scientific_name"),
        }),
      );
    }
  });

  it("rejects oblique calibration and zero-length landmark spans", () => {
    const base = {
      schema_version: 4,
      specimen_id: "SPEC-TEST",
    } as const;

    expect(
      mediaSourceSchema.safeParse({
        ...base,
        assets: [
          {
            view: "oblique",
            alt: "Oblique test view.",
            cutout_source: "curator",
            comparison_calibration: {
              measurement: "skull_length_mm",
              span: { kind: "subject-bounds-width" },
            },
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      mediaSourceSchema.safeParse({
        ...base,
        assets: [
          {
            view: "mandible-dorsal",
            alt: "Mandible test view.",
            cutout_source: "curator",
            comparison_calibration: {
              measurement: "mandible_length_mm",
              span: {
                kind: "landmark-span",
                start: { x: 0.4, y: 0.2 },
                end: { x: 0.4, y: 0.2 },
              },
            },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("requires a method@version for automatic cut-outs only", () => {
    const declaration = (asset: Record<string, unknown>) =>
      mediaSourceSchema.safeParse({
        schema_version: 4,
        specimen_id: "SPEC-TEST",
        assets: [{ view: "dorsal", alt: "Dorsal test view.", ...asset }],
      }).success;

    expect(declaration({ cutout_source: "curator" })).toBe(true);
    expect(
      declaration({
        cutout_source: "automatic",
        cutout_method: "birefnet@1.0",
        quality: "non_standard",
      }),
    ).toBe(true);
    expect(declaration({ cutout_source: "automatic" })).toBe(false);
    expect(
      declaration({ cutout_source: "curator", cutout_method: "birefnet@1.0" }),
    ).toBe(false);
    expect(declaration({ cutout_source: "curator", quality: "standard" })).toBe(
      false,
    );
    expect(declaration({})).toBe(false);
  });

  it("compiles a family-level identification and rejects inconsistent ones", () => {
    const familyTaxon = taxonSourceSchema.parse({
      schema_version: 8,
      taxon_id: "TAX-9100",
      slug: "laridae-indet",
      scientific_name: "Laridae",
      taxon_rank: "family",
      identification_qualifier: "indet",
      english_name: "Gull or tern",
      class_name: "Aves",
      class_slug: "birds",
      order_name: "Charadriiformes",
      order_slug: "charadriiformes",
      family_name: "Laridae",
      family_slug: "laridae",
      default_specimen_id: "SPEC-9100",
      publication_status: "draft",
    } satisfies TaxonSource);
    const specimen: SpecimenSource = {
      schema_version: 8,
      specimen_id: "SPEC-9100",
      taxon_id: "TAX-9100",
      species_name: "Laridae indet.",
      record_source: "collection",
      publication_status: "draft",
      identified_by: "curator",
      owner_credit: "Owner",
      specimen_credit: "Owner",
      data_rights: "all_rights_reserved",
      media_credit: "Owner",
      media_rights: "all_rights_reserved",
    };
    const compile = (taxon: TaxonSource, record = specimen) =>
      compileCollection({
        taxa: [{ data: taxonSourceToRaw(taxon), source: "family.json" }],
        specimens: [
          {
            data: specimenSourceToRaw(record, "bird"),
            source: "specimen.json",
          },
        ],
        profiles: [],
        media: [],
        mediaSources: [],
        comparisonReferences: [],
        taxonomySnapshots: [],
      });

    const { collection } = compile(familyTaxon);
    expect(collection.taxa[0]).toEqual(
      expect.objectContaining({
        rank: "family",
        identificationQualifier: "indet",
        hierarchy: expect.objectContaining({
          familyName: "Laridae",
          genusName: null,
          genusSlug: null,
        }),
      }),
    );

    const rules = (taxon: TaxonSource, record = specimen) => {
      try {
        compile(taxon, record);
        return [];
      } catch (error) {
        return (error as ValidationError).diagnostics.map(({ rule }) => rule);
      }
    };
    expect(
      rules({
        ...familyTaxon,
        identification_qualifier: "sp",
        genus_name: "Larus",
        genus_slug: "larus",
        scientific_name: "Larus",
        slug: "gull",
      }),
    ).toEqual(
      expect.arrayContaining([
        "Family-level exhibit taxa must use the 'indet' qualifier",
        "A family-level taxon has no genus",
        "A family-level taxon's scientific name must equal its family name",
        "A family-level taxon uses the slug {family_slug}-indet",
      ]),
    );
    expect(
      rules({ ...familyTaxon, family_name: undefined, family_slug: undefined }),
    ).toContain("A family-level taxon requires its family name and slug");
    expect(
      rules({
        ...familyTaxon,
        taxon_rank: "species",
        genus_name: "Larus",
        genus_slug: "larus",
      }),
    ).toContain("Only family-level exhibit taxa use the 'indet' qualifier");
    expect(
      rules(familyTaxon, { ...specimen, species_name: "Laridae" }),
    ).toContain(
      "Review species name must match the linked canonical taxon identity",
    );
  });

  it("rejects unresolved profile citations and raw JSX", async () => {
    const validProfile = `---
taxon_id: TAX-TEST
review_status: reviewed
last_reviewed: "2026-08-14"
summary: Reviewed test profile.
citations:
  - key: valid-source
    title: Valid source
    authors: Example author
    year: 2026
    url: https://example.com/source
    accessed: "2026-08-14"
---

## Overview

Reviewed statement. [cite:valid-source]

## Skull identification

Reviewed identification statement.

## Comparison notes

Reviewed comparison statement.

## References
`;
    const invalidProfile = validProfile
      .replace("[cite:valid-source]", "[cite:missing-source]")
      .replace("## References", "<script>bad()</script>\n\n## References");

    expect(() =>
      parseProfile(invalidProfile, "invalid-profile.mdx"),
    ).toThrowError(ValidationError);
  });

  it("allows an empty draft profile but requires citations before review", () => {
    const draftProfile = `---
taxon_id: TAX-TEST
review_status: draft
last_reviewed: "2026-08-14"
summary: Deliberately deferred profile.
citations: []
---

## Overview

## Skull identification

## Comparison notes

## References
`;
    expect(parseProfile(draftProfile, "draft-profile.mdx")).toEqual(
      expect.objectContaining({ reviewStatus: "draft", citations: [] }),
    );

    const reviewedWithoutCitation = draftProfile.replace(
      "review_status: draft",
      "review_status: reviewed",
    );
    expect(() =>
      parseProfile(reviewedWithoutCitation, "reviewed-profile.mdx"),
    ).toThrowError(ValidationError);
  });

  it("calculates alpha subject bounds without treating transparent pixels as anatomy", () => {
    const pixels = new Uint8Array([
      0, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    expect(calculateSubjectBounds(pixels, 2, 2, 4)).toEqual({
      x: 1,
      y: 0,
      width: 1,
      height: 1,
    });
  });
});
