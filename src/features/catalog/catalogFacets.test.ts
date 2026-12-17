import { describe, expect, it, vi } from "vitest";

import type { Measurement } from "@/domain/content/types";

import {
  activeFilterCount,
  buildFacetOptions,
  clearedFeatureFilters,
  featureFilterChips,
  measurementBounds,
  orderFacetValues,
  specimenMatchesFilters,
  type FilterableSpecimen,
} from "./catalogFacets";

function measured(value: number | null, unit: "mm" | "g"): Measurement {
  return value === null
    ? { status: "not_recorded", value: null, unit }
    : { status: "measured", value, unit };
}

function specimen(
  sex: string,
  ageClass: string,
  length: number | null,
  methods: string[] = ["maceration"],
): FilterableSpecimen {
  return {
    recordSource: "collection",
    sex,
    ageClass,
    condition: "good",
    preparation: { defleshing: { method: methods } },
    measurements: {
      skullLength: measured(length, "mm"),
      skullMass: measured(null, "g"),
    },
  };
}

describe("catalog filter facets", () => {
  it("keeps both sources visible and counts matching physical specimens", () => {
    const own = specimen("male", "adult", 120);
    const guest = { ...own, recordSource: "community" as const };
    expect(buildFacetOptions([own], () => [own]).source).toEqual([
      { value: "curator", count: 1 },
      { value: "community", count: 0 },
    ]);
    expect(
      [own, guest].filter((item) =>
        specimenMatchesFilters(item, {
          ...clearedFeatureFilters,
          source: ["community"],
        }),
      ),
    ).toEqual([guest]);
  });
  it("matches every active facet and never treats a missing length as zero", () => {
    const male = specimen("male", "adult", 120, ["burial", "maceration"]);
    const unmeasured = specimen("male", "adult", null);
    expect(specimenMatchesFilters(male, clearedFeatureFilters)).toBe(true);
    expect(
      specimenMatchesFilters(male, {
        ...clearedFeatureFilters,
        sex: ["female", "male"],
        preparation: ["burial"],
      }),
    ).toBe(true);
    expect(
      specimenMatchesFilters(male, {
        ...clearedFeatureFilters,
        age: ["juvenile"],
      }),
    ).toBe(false);
    expect(
      specimenMatchesFilters(male, {
        ...clearedFeatureFilters,
        lengthMax: 100,
      }),
    ).toBe(false);
    expect(
      specimenMatchesFilters(unmeasured, {
        ...clearedFeatureFilters,
        lengthMax: 500,
      }),
    ).toBe(false);
  });

  it("lists every recorded value in natural order, counted against the other choices", () => {
    const all = [
      specimen("male", "adult", 120),
      specimen("female", "juvenile", 90),
      specimen("not_recorded", "old_adult", null),
    ];
    const matchingExcept = vi.fn(() => all.slice(0, 1));
    const options = buildFacetOptions(all, matchingExcept);
    expect(matchingExcept).toHaveBeenCalledWith("sex");
    expect(options.sex).toEqual([
      { value: "female", count: 0 },
      { value: "male", count: 1 },
      { value: "not_recorded", count: 0 },
    ]);
    expect(options.age.map(({ value }) => value)).toEqual([
      "juvenile",
      "adult",
      "old_adult",
    ]);
    expect(
      orderFacetValues("condition", [
        "not_recorded",
        "fair",
        "excellent",
        "good",
      ]),
    ).toEqual(["excellent", "good", "fair", "not_recorded"]);
    expect(
      orderFacetValues("preparation", ["other", "simmering", "burial"]),
    ).toEqual(["burial", "simmering", "other"]);
  });

  it("offers the recorded range as whole-number placeholders", () => {
    expect(
      measurementBounds([
        specimen("male", "adult", 35.6),
        specimen("male", "adult", null),
        specimen("male", "adult", 229.2),
      ]),
    ).toEqual({ length: [35, 230], mass: null });
  });

  it("counts and removes active choices one chip at a time", () => {
    const filters = {
      ...clearedFeatureFilters,
      sex: ["male"],
      age: ["adult", "juvenile"],
      lengthMin: 200,
    };
    expect(activeFilterCount(filters)).toBe(4);
    const onChange = vi.fn();
    const chips = featureFilterChips(filters, onChange);
    expect(chips.map(({ label }) => label)).toEqual([
      "Sex: Male",
      "Age: Adult",
      "Age: Juvenile",
      "Length at least: 200 mm",
    ]);
    chips[1]!.clear();
    expect(onChange).toHaveBeenLastCalledWith({
      ...filters,
      age: ["juvenile"],
    });
    chips[3]!.clear();
    expect(onChange).toHaveBeenLastCalledWith({ ...filters, lengthMin: null });
  });
});
