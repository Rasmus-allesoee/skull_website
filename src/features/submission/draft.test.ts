import { describe, expect, it } from "vitest";

import { submissionAnswersSchema } from "@/domain/submissions/schema";

import {
  communityLynxAnswers,
  photo,
} from "../../../tests/fixtures/submissions/answers";
import {
  fieldDomId,
  newDraft,
  nextDraftFrom,
  parseDraft,
  pruneAnswers,
  setAnswer,
  stepForField,
} from "./draft";
import { parseDecimal } from "./FormControls";
import { normalizeName, searchCollectionTaxa } from "./TaxonPicker";
import type { PickerTaxon } from "./formContext";

const now = new Date("2026-12-02T10:00:00Z");

describe("submission drafts", () => {
  it("keep a cleared answer unrecorded instead of empty", () => {
    expect(
      pruneAnswers({
        location: { place_name: "  ", story: "" },
        preparation: { defleshing: [] },
        biology: { condition: "good", condition_description: "" },
      }),
    ).toEqual({ biology: { condition: "good" } });
    // A named photographer stays whole, so its rule can explain an empty name.
    expect(
      pruneAnswers({ credit: { photographer: { name: "", agreed: false } } }),
    ).toEqual({ credit: { photographer: { name: "", agreed: false } } });
    // A name-service match keeps its null fields, which the schema requires.
    const answers = communityLynxAnswers();
    expect(pruneAnswers(answers)).toEqual(answers);
    expect(submissionAnswersSchema.parse(pruneAnswers(answers))).toEqual(
      answers,
    );
  });

  it("set and clear one answer at a time", () => {
    const answers = setAnswer({}, "location", "country", "DK");
    expect(answers).toEqual({ location: { country: "DK" } });
    expect(setAnswer(answers, "location", "country", undefined)).toEqual({});
  });

  it("start the next specimen with the same animal, place and credit, but no photos or consents", () => {
    const previous = newDraft(now, "SUB-7K3Q9XM2A4");
    previous.answers = communityLynxAnswers();
    previous.touched = [
      "identification.taxon",
      "photos.lateral",
      "credit.name",
    ];
    const next = nextDraftFrom(previous, now, "SUB-8K3Q9XM2A4");
    expect(next.id).toBe("SUB-8K3Q9XM2A4");
    expect(next.answers.identification).toEqual(
      previous.answers.identification,
    );
    expect(next.answers.location).toEqual(previous.answers.location);
    expect(next.answers.credit?.name).toBe(previous.answers.credit?.name);
    expect(next.answers.photos).toBeUndefined();
    expect(next.answers.measurements).toBeUndefined();
    expect(next.answers.consents).toBeUndefined();
    expect(next.touched).toEqual(["identification.taxon", "credit.name"]);
  });

  it("read back only valid drafts of this version", () => {
    const draft = newDraft(now, "SUB-7K3Q9XM2A4");
    draft.answers = { photos: { lateral: photo("lateral") } };
    expect(parseDraft(JSON.parse(JSON.stringify(draft)))).toEqual(draft);
    expect(parseDraft({ ...draft, version: 2 })).toBeNull();
    expect(
      parseDraft({ ...draft, answers: { photos: { lateral: { file: 1 } } } }),
    ).toBeNull();
    expect(parseDraft({ ...draft, step: 99 })?.step).toBe(1);
  });

  it("keep a sent draft's receipt and an open revision, and drop damaged ones", () => {
    const draft = newDraft(now, "SUB-7K3Q9XM2A4");
    draft.submitted = {
      id: "SUB-9TFXZKC05C",
      statusUrl: "https://example.org/contribute/status#token",
      at: now.toISOString(),
    };
    draft.revising = {
      id: "SUB-9TFXZKC05C",
      statusToken: "token",
      revision: 2,
      message: "Please retake the lateral photo.",
    };
    expect(parseDraft(JSON.parse(JSON.stringify(draft)))).toEqual(draft);
    const damaged = parseDraft({
      ...draft,
      revising: { ...draft.revising, revision: "2" },
    });
    expect(damaged?.revising).toBeUndefined();
    expect(damaged?.submitted).toEqual(draft.submitted);
  });

  it("read cleaning times saved before durations had units", () => {
    const draft = newDraft(now, "SUB-7K3Q9XM2A4");
    const stored = {
      ...JSON.parse(JSON.stringify(draft)),
      answers: {
        preparation: {
          defleshing: ["maceration"],
          defleshing_days: { value: 180, approximate: true },
          whitening_hours: { value: 6 },
        },
      },
    };
    expect(parseDraft(stored)?.answers.preparation).toEqual({
      defleshing: ["maceration"],
      defleshing_duration: { value: 180, unit: "days", approximate: true },
      whitening_duration: { value: 6, unit: "hours" },
    });
    // Both spellings of one answer stay invalid instead of losing either.
    stored.answers.preparation.defleshing_duration = {
      value: 6,
      unit: "months",
    };
    expect(parseDraft(stored)).toBeNull();
  });

  it("find the step and element of any finding's field", () => {
    expect(stepForField("measurements.values.skull_length_mm")).toBe(3);
    expect(stepForField("photos.lateral.orientation")).toBe(2);
    expect(stepForField("biology.pathology.description")).toBe(4);
    expect(stepForField("credit.photographer.name")).toBe(7);
    expect(stepForField("preparation")).toBe(6);
    expect(stepForField(undefined)).toBe(8);
    expect(fieldDomId("measurements.values.skull_length_mm")).toBe(
      "field-measurements-values-skull_length_mm",
    );
  });
});

