import type { SizeRank } from "./compare";
import type { ReferenceGroup } from "./types";

/** A group's name: “Adult males”, “Females, 1–2 years”, “Adults, both sexes”. */
export function groupLabel({
  sex,
  ageGroup,
  ageLabel,
}: Pick<ReferenceGroup, "sex" | "ageGroup" | "ageLabel">): string {
  // Young skulls grow fast, so their exact age matters more than “young”.
  if (ageGroup === "juvenile") {
    const sexes = { male: "Males", female: "Females", mixed: "Both sexes" };
    const age = ageLabel.charAt(0).toLowerCase() + ageLabel.slice(1);
    return `${sexes[sex]}, ${age}`;
  }
  if (sex === "mixed")
    return ageGroup === "adult" ? "Adults, both sexes" : "Both sexes";
  if (ageGroup === "adult") return `Adult ${sex}s`;
  return sex === "male" ? "Males" : "Females";
}

/** Completes “Larger than …”: “all 107”, “84%”, “≈84%” or “none”. */
export function rankLabel({ kind, share }: SizeRank, n: number | null): string {
  if (kind === "all") return `all ${n}`;
  if (kind === "none") return "none";
  const percent = Math.round(share * 100);
  if (percent < 1) return "<1%";
  if (percent > 99) return ">99%";
  return `${kind === "estimated" ? "≈" : ""}${percent}%`;
}
