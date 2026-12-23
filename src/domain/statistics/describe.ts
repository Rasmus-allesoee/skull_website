import type { ComparisonLane, ComparisonRow, SizeTier } from "./compare";
import type { ReferenceGroup } from "./types";

const headlineKeys = ["condylobasalLength", "skullLength", "mandibleLength"];

const isLarge = (tier: SizeTier) =>
  tier === "above_all" || tier === "very_large";
const isSmall = (tier: SizeTier) =>
  tier === "below_all" || tier === "very_small";

/** “adult males”, “young females”, “males” or “skulls of both sexes”. */
export function groupNoun(group: ReferenceGroup): string {
  const age =
    group.ageGroup === "adult"
      ? "adult "
      : group.ageGroup === "juvenile"
        ? "young "
        : "";
  if (group.sex === "mixed") return `${age}skulls of both sexes`;
  return `${age}${group.sex}s`;
}

/** The same group as a lane label: “Adult males”, “Adults, both sexes”. */
export function groupLabel(group: ReferenceGroup): string {
  if (group.sex !== "mixed") {
    const noun = groupNoun(group);
    return noun.charAt(0).toUpperCase() + noun.slice(1);
  }
  return {
    adult: "Adults, both sexes",
    juvenile: "Young, both sexes",
    unspecified: "Both sexes",
  }[group.ageGroup];
}

const tierPhrases: Record<SizeTier, string> = {
  above_all: "larger than all",
  very_large: "unusually large for",
  large: "larger than average for",
  average: "about average for",
  small: "smaller than average for",
  very_small: "unusually small for",
  below_all: "smaller than all",
};

/** Plain words for where a value falls, saying a shared answer only once. */
export function describeLanes(lanes: readonly ComparisonLane[]): string {
  const phrases = new Map<string, string[]>();
  for (const { tier, group } of lanes) {
    const noun = groupNoun(group);
    const counted = tier === "above_all" || tier === "below_all";
    const phrase = tierPhrases[tier];
    phrases.set(phrase, [
      ...(phrases.get(phrase) ?? []),
      counted ? `${group.n} ${noun}` : noun,
    ]);
  }
  return [...phrases]
    .map(([phrase, nouns]) =>
      nouns.length === 2
        ? `${phrase} ${phrase.endsWith("all") ? "" : "both "}${nouns.join(" and ")}`
        : `${phrase} ${nouns.join(", ")}`,
    )
    .join(" and ");
}

/** A short verdict for one lane, where the lane's label names the group. */
export function laneVerdict(lane: ComparisonLane): string {
  if (lane.tier === "above_all") return `Larger than all ${lane.group.n}`;
  if (lane.tier === "below_all") return `Smaller than all ${lane.group.n}`;
  if (lane.smallerShare !== null)
    return `Larger than ${Math.round(lane.smallerShare * 100)}%`;
  return {
    very_large: "Unusually large",
    large: "Larger than average",
    average: "About average",
    small: "Smaller than average",
    very_small: "Unusually small",
  }[lane.tier];
}

/** Lanes that answer “for its own kind”: its age, and its sex when known. */
function ownLanes(row: ComparisonRow): ComparisonLane[] {
  const sameAge = row.lanes.filter((lane) => lane.sameAge);
  const candidates = sameAge.length ? sameAge : row.lanes;
  const nearestAge = candidates.filter(
    (lane) => lane.group.ageLabel === candidates[0]?.group.ageLabel,
  );
  const separate = nearestAge.filter((lane) => lane.group.sex !== "mixed");
  const own = separate.filter((lane) => lane.matches);
  if (own.length) return own;
  return separate.length ? separate : nearestAge;
}

const lowerFirst = (value: string) =>
  value.charAt(0).toLowerCase() + value.slice(1);

/** The one-sentence answer above the charts, or null without ranges. */
export function headline(rows: readonly ComparisonRow[]): string | null {
  const row = headlineKeys
    .map((key) => rows.find((entry) => entry.key === key && entry.lanes.length))
    .find((entry) => entry !== undefined);
  if (!row) return null;
  return `At ${row.value} ${row.unit}, its ${lowerFirst(row.label)} is ${describeLanes(ownLanes(row))}.`;
}

/**
 * The most unusual other measurement, only when it is unusual in the same
 * direction for every group the specimen could belong to.
 */
export function standout(rows: readonly ComparisonRow[]): string | null {
  const used = headlineKeys.find((key) =>
    rows.some((entry) => entry.key === key && entry.lanes.length),
  );
  const candidates = rows.flatMap((row) => {
    if (row.key === used) return [];
    const lanes = ownLanes(row);
    if (!lanes.length) return [];
    const large = lanes.every((lane) => isLarge(lane.tier));
    const small = lanes.every((lane) => isSmall(lane.tier));
    if (!large && !small) return [];
    const distance = Math.min(
      ...lanes.map((lane) =>
        Math.abs((row.value - lane.group.mean) / lane.group.sd!),
      ),
    );
    return [{ row, large, distance }];
  });
  const [first] = candidates.sort((a, b) => b.distance - a.distance);
  if (!first) return null;
  return `Its ${lowerFirst(first.row.label)} of ${first.row.value} ${first.row.unit} stands out as unusually ${first.large ? "large" : "small"}.`;
}
