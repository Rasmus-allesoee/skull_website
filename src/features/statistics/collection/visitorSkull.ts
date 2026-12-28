import type {
  StatisticsSkull,
  VisitorSpecies,
} from "@/data/collectionStatistics";
import {
  measureIds,
  standingFrom,
  type MeasureId,
  type Standing,
} from "@/domain/statistics/collection";
import { lanesFor } from "@/domain/statistics/compare";

/** In millimetres. A slip such as 14500 would shrink every other skull. */
export const largestValue = 999;

/** Values a visitor types. They stay in the page and are never sent. */
export interface VisitorInput {
  taxonId: string;
  values: Partial<Record<MeasureId, string>>;
}

export interface VisitorSkull extends VisitorInput {
  standings: Partial<Record<MeasureId, Standing>>;
}

/** Compares typed millimetres with adults of both sexes. */
export function compareVisitor(
  { taxonId, values }: VisitorInput,
  species: readonly VisitorSpecies[],
): VisitorSkull {
  const measures = species.find((entry) => entry.taxonId === taxonId)!.measures;
  const standings: VisitorSkull["standings"] = {};
  for (const id of measureIds) {
    const value = Number(values[id]);
    const reference = measures[id];
    if (!reference || !(value > 0 && value <= largestValue)) continue;
    const standing = standingFrom(
      { key: reference.key, value },
      lanesFor(value, reference.groups, "south_scandinavia"),
      { sex: "not_recorded", ageClass: "adult" },
    );
    if (standing) standings[id] = standing;
  }
  return { taxonId, values, standings };
}

export const visitorId = "your-skull";

/**
 * The visitor's skull as a stage subject, pictured by a skull of its species
 * and drawn at the length that was typed. Null until there is a measurement.
 */
export function visitorOnStage(
  { taxonId, standings }: VisitorSkull,
  species: readonly VisitorSpecies[],
  skulls: readonly StatisticsSkull[],
): StatisticsSkull | null {
  const { skullId } = species.find((entry) => entry.taxonId === taxonId)!;
  const pictured = skulls.find(({ id }) => id === skullId);
  if (!pictured || !Object.keys(standings).length) return null;
  const length = standings.length?.value ?? null;
  const { lateral, dorsal } = pictured.photos;
  const growth =
    length &&
    length / (pictured.standings.length?.value ?? pictured.length ?? length);
  return {
    ...pictured,
    id: visitorId,
    href: "",
    name: "Your skull",
    sex: "not_recorded",
    ageClass: "adult",
    young: false,
    length,
    width: standings.width?.value ?? null,
    mass: null,
    standings,
    uncompared: null,
    photos: {
      dorsal,
      lateral: {
        ...lateral,
        millimetres:
          growth && lateral.millimetres
            ? {
                width: lateral.millimetres.width * growth,
                height: lateral.millimetres.height * growth,
              }
            : null,
      },
    },
  };
}
