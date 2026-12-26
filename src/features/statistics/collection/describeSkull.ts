import type { StatisticsSkull } from "@/data/collectionStatistics";
import { humanizeToken } from "@/domain/content/display";
import {
  standingMeasures,
  type MeasureId,
  type Standing,
} from "@/domain/statistics/collection";

import { formatRange, formatValue, tip } from "../format";
import {
  ratioOf,
  relativeMass,
  usualMass,
  type StatisticsState,
  type Trends,
} from "./collectionState";

export const formatPercent = (share: number) => `${Math.round(share * 100)}%`;

/** “43% heavier” or “12% lighter” than usual for its class and length. */
export function formatRelative(ratio: number) {
  const percent = Math.round((ratio - 1) * 100);
  if (percent === 0) return "As usual";
  return `${Math.abs(percent)}% ${percent > 0 ? "heavier" : "lighter"}`;
}

/** A calculated weight, with a decimal only where grams are too coarse. */
export const formatUsualMass = (mass: number) =>
  `${formatValue(mass < 10 ? mass : Math.round(mass))} g`;

/** “Old adult male” or “Juvenile, sex not known”. */
export function describeAge({ sex, ageClass }: StatisticsSkull) {
  const age =
    ageClass === "indeterminate" ? "Age not known" : humanizeToken(ageClass);
  return sex === "male" || sex === "female"
    ? `${age} ${sex}`
    : `${age}, sex not known`;
}

type Shown = Pick<StatisticsState, "view" | "measure" | "against">;

/** The one number below a photograph. */
export function valueText(
  skull: StatisticsSkull,
  { view, measure, against }: Shown,
  trends: Trends,
): string {
  switch (view) {
    case "species":
      return skull.standings[measure]?.positions[against].rank ?? "";
    case "size":
      return `${formatValue(skull.length!)} mm`;
    case "weight": {
      const usual = usualMass(skull, trends);
      return `${formatValue(skull.mass!)} g${usual === null ? "" : `, usually ${formatUsualMass(usual)}`}`;
    }
    case "shape":
      return formatPercent(ratioOf(skull)!);
  }
}

/** Tooltip facts for one measurement against its species. */
export function standingFacts(
  standing: Standing,
  measure: MeasureId,
): Record<string, string> {
  const facts: Record<string, string> = {
    [standingMeasures[measure].label]:
      `${standing.approximate ? "≈ " : ""}${formatValue(standing.value)} mm`,
  };
  // Several age steps would make the note taller than it is useful.
  const brief = standing.marks.length > 2;
  for (const { label, low, high } of standing.marks)
    facts[brief ? label : `${label}, typical`] =
      `${formatRange(Math.round(low * 10) / 10, high)} mm`;
  if (!brief)
    for (const { label, rank } of standing.marks)
      facts[label] = `larger than ${rank}`;
  return facts;
}

const measured = (value: number | null, unit: string) =>
  value === null ? null : `${formatValue(value)} ${unit}`;

/** The weight of similar skulls and the difference from it. */
export function weightFacts(
  skull: StatisticsSkull,
  trends: Trends,
): Record<string, string | null> {
  const usual = usualMass(skull, trends);
  const relative = relativeMass(skull, trends);
  return usual === null || relative === null
    ? {}
    : {
        [`Usual for ${skull.classSlug} this long`]: formatUsualMass(usual),
        Difference: formatRelative(relative),
      };
}

export function skullTip(
  skull: StatisticsSkull,
  state: Shown,
  trends: Trends,
): string {
  const { view, measure } = state;
  const title = skull.href ? `${skull.name} · ${skull.id}` : skull.name;
  const who = skull.href ? describeAge(skull) : "Entered on this page";
  if (view === "species") {
    const standing = skull.standings[measure]!;
    const regions = [...new Set(standing.marks.map(({ region }) => region))];
    return [
      tip(title, standingFacts(standing, measure)),
      `${who}${standing.againstAdults ? ", compared with adults" : ""}`,
      `Reference skulls: ${regions.join(", ")}`,
    ].join("\n");
  }
  const ratio = ratioOf(skull);
  return [
    tip(title, {
      Length: measured(skull.length, "mm"),
      Width: measured(skull.width, "mm"),
      Weight: measured(skull.mass, "g"),
      ...(view === "weight" ? weightFacts(skull, trends) : {}),
      ...(view === "shape" && ratio !== null
        ? { "Width ÷ length": formatPercent(ratio) }
        : {}),
    }),
    who,
  ].join("\n");
}
