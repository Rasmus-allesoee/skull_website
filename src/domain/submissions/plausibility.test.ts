import { describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";

import { rulesConfig } from "../../../tests/fixtures/submissions/repository";
import {
  assessPlausibility,
  buildReferenceRanges,
  referenceWindow,
} from "./plausibility";

const ranges = buildReferenceRanges(getCollection());

describe("reference ranges", () => {
  it("summarizes published values at every rank", () => {
    expect(ranges.specimen_count).toBe(18);
    const skull = ranges.measurements.skull_length_mm!;
    expect(skull.taxon?.["TAX-0015"]).toEqual({
      count: 1,
      min: 164,
      max: 164,
      median: 164,
    });
    expect(skull.class?.Mammalia).toEqual(
      expect.objectContaining({ count: 12, min: 36, max: 230 }),
    );
    expect(skull.class?.Aves).toEqual(
      expect.objectContaining({ count: 6, min: 84, max: 178, median: 106.5 }),
    );
    expect(ranges.measurements.bill_length_mm?.class?.Mammalia).toBeUndefined();
  });

  it("is deterministic", () => {
    expect(JSON.stringify(buildReferenceRanges(getCollection()))).toBe(
      JSON.stringify(ranges),
    );
  });
});

describe("plausibility", () => {
  const harbourSeal = {
    taxonId: "TAX-0012",
    genusName: "Phoca",
    familyName: "Phocidae",
    orderName: "Carnivora",
    className: "Mammalia",
  };

  it("uses the nearest rank with at least three specimens", () => {
    const window = referenceWindow(
      "skull_length_mm",
      harbourSeal,
      ranges,
      rulesConfig,
    );
    expect(window).toEqual(
      expect.objectContaining({ level: "taxon", name: "TAX-0012" }),
    );
    expect(window!.low).toBeCloseTo(170 / 1.25);
    expect(window!.high).toBeCloseTo(230 * 1.25);

    const lynx = {
      ...harbourSeal,
      taxonId: null,
      genusName: "Lynx",
      familyName: "Felidae",
    };
    expect(
      referenceWindow("skull_length_mm", lynx, ranges, rulesConfig)?.level,
    ).toBe("order");
    expect(
      referenceWindow(
        "skull_length_mm",
        {
          taxonId: null,
          genusName: null,
          familyName: null,
          orderName: null,
          className: "Reptilia",
        },
        ranges,
        rulesConfig,
      ),
    ).toBeNull();
  });

  it("separates plausible values, unit slips and outliers", () => {
    expect(
      assessPlausibility(
        "skull_length_mm",
        200,
        harbourSeal,
        ranges,
        rulesConfig,
      )?.kind,
    ).toBe("plausible");
    expect(
      assessPlausibility(
        "skull_length_mm",
        20.5,
        harbourSeal,
        ranges,
        rulesConfig,
      ),
    ).toEqual(
      expect.objectContaining({
        kind: "unit_slip",
        suggestion: 205,
        from: "cm",
      }),
    );
    expect(
      assessPlausibility(
        "skull_mass_g",
        0.21,
        harbourSeal,
        ranges,
        rulesConfig,
      ),
    ).toEqual(
      expect.objectContaining({
        kind: "unit_slip",
        suggestion: 210,
        from: "kg",
      }),
    );
    expect(
      assessPlausibility(
        "skull_length_mm",
        1000,
        harbourSeal,
        ranges,
        rulesConfig,
      )?.kind,
    ).toBe("outside_range");
  });
});