describe("form inputs", () => {
  it("read a decimal comma or point, and nothing else", () => {
    expect(parseDecimal("84,5")).toBe(84.5);
    expect(parseDecimal(" 84.5 ")).toBe(84.5);
    expect(parseDecimal("1 250")).toBe(1250);
    expect(parseDecimal("84,")).toBeNull();
    expect(parseDecimal("8.4.5")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });
});

describe("collection taxon search", () => {
  const taxon = (
    overrides: Partial<PickerTaxon> &
      Pick<PickerTaxon, "taxonId" | "scientificName">,
  ): PickerTaxon => ({
    slug: overrides.taxonId.toLowerCase(),
    rank: "species",
    className: "Mammalia",
    classSlug: "mammalia",
    orderName: null,
    orderSlug: null,
    familyName: null,
    familySlug: null,
    genusName: null,
    genusSlug: null,
    englishName: null,
    gbifTaxonKey: null,
    published: true,
    specimenCount: 1,
    danishName: null,
    aliases: [],
    thumbnail: null,
    ...overrides,
  });
  const taxa = [
    taxon({
      taxonId: "TAX-0001",
      scientificName: "Vulpes vulpes",
      englishName: "Red fox",
      danishName: "Rød ræv",
    }),
    taxon({
      taxonId: "TAX-0002",
      scientificName: "Meles meles",
      englishName: "European badger",
      danishName: "Grævling",
    }),
    taxon({
      taxonId: "TAX-0003",
      scientificName: "Nyctereutes procyonoides",
      englishName: "Raccoon dog",
      danishName: "Mårhund",
      aliases: ["Tanuki"],
    }),
    taxon({
      taxonId: "TAX-0004",
      scientificName: "Draft taxon",
      englishName: "Red draft",
      published: false,
    }),
  ];

  it("matches English, scientific, Danish names and aliases, best first", () => {
    const names = (query: string) =>
      searchCollectionTaxa(taxa, query).map((entry) => entry.taxonId);
    expect(names("red")).toEqual(["TAX-0001"]);
    expect(names("vulpes")).toEqual(["TAX-0001"]);
    expect(names("ræv")).toEqual(["TAX-0001", "TAX-0002"]);
    expect(names("marhund")).toEqual(["TAX-0003"]);
    expect(names("tanuki")).toEqual(["TAX-0003"]);
    expect(names("")).toEqual([]);
  });

  it("folds Danish letters and accents", () => {
    expect(normalizeName("  Mårhund ")).toBe("marhund");
    expect(normalizeName("Grævling")).toBe("graevling");
    expect(normalizeName("Søl")).toBe("sol");
  });
});
