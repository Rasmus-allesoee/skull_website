import { getMeasuredValue } from "@/domain/comparison/scale";
import type { SkullComparisonRecord } from "@/domain/comparison/types";

export function lengthExtremes(records: SkullComparisonRecord[]) {
  const physical = records.filter((record) => record.kind === "specimen");
  const byLength = physical
    .filter(
      (record) => getMeasuredValue(record.measurements.skullLength) !== null,
    )
    .toSorted(
      (first, second) =>
        getMeasuredValue(first.measurements.skullLength)! -
          getMeasuredValue(second.measurements.skullLength)! ||
        first.id.localeCompare(second.id),
    );
  return byLength.length >= 2 ? [byLength[0]!.id, byLength.at(-1)!.id] : null;
}
