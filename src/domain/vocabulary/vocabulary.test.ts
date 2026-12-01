import { describe, expect, it } from "vitest";

import {
  defleshingMethods,
  degreasingAgents,
  specimenSourceSchema,
  whiteningMethods,
} from "@/domain/content/sources";
import { acquisitionSources } from "@/domain/content/vocabulary";

import {
  acquisitionSourceChoices,
  defleshingChoices,
  degreasingChoices,
  whiteningChoices,
} from "./choices";
import { countryCodes, isCountryCode } from "./countries";
import { ageClassCriteria, conditionCriteria } from "./criteria";

const values = (choices: readonly { value: string }[]) =>
  choices.map((choice) => choice.value);

describe("shared vocabulary", () => {
  it("offers exactly the canonical controlled values", () => {
    const shape = specimenSourceSchema.shape;
    expect(values(ageClassCriteria)).toEqual(shape.age_class.unwrap().options);
    expect(values(conditionCriteria)).toEqual(shape.condition.unwrap().options);
    expect(values(acquisitionSourceChoices).sort()).toEqual(
      [...acquisitionSources].sort(),
    );
    expect(values(defleshingChoices)).toEqual([...defleshingMethods]);
    expect(values(degreasingChoices)).toEqual([...degreasingAgents]);
    expect(values(whiteningChoices)).toEqual([...whiteningMethods]);
  });

  it("numbers the condition scale from 1 to 5", () => {
    expect(conditionCriteria.map((criterion) => criterion.scale)).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });
});

describe("country codes", () => {
  it("lists every ISO 3166-1 alpha-2 code once, plus Kosovo", () => {
    expect(countryCodes).toHaveLength(250);
    expect(new Set(countryCodes).size).toBe(250);
    expect([...countryCodes]).toEqual([...countryCodes].sort());
    for (const code of ["DK", "SE", "NO", "GB", "XK"]) {
      expect(isCountryCode(code)).toBe(true);
    }
    for (const code of ["UK", "EU", "dk", "XX", "unknown"]) {
      expect(isCountryCode(code)).toBe(false);
    }
  });

  it("names every code in English", () => {
    const names = new Intl.DisplayNames(["en"], {
      type: "region",
      fallback: "none",
    });
    for (const code of countryCodes) {
      expect(names.of(code), code).toBeTruthy();
    }
  });
});
