import { describe, expect, it } from "vitest";

import {
  countedSex,
  expectedMass,
  fitWeightTrend,
  isOutstanding,
  standingFrom,
  typicalBars,
} from "./collection";
import { deviationsAt, normalShare, type ComparisonLane } from "./compare";
import type { ReferenceGroup } from "./types";

function lane(
  value: number,
  mean: number,
  group: Partial<ReferenceGroup> = {},
): ComparisonLane {
  return {
    group: {
      sex: "male",
      ageGroup: "adult",
      ageLabel: "Adult",
      region: "Poland",
      n: 30,
      mean,
      sd: 5,
      ...group,
    } as ReferenceGroup,
    range: { low: mean - 10, high: mean + 10 },
    rank: { kind: "estimated", share: normalShare((value - mean) / 5) },
    smallSample: false,
  };
}
const measurement = { key: "skullLength", value: 100 } as const;
const adult = { sex: "not_recorded", ageClass: "adult" } as const;
const pair = [lane(100, 105), lane(100, 90, { sex: "female" })];

describe("position of a skull in its species", () => {
  it("uses the skull's own sex when it is known", () => {
    const { positions } = standingFrom(measurement, pair, {
      ...adult,
      sex: "female",
    })!;
    expect(positions.own).toEqual(positions.female);
    expect(positions.own.deviations).toBeCloseTo(2, 6);
    expect(positions.male.deviations).toBeCloseTo(-1, 6);
  });

  it("counts both sexes equally when the sex is not known", () => {
    const { positions, marks } = standingFrom(measurement, pair, adult)!;
    const share = (normalShare(-1) + normalShare(2)) / 2;
    expect(normalShare(positions.own.deviations)).toBeCloseTo(share, 5);
    expect(positions.own.rank).toBe(`≈${Math.round(share * 100)}%`);
    // Larger samples do not weigh more, so no sex is favoured.
    const uneven = [
      lane(100, 105, { n: 900 }),
      lane(100, 90, { sex: "female", n: 5 }),
    ];
    expect(
      standingFrom(measurement, uneven, adult)!.positions.own.deviations,
    ).toBeCloseTo(positions.own.deviations, 6);
    expect(marks.map(({ sex }) => sex)).toEqual(["male", "female"]);
  });

  it("shows both sexes and names the one that counts", () => {
    const male = standingFrom(measurement, pair, { ...adult, sex: "male" })!;
    expect(typicalBars(male)).toEqual([
      { sex: "male", low: 95, high: 115 },
      { sex: "female", low: 80, high: 100 },
    ]);
    expect(countedSex(male, "own")).toBe("male");
    expect(countedSex(male, "female")).toBe("female");
    expect(countedSex(standingFrom(measurement, pair, adult)!, "own")).toBe(
      "mixed",
    );
  });

  it("calls no skull unusual that is typical for one of the two sexes", () => {
    const against = (value: number) =>
      standingFrom(
        { ...measurement, value },
        [lane(value, 105), lane(value, 70, { sex: "female" })],
        adult,
      )!;
    // Larger than nearly all skulls, yet inside the typical range of males.
    const typical = against(114.5);
    expect(typical.positions.own.rank).toBe("≈99%");
    expect(typical.positions.own.deviations).toBe(2);
    expect(isOutstanding(typical, "own")).toBe(false);
    expect(isOutstanding(against(115.5), "own")).toBe(true);
  });

  it("falls back to combined skulls where a source does not separate sexes", () => {
    const combined = [lane(100, 95, { sex: "mixed" })];
    const { positions } = standingFrom(measurement, combined, {
      ...adult,
      sex: "male",
    })!;
    expect(positions.own.deviations).toBeCloseTo(1, 6);
    expect(positions.female).toEqual(positions.own);
    // Separate sexes replace a combined sample beside them.
    const both = standingFrom(measurement, [...pair, ...combined], adult)!;
    expect(both.marks.map(({ sex }) => sex)).toEqual(["male", "female"]);
  });

  it("weighs the printed age steps of a young skull equally", () => {
    const young = (mean: number, ageLabel: string, sex = "mixed") =>
      lane(100, mean, {
        sex: sex as "mixed",
        ageGroup: "juvenile",
        ageLabel,
      });
    const lanes = [
      young(95, "Under 1 year"),
      young(105, "1–2 years", "male"),
      young(105, "1–2 years", "female"),
      lane(100, 140),
    ];
    const standing = standingFrom(measurement, lanes, {
      sex: "not_recorded",
      ageClass: "juvenile",
    })!;
    expect(standing.positions.own.deviations).toBeCloseTo(0, 5);
    expect(standing.againstAdults).toBe(false);
    expect(standing.marks).toHaveLength(3);
    // The age steps of one sex share its bar.
    const steps = standingFrom(
      measurement,
      [young(95, "Under 1 year", "male"), young(110, "1–2 years", "male")],
      { sex: "not_recorded", ageClass: "juvenile" },
    )!;
    expect(typicalBars(steps)).toEqual([{ sex: "male", low: 85, high: 120 }]);
  });

  it("never calls a young skull unusual because adults are larger", () => {
    const lanes = [lane(100, 130)];
    const young = standingFrom(measurement, lanes, {
      sex: "male",
      ageClass: "juvenile",
    })!;
    expect(young.againstAdults).toBe(true);
    expect(isOutstanding(young, "own")).toBe(false);
    expect(isOutstanding(standingFrom(measurement, lanes, adult)!, "own")).toBe(
      true,
    );
  });

  it("has no position without a typical range", () => {
    expect(standingFrom(measurement, [], adult)).toBeNull();
  });

  it("turns a share back into deviations", () => {
    for (const deviations of [-3, -1.2, 0, 0.4, 2.5])
      expect(deviationsAt(normalShare(deviations))).toBeCloseTo(deviations, 4);
  });
});

describe("weight against length", () => {
  it("recovers a power law and refuses too few skulls", () => {
    const skulls = [30, 60, 90, 150, 240].map((length) => ({
      length,
      mass: 0.00002 * length ** 3,
    }));
    const trend = fitWeightTrend(skulls)!;
    expect(trend.exponent).toBeCloseTo(3, 6);
    expect(expectedMass(trend, 100)).toBeCloseTo(20, 6);
    expect(fitWeightTrend(skulls.slice(1))).toBeNull();
    expect(
      fitWeightTrend(skulls.map(({ mass }) => ({ length: 50, mass }))),
    ).toBeNull();
  });
});
