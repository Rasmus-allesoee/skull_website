import { expect, it } from "vitest";
import { getEligibleSkullComparisons } from "@/data/comparison";
import { lengthExtremes } from "./comparisonSuggestions";
it("compares the extremes of recorded physical lengths independently of order", () => {
  const records = getEligibleSkullComparisons();
  const physical = records.filter((r) => r.kind === "specimen");
  const lengths = physical.map((r) => r.measurements.skullLength.value!);
  expect(
    lengthExtremes(records.toReversed())?.map(
      (id) => physical.find((r) => r.id === id)?.measurements.skullLength.value,
    ),
  ).toEqual([Math.min(...lengths), Math.max(...lengths)]);
  expect(lengthExtremes(physical.slice(0, 1))).toBeNull();
});
