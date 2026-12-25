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
  type StatisticsState,
  type Trends,
} from "./collectionState";

export const formatPercent = (share: number) => `${Math.round(share * 100)}%`;

/** “+37%” or “−12%” against the class trend. */
export function formatRelative(ratio: number) {
  const percent = Math.round((ratio - 1) * 100);
  return `${percent > 0 ? "+" : percent < 0 ? "−" : ""}${Math.abs(percent)}%`;
}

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
      const relative = relativeMass(skull, trends);
      return `${formatValue(skull.mass!)} g${relative === null ? "" : ` · ${formatRelative(relative)}`}`;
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
  for (const { label, low, high, rank } of standing.marks) {
    facts[label] = `larger than ${rank}`;
    if (brief) continue;
    facts[`${label}, typical`] =
      `${formatRange(Math.round(low * 10) / 10, high)} mm`;
  }
  return facts;
}

const measured = (value: number | null, unit: string) =>
  value === null ? null : `${formatValue(value)} ${unit}`;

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
  const relative = relativeMass(skull, trends);
  const ratio = ratioOf(skull);
  return [
    tip(title, {
      Length: measured(skull.length, "mm"),
      Width: measured(skull.width, "mm"),
      Weight: measured(skull.mass, "g"),
      ...(view === "weight" && relative !== null
        ? {
            [`Usual for ${skull.classSlug} this long`]: `${formatValue(Math.round(skull.mass! / relative))} g`,
          }
        : {}),
      ...(view === "shape" && ratio !== null
        ? { "Width ÷ length": formatPercent(ratio) }
        : {}),
    }),
    who,
  ].join("\n");
}
