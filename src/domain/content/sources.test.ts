import { readFile } from "node:fs/promises";

import { format } from "prettier";
import { describe, expect, it } from "vitest";

import { loadCanonicalRecords } from "../../../scripts/lib/records";
import { fromRepositoryRoot } from "../../../scripts/lib/paths";
import type { SpecimenSource, TaxonSource } from "./sources";
import {
  profileForTaxonSource,
  rawSpecimenToSource,
  rawTaxonToSourceChecked,
  serializeSpecimenSource,
  serializeTaxonSource,
  specimenSourceSchema,
  specimenSourceToRaw,
  taxonSourceSchema,
} from "./sources";

const minimalSpecimen = {
  schema_version: 8,
  specimen_id: "SPEC-9001",
  taxon_id: "TAX-9001",
  species_name: "Vulpes vulpes",
  record_source: "collection",
  publication_status: "draft",
  identified_by: "curator",
  owner_credit: "Owner",
  specimen_credit: "Owner",
  data_rights: "all_rights_reserved",
  media_credit: "Owner",
  media_rights: "all_rights_reserved",
} satisfies SpecimenSource;

const minimalTaxon = {
  schema_version: 8,
  taxon_id: "TAX-9001",
  slug: "red-fox",
  scientific_name: "Vulpes vulpes",
  taxon_rank: "species",
  identification_qualifier: "confirmed",
  class_name: "Mammalia",
  class_slug: "mammals",
  genus_name: "Vulpes",
  genus_slug: "vulpes",
  default_specimen_id: "SPEC-9001",
  publication_status: "draft",
} satisfies TaxonSource;

