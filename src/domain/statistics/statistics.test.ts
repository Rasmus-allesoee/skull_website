import { describe, expect, it } from "vitest";

import { ValidationError, type MeasurementKey } from "@/domain/content/types";

import { compareSpecimen, type SkullStatistics } from "./compare";
import { combineStrata, compileSkullReferences } from "./compile";
import { headline, standout } from "./describe";
import { skullReferenceSchema, type SkullReferenceSource } from "./schema";

type Sample = SkullReferenceSource["samples"][number];
type Specimen = Parameters<typeof compareSpecimen>[1];

const taxon = { taxonId: "TAX-0001", rank: "species" } as const;

function sample(
  id: string,
  sex: Sample["sex"],
  values: Partial<Sample> & { n?: number; mean?: number; sd?: number } = {},
): Sample {
  const { n = 30, mean = 100, sd = 4, ...rest } = values;
  return {
    sample_id: id,
    taxon_id: "TAX-0001",
    sex,
    age_group: "adult",
    age_label: "Adult",
    region: "Poland",
    area: "central_europe",
    ...(rest.skulls || rest.measurements
      ? {}
      : {
          measurements: {
            condylobasalLength: {
              fit: "same" as const,
              source_label: "CBL",
              n,
              mean,
              sd,
            },
          },
        }),
    ...rest,
  };
}

function source(...samples: Sample[]): SkullReferenceSource {
  return {
    reference_id: "REF-0001",
    kind: "article",
    authors: "Author, A.",
    year: 2000,
    title: "Skulls",
    container: "Journal 1: 1–2",
    url: "https://example.org/skulls",
    licence: "not_stated",
    accessed: "2026-12-23",
    read_from: "Table 1",
    samples,
  };
}

const compile = (...samples: Sample[]) =>
  compileSkullReferences([source(...samples)], new Set(["TAX-0001"]));

function specimen(
  length: number,
  details: Partial<Pick<Specimen, "ageClass" | "sex">> & {
    country?: string;
    width?: number;
  } = {},
): Specimen {
  const missing = { status: "not_recorded", value: null, unit: "mm" } as const;
  const measured = (value: number) =>
    ({ status: "measured", value, unit: "mm" }) as const;
  return {
    ageClass: details.ageClass ?? "adult",
    sex: details.sex ?? "not_recorded",
    location: { countryCode: details.country ?? "DK" },
    measurements: new Proxy({} as Specimen["measurements"], {
      get: (_, key: MeasurementKey) =>
        key === "condylobasalLength"
          ? measured(length)
          : key === "skullWidth" && details.width
            ? measured(details.width)
            : missing,
    }),
  } as Specimen;
}

function ready(result: ReturnType<typeof compareSpecimen>): SkullStatistics {
  if (result.status !== "ready") throw new Error(result.status);
  return result.statistics;
}

describe("reference compilation", () => {
  it("combines printed subgroups as if every skull had been pooled", () => {
    const groups = [
      [10, 12, 14],
      [20, 22, 24, 26],
    ];
    const describeGroup = (values: number[]) => {
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const sd = Math.sqrt(
        values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1),
      );
      return { n: values.length, mean, sd };
    };
    const pooled = describeGroup(groups.flat());
    const combined = combineStrata(groups.map(describeGroup));
    expect(combined.n).toBe(7);
    expect(combined.mean).toBeCloseTo(pooled.mean, 2);
    expect(combined.sd).toBeCloseTo(pooled.sd, 2);
  });

  it("turns standard errors and variation coefficients into deviations", () => {
    const measure = (spread: { se?: number; cv?: number }) => ({
      condylobasalLength: {
        fit: "same" as const,
        source_label: "CBL",
        n: 25,
        mean: 100,
        ...spread,
      },
    });
    const { groups } = compile(
      sample("a", "male", { measurements: measure({ se: 1 }) }),
      sample("b", "female", { measurements: measure({ cv: 3 }) }),
    );
    expect(groups.map((group) => group.sd)).toEqual([5, 3]);
  });

  it("rejects a standard error entered as a standard deviation", () => {
    expect(() => compile(sample("a", "male", { sd: 0.37 }))).toThrow(
      ValidationError,
    );
  });

  it("rejects an unknown taxon", () => {
    expect(() =>
      compile(sample("a", "male", { taxon_id: "TAX-9999" })),
    ).toThrow(ValidationError);
  });

  it("rejects counts that do not reproduce the printed total and mean", () => {
    const counts = (n: number, mean: number) =>
      skullReferenceSchema.safeParse(
        source(
          sample("a", "mixed", {
            measurements: {
              condylobasalLength: {
                fit: "same",
                source_label: "CBL",
                bin_width: 1,
                bins: [
                  { at: 10, n: 1 },
                  { at: 11, n: 3 },
                ],
                printed: { n, mean },
              },
            },
          }),
        ),
      ).success;
    expect(counts(4, 10.75)).toBe(true);
    expect(counts(5, 10.75)).toBe(false);
    expect(counts(4, 11.2)).toBe(false);
  });
});

