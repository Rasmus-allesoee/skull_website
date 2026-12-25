import { describe, expect, it } from "vitest";

import { ValidationError, type MeasurementKey } from "@/domain/content/types";

import { compareSpecimen, type SkullStatistics } from "./compare";
import { combineStrata, compileSkullReferences } from "./compile";
import { rankLabel } from "./describe";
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
  details: Partial<Pick<Specimen, "ageClass">> & {
    country?: string;
    width?: number;
  } = {},
): Specimen {
  const missing = { status: "not_recorded", value: null, unit: "mm" } as const;
  const measured = (value: number) =>
    ({ status: "measured", value, unit: "mm" }) as const;
  return {
    ageClass: details.ageClass ?? "adult",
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

  it("keeps the limits of combined subgroups only when all are printed", () => {
    const part = { label: "part", n: 20, mean: 100, sd: 4 };
    const measure = (
      ...strata: (typeof part & { min?: number; max?: number })[]
    ) => ({
      condylobasalLength: {
        fit: "same" as const,
        source_label: "CBL",
        strata,
      },
    });
    const { groups } = compile(
      sample("a", "male", {
        measurements: measure(
          { ...part, min: 92, max: 107 },
          { ...part, min: 90, max: 105 },
        ),
      }),
      sample("b", "female", {
        measurements: measure({ ...part, min: 92, max: 107 }, part),
      }),
    );
    expect(groups.map(({ min, max }) => [min, max])).toEqual([
      [90, 107],
      [null, null],
    ]);
  });

  it("turns every printed kind of spread into a deviation", () => {
    const measure = (spread: {
      se?: number;
      cv?: number;
      variance?: number;
    }) => ({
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
      sample("c", "mixed", { measurements: measure({ variance: 16 }) }),
    );
    expect(groups.map((group) => group.sd)).toEqual([5, 3, 4]);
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

  it("always shows both sexes and estimates a rank in each", () => {
    const { rows } = ready(compareSpecimen(taxon, specimen(114), references));
    expect(
      rows[0]!.lanes.map(({ group, rank }) => [
        group.sex,
        rankLabel(rank, group.n),
      ]),
    ).toEqual([
      ["male", "≈84%"],
      ["female", ">99%"],
    ]);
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

  it("compares a Danish skull with southern Sweden before Central Europe", () => {
    const near = compile(
      sample("czechia", "male", { n: 400, region: "Czech Republic" }),
      sample("sweden", "male", {
        region: "Southern Sweden",
        area: "south_scandinavia",
      }),
    );
    const region = (country: string) =>
      ready(compareSpecimen(taxon, specimen(100, { country }), near)).rows[0]!
        .lanes[0]!.group.region;
    expect(region("DK")).toBe("Southern Sweden");
    expect(region("DE")).toBe("Czech Republic");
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

  it("keeps separate sexes beside adults that are printed together", () => {
    const { rows } = ready(
      compareSpecimen(
        taxon,
        specimen(100),
        compile(
          sample("adults", "mixed", { n: 65, age_label: "Over 1 year" }),
          sample("male", "male", { n: 20, age_group: "unspecified" }),
          sample("female", "female", { n: 16, age_group: "unspecified" }),
        ),
      ),
    );
    expect(rows[0]!.lanes.map((lane) => lane.group.sex)).toEqual([
      "male",
      "female",
      "mixed",
    ]);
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
  });

  it("counts a rank among enough individual skulls and stops at their limits", () => {
    const build = compile(
      sample("many", "female", {
        skull_columns: ["condylobasalLength"],
        fit: { condylobasalLength: "same" },
        skulls: Array.from({ length: 40 }, (_, index) => [80 + index]),
      }),
    );
    const rank = (length: number) => {
      const [lane] = ready(compareSpecimen(taxon, specimen(length), build))
        .rows[0]!.lanes;
      return rankLabel(lane!.rank, lane!.group.n);
    };
    expect([125, 90, 70].map(rank)).toEqual(["all 40", "26%", "none"]);
  });

  describe("length and width together", () => {
    const measured = (mean: number, sd: number) => ({
      fit: "same" as const,
      source_label: "printed",
      n: 30,
      mean,
      sd,
    });
    const averages = {
      condylobasalLength: measured(100, 4),
      skullWidth: measured(50, 2),
    };
    const ovals = (...samples: Sample[]) =>
      ready(
        compareSpecimen(
          taxon,
          specimen(100, { width: 50 }),
          compile(...samples),
        ),
      )
        .scatter!.regions.flatMap((region) => region.ovals)
        .map(({ tilt, correlation }) => [tilt, Number(correlation.toFixed(2))]);

    it("prefers a printed correlation over the general estimate", () => {
      expect(
        ovals(
          sample("printed", "male", {
            measurements: averages,
            correlations: [
              { between: ["skullWidth", "condylobasalLength"], r: 0.3 },
            ],
          }),
          sample("unprinted", "female", { measurements: averages }),
        ),
      ).toEqual([
        ["published", 0.3],
        ["estimated", 0.6],
      ]);
    });

    it("measures the correlation when every skull is known", () => {
      expect(
        ovals(
          sample("skulls", "male", {
            skull_columns: ["condylobasalLength", "skullWidth"],
            fit: { condylobasalLength: "same", skullWidth: "same" },
            skulls: Array.from({ length: 12 }, (_, index) => [
              90 + index,
              45 + index / 2,
            ]),
          }),
        ),
      ).toEqual([["measured", 1]]);
    });

    it("draws every region and marks the nearest one", () => {
      const references = compile(
        sample("poland", "male", { measurements: averages }),
        sample("japan", "mixed", {
          measurements: averages,
          region: "Japan",
          area: "east_asia",
        }),
        sample("few", "male", {
          region: "Bremen",
          skull_columns: ["condylobasalLength", "skullWidth"],
          fit: { condylobasalLength: "same", skullWidth: "same" },
          skulls: [[101, 51]],
        }),
      );
      const places = (country: string) =>
        ready(
          compareSpecimen(
            taxon,
            specimen(100, { width: 50, country }),
            references,
          ),
        ).scatter!.regions.map(({ region, nearest, ovals, samples }) => [
          region,
          nearest,
          ovals.length,
          samples.length,
        ]);
      expect(places("DK")).toEqual([
        ["Poland", true, 1, 0],
        ["Japan", false, 1, 0],
        [null, false, 0, 1],
      ]);
      // Both sexes are always compared, so Polish males stay in the lanes.
      expect(places("JP").map(([region]) => region)).toContain("Poland");
    });

    it("shows a young skull only its own age in distant regions", () => {
      const young = { age_group: "juvenile", age_label: "Under 1 year" };
      const pair = (id: string, place: Partial<Sample>) => [
        sample(id, "male", { measurements: averages, ...place }),
        sample(`${id}-young`, "male", {
          measurements: averages,
          ...place,
          ...(young as Partial<Sample>),
        }),
      ];
      const { scatter } = ready(
        compareSpecimen(
          taxon,
          specimen(100, { width: 50, ageClass: "juvenile" }),
          compile(
            ...pair("near", {}),
            ...pair("far", { region: "Greece", area: "southern_europe" }),
          ),
        ),
      );
      expect(
        scatter!.regions.map(({ region, ovals }) => [
          region,
          ovals.map(({ group }) => group.ageGroup),
        ]),
      ).toEqual([
        ["Poland", ["juvenile", "adult"]],
        ["Greece", ["juvenile"]],
      ]);
    });

    it("takes both measurements of an oval from the same skulls", () => {
      const { scatter } = ready(
        compareSpecimen(
          taxon,
          specimen(100, { width: 50 }),
          compile(
            // Larger, but without widths.
            sample("lengths", "male", { n: 300 }),
            sample("both", "male", { measurements: averages, region: "B" }),
          ),
        ),
      );
      expect(scatter!.regions.map(({ region }) => region)).toEqual(["B"]);
    });
  });

  it("prefers the mainland to a larger island sample next to it", () => {
    const greece = { region: "Greece", area: "southern_europe" } as const;
    const islands = {
      region: "Aegean Islands",
      area: "mediterranean_islands",
      n: 300,
    } as const;
    const { rows } = ready(
      compareSpecimen(
        taxon,
        specimen(100),
        compile(
          sample("islands", "male", islands),
          sample("mainland", "male", greece),
        ),
      ),
    );
    expect(rows[0]!.lanes.map(({ group }) => group.region)).toEqual(["Greece"]);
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