describe("per-record canonical sources", () => {
  it("keeps every committed record in its canonical serialized form", async () => {
    const records = await loadCanonicalRecords();
    expect(records.taxa.length).toBeGreaterThan(0);
    expect(records.specimens.length).toBeGreaterThan(0);

    for (const row of records.taxa) {
      const source = rawTaxonToSourceChecked(row.data);
      expect(source).toEqual(records.taxonSources.get(row.data.taxon_id));
      expect(serializeTaxonSource(source)).toBe(
        await readFile(fromRepositoryRoot(row.source), "utf8"),
      );
    }
    for (const row of records.specimens) {
      const taxon = records.taxonSources.get(row.data.taxon_id);
      const source = rawSpecimenToSource(
        row.data,
        profileForTaxonSource(taxon),
      );
      expect(source).toEqual(records.specimenSources.get(row.data.specimen_id));
      expect(serializeSpecimenSource(source)).toBe(
        await readFile(fromRepositoryRoot(row.source), "utf8"),
      );
    }
  });

  it("compiles omitted fields to their documented missing values", () => {
    const raw = specimenSourceToRaw(minimalSpecimen, "mammal");

    expect(raw).toEqual(
      expect.objectContaining({
        specimen_id_raw: "",
        submission_id: "",
        is_type_or_reference_specimen: "false",
        identification_confidence: "unassessed",
        condition: "not_recorded",
        sex: "not_recorded",
        age_class: "not_recorded",
        pathology_status: "not_recorded",
        trauma_status: "not_recorded",
        skeleton_completeness: "not_recorded",
        acquisition_source: "unknown",
        acquisition_date: "",
        acquisition_date_precision: "unknown",
        coordinate_precision: "unknown",
        photographed_on_precision: "unknown",
        defleshing_method: "not_recorded",
        degreasing_agents: "not_recorded",
        whitening_method: "not_recorded",
        hydrogen_peroxide_percent_status: "not_recorded",
        skull_length_mm: "",
        skull_length_mm_status: "not_recorded",
        skull_width_mm_status: "not_recorded",
        bill_length_mm_status: "not_applicable",
        orbital_width_mm_status: "not_applicable",
      }),
    );
    expect(
      specimenSourceToRaw(minimalSpecimen, "bird").skull_width_mm_status,
    ).toBe("not_applicable");
    // An unknown taxon leaves every omitted measurement not_recorded, so the
    // compiler reports only the missing link.
    expect(
      specimenSourceToRaw(minimalSpecimen, null).bill_length_mm_status,
    ).toBe("not_recorded");
  });

  it("derives date precision from the date format", () => {
    const precision = (acquisition_date: string) =>
      specimenSourceToRaw({ ...minimalSpecimen, acquisition_date }, "mammal")
        .acquisition_date_precision;
    expect(precision("2024")).toBe("year");
    expect(precision("2024-10")).toBe("month");
    expect(precision("2024-10-16")).toBe("day");
    expect(
      specimenSourceSchema.safeParse({
        ...minimalSpecimen,
        acquisition_date: "16/10/2024",
      }).success,
    ).toBe(false);
  });

  it("marks preparation durations not applicable only when the method rules them out", () => {
    const raw = (preparation: SpecimenSource["preparation"]) =>
      specimenSourceToRaw({ ...minimalSpecimen, preparation }, "mammal");

    expect(
      raw({ degreasing_agents: ["none"] }).degreasing_duration_days_status,
    ).toBe("not_applicable");
    expect(
      raw({ degreasing_agents: ["acetone"] }).degreasing_duration_days_status,
    ).toBe("not_recorded");
    expect(raw({ whitening_method: ["other"] })).toEqual(
      expect.objectContaining({
        whitening_duration_hours_status: "not_recorded",
        hydrogen_peroxide_percent_status: "not_applicable",
      }),
    );
    expect(raw({ whitening_method: ["none"] })).toEqual(
      expect.objectContaining({
        whitening_duration_hours_status: "not_applicable",
        hydrogen_peroxide_percent_status: "not_applicable",
      }),
    );
    expect(
      raw({ defleshing_method: ["maceration"] })
        .hydrogen_peroxide_percent_status,
    ).toBe("not_recorded");
    expect(
      raw({
        whitening_method: ["hydrogen_peroxide"],
        hydrogen_peroxide_percent: { value: 6, status: "measured" },
      }),
    ).toEqual(
      expect.objectContaining({
        hydrogen_peroxide_percent: "6",
        hydrogen_peroxide_percent_status: "measured",
      }),
    );
  });

  it("rejects explicit defaults, empty values and ambiguous lists", () => {
    const rejects = (patch: Record<string, unknown>) =>
      specimenSourceSchema.safeParse({ ...minimalSpecimen, ...patch })
        .success === false;

    expect(rejects({ sex: "not_recorded" })).toBe(true);
    expect(rejects({ acquisition_source: "unknown" })).toBe(true);
    expect(rejects({ identification_confidence: "unassessed" })).toBe(true);
    expect(rejects({ is_type_or_reference_specimen: false })).toBe(true);
    expect(rejects({ location_label: "" })).toBe(true);
    expect(rejects({ location_label: " Padded" })).toBe(true);
    expect(rejects({ source_references: [] })).toBe(true);
    expect(rejects({ source_references: ["a;b"] })).toBe(true);
    expect(rejects({ source_references: ["a", "a"] })).toBe(true);
    expect(rejects({ measurements: {} })).toBe(true);
    expect(rejects({ preparation: {} })).toBe(true);
    expect(
      rejects({
        measurements: { skull_length_mm: { value: 1, status: "not_recorded" } },
      }),
    ).toBe(true);
    expect(
      rejects({
        measurements: { skull_lenght_mm: { value: 1, status: "measured" } },
      }),
    ).toBe(true);
    expect(
      rejects({ preparation: { degreasing_agents: ["none", "acetone"] } }),
    ).toBe(true);
    expect(
      rejects({
        preparation: {
          whitening_method: ["none"],
          whitening_duration_hours: { value: 2, status: "measured" },
        },
      }),
    ).toBe(true);
    expect(
      rejects({
        preparation: {
          whitening_method: ["other"],
          hydrogen_peroxide_percent: { value: 3, status: "measured" },
        },
      }),
    ).toBe(true);
    expect(rejects({ unexpected_field: "x" })).toBe(true);
    expect(
      taxonSourceSchema.safeParse({
        ...minimalTaxon,
        taxonomic_status: "not_checked",
      }).success,
    ).toBe(false);
  });

  it("serializes records exactly as Prettier formats them", async () => {
    const source: SpecimenSource = {
      ...minimalSpecimen,
      sex: "male",
      location_label: "Wadden Sea region, Denmark",
      latitude: 55.312436,
      longitude: 8.66494,
      coordinate_precision: "approximate",
      preparation: {
        degreasing_agents: ["dish_soap", "ammonia"],
        degreasing_duration_days: { value: 7, status: "measured" },
        preparation_notes:
          "A long note that never wraps, because Prettier keeps JSON strings intact.",
      },
      measurements: {
        maxillary_tooth_row_length_mm: { value: 57, status: "approximate" },
        skull_length_mm: { value: 119, status: "measured" },
      },
      source_references: [
        "A first reference long enough to force the list onto several lines",
        "A second reference",
      ],
    };
    const text = serializeSpecimenSource(source);

    expect(text).toBe(await format(text, { parser: "json" }));
    expect(text.indexOf('"skull_length_mm"')).toBeLessThan(
      text.indexOf('"maxillary_tooth_row_length_mm"'),
    );
    expect(text).toContain('"degreasing_agents": ["dish_soap", "ammonia"],');
    expect(JSON.parse(text)).toEqual(source);

    const taxonText = serializeTaxonSource({
      ...minimalTaxon,
      aliases: [
        "Common raccoon dog",
        "Chinese raccoon dog",
        "Asiatic raccoon dog",
      ],
    });
    expect(taxonText).toBe(await format(taxonText, { parser: "json" }));
  });
});