describe("specimen comparison", () => {
  const references = compile(
    sample("male", "male", { mean: 110 }),
    sample("female", "female", { mean: 100 }),
  );

  it("always shows both sexes and marks the specimen's own", () => {
    const { rows } = ready(
      compareSpecimen(taxon, specimen(117, { sex: "male" }), references),
    );
    expect(
      rows[0]!.lanes.map((lane) => [lane.group.sex, lane.matches, lane.tier]),
    ).toEqual([
      ["male", true, "large"],
      ["female", false, "very_large"],
    ]);
    expect(headline(rows)).toBe(
      "At 117 mm, its condylobasal length is larger than average for adult males.",
    );
  });

  it("answers for both sexes when the sex is unknown", () => {
    const { rows } = ready(compareSpecimen(taxon, specimen(105), references));
    expect(headline(rows)).toBe(
      "At 105 mm, its condylobasal length is smaller than average for adult males and larger than average for adult females.",
    );
  });

  it("says a shared answer once", () => {
    const { rows } = ready(
      compareSpecimen(
        taxon,
        specimen(100),
        compile(sample("male", "male"), sample("female", "female")),
      ),
    );
    expect(headline(rows)).toContain(
      "about average for both adult males and adult females.",
    );
  });

  it("compares a young skull with adults only when nothing younger exists", () => {
    const young = specimen(90, { ageClass: "juvenile" });
    expect(ready(compareSpecimen(taxon, young, references)).ageComparison).toBe(
      "young_against_adults",
    );
    const withYoung = ready(
      compareSpecimen(
        taxon,
        young,
        compile(
          sample("male", "male", { mean: 110 }),
          sample("pup", "mixed", {
            mean: 90,
            age_group: "juvenile",
            age_label: "Under 1 year",
          }),
          sample("yearling", "mixed", {
            mean: 97,
            age_group: "juvenile",
            age_label: "1–2 years",
          }),
        ),
      ),
    );
    expect(withYoung.ageComparison).toBe("same_age");
    expect(withYoung.rows[0]!.lanes.map((lane) => lane.group.ageLabel)).toEqual(
      ["Under 1 year", "1–2 years", "Adult"],
    );
    expect(headline(withYoung.rows)).toContain(
      "about average for young skulls of both sexes",
    );
  });

  it("prefers the nearest population over a larger distant one", () => {
    const { rows } = ready(
      compareSpecimen(
        taxon,
        specimen(100, { country: "GR" }),
        compile(
          sample("poland", "male", { n: 300 }),
          sample("greece", "male", {
            n: 12,
            region: "Greece",
            area: "southern_europe",
          }),
        ),
      ),
    );
    expect(rows[0]!.lanes.map((lane) => lane.group.region)).toEqual(["Greece"]);
  });

  it("takes both sexes from one place when several are equally near", () => {
    const { rows } = ready(
      compareSpecimen(
        taxon,
        specimen(100),
        compile(
          sample("a-male", "male", { n: 23, region: "A" }),
          sample("a-female", "female", { n: 15, region: "A" }),
          sample("b-male", "male", { n: 21, region: "B" }),
          sample("b-female", "female", { n: 18, region: "B" }),
        ),
      ),
    );
    expect(new Set(rows[0]!.lanes.map((lane) => lane.group.region)).size).toBe(
      1,
    );
  });

  it("draws a few single skulls without claiming a typical range", () => {
    const { rows } = ready(
      compareSpecimen(
        taxon,
        specimen(100, { width: 50 }),
        compile(
          sample("few", "mixed", {
            skull_columns: ["condylobasalLength", "skullWidth"],
            fit: { condylobasalLength: "same", skullWidth: "same" },
            skulls: [
              [98, 49],
              [104, null],
            ],
          }),
        ),
      ),
    );
    expect(rows.map((row) => [row.lanes.length, row.singles.length])).toEqual([
      [0, 2],
      [0, 1],
    ]);
    expect(headline(rows)).toBeNull();
  });

  it("ranks a value only among enough individual skulls", () => {
    const skulls = Array.from({ length: 40 }, (_, index) => [80 + index]);
    const { rows } = ready(
      compareSpecimen(
        taxon,
        specimen(125),
        compile(
          sample("many", "female", {
            skull_columns: ["condylobasalLength"],
            fit: { condylobasalLength: "same" },
            skulls,
          }),
        ),
      ),
    );
    expect(rows[0]!.lanes[0]).toMatchObject({
      tier: "above_all",
      smallerShare: 1,
    });
  });

  it("names another measurement only when it is unusual for every sex", () => {
    const widths = (mean: number) => ({
      condylobasalLength: {
        fit: "same" as const,
        source_label: "CBL",
        n: 30,
        mean: 100,
        sd: 4,
      },
      skullWidth: {
        fit: "same" as const,
        source_label: "ZB",
        n: 30,
        mean,
        sd: 2,
      },
    });
    const build = compile(
      sample("male", "male", { measurements: widths(60) }),
      sample("female", "female", { measurements: widths(50) }),
    );
    const at = (width: number) =>
      standout(
        ready(compareSpecimen(taxon, specimen(100, { width }), build)).rows,
      );
    expect(at(55.5)).toBeNull();
    expect(at(40)).toBe(
      "Its maximum skull width of 40 mm stands out as unusually small.",
    );
  });

  it("does not compare skulls identified above species", () => {
    expect(
      compareSpecimen({ ...taxon, rank: "genus" }, specimen(100), references),
    ).toEqual({ status: "identified_above_species" });
    expect(
      compareSpecimen(
        { ...taxon, taxonId: "TAX-0002" },
        specimen(100),
        references,
      ),
    ).toEqual({ status: "no_reference" });
  });
});
