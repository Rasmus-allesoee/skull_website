import { getCatalog } from "@/data/catalog";
import { getCollection } from "@/data/collection";
import { getSkullReferences } from "@/data/statistics";
import { getCalibrationPixelsPerMillimetre } from "@/domain/comparison/calibration";
import { formatScientificIdentification } from "@/domain/content/display";
import type {
  MeasurementKey,
  MediaAsset,
  SpecimenRecord,
  TaxonRecord,
} from "@/domain/content/types";
import {
  broadestWidth,
  fitWeightTrend,
  measureIds,
  standingFrom,
  standingMeasures,
  type MeasureId,
  type Standing,
  type WeightTrend,
} from "@/domain/statistics/collection";
import {
  adultGroups,
  compareSpecimen,
  youngClasses,
} from "@/domain/statistics/compare";
import type { ReferenceGroup } from "@/domain/statistics/types";

export type StagePhoto = Pick<
  MediaAsset,
  "publicPath" | "width" | "height" | "subjectBounds" | "alt"
> & {
  /** Size of the photographed skull in millimetres. */
  millimetres: { width: number; height: number } | null;
};

export interface StatisticsSkull {
  id: string;
  href: string;
  name: string;
  scientificName: string;
  /** Names a visitor may search for. */
  aliases: string[];
  classSlug: string;
  className: string;
  sex: SpecimenRecord["sex"];
  ageClass: SpecimenRecord["ageClass"];
  young: boolean;
  recordSource: SpecimenRecord["recordSource"];
  condition: SpecimenRecord["condition"];
  preparation: { defleshing: { method: readonly string[] } };
  measurements: Pick<
    SpecimenRecord["measurements"],
    "skullLength" | "skullMass"
  >;
  length: number | null;
  width: number | null;
  mass: number | null;
  photos: { lateral: StagePhoto; dorsal: StagePhoto | null };
  standings: Partial<Record<MeasureId, Standing>>;
  /** Why no measurement has a typical range, or null. */
  uncompared: "few_references" | "identified_above_species" | null;
}

/** Adult reference skulls a visitor's own skull can be compared with. */
export interface VisitorSpecies {
  taxonId: string;
  name: string;
  /** A photographed skull of the species, to picture the visitor's own. */
  skullId: string;
  measures: Partial<
    Record<MeasureId, { key: MeasurementKey; groups: ReferenceGroup[] }>
  >;
}

export interface CollectionStatistics {
  skulls: StatisticsSkull[];
  classes: { slug: string; name: string; trend: WeightTrend | null }[];
  species: VisitorSpecies[];
  sources: number;
  /** Sum of the printed sample sizes. */
  referenceSkulls: number;
}

const nameOf = (taxon: TaxonRecord) =>
  taxon.names.english ?? taxon.scientificName;

function photo(
  media: readonly MediaAsset[],
  specimen: SpecimenRecord,
  view: MediaAsset["view"],
): StagePhoto | null {
  const asset = media.find(
    (item) => item.specimenId === specimen.specimenId && item.view === view,
  );
  if (!asset) return null;
  const { publicPath, width, height, subjectBounds } = asset;
  const scale = asset.comparisonCalibration
    ? getCalibrationPixelsPerMillimetre(
        asset.comparisonCalibration,
        specimen.measurements[asset.comparisonCalibration.measurementKey],
      )
    : null;
  return {
    publicPath,
    width,
    height,
    subjectBounds,
    // The link around the photograph carries the name.
    alt: "",
    millimetres: scale
      ? {
          width: subjectBounds.width / scale,
          height: subjectBounds.height / scale,
        }
      : null,
  };
}

/** The first of a measure's keys with reference skulls, for one skull. */
function standingsOf(taxon: TaxonRecord, specimen: SpecimenRecord) {
  const result = compareSpecimen(taxon, specimen, getSkullReferences());
  if (result.status !== "ready")
    return {
      standings: {},
      uncompared:
        result.status === "identified_above_species"
          ? ("identified_above_species" as const)
          : ("few_references" as const),
    };
  const standings: StatisticsSkull["standings"] = {};
  for (const id of measureIds) {
    for (const key of standingMeasures[id].keys) {
      const row = result.statistics.rows.find((entry) => entry.key === key);
      const standing =
        row && !standings[id] && standingFrom(row, row.lanes, specimen);
      if (standing) standings[id] = standing;
    }
  }
  return {
    standings,
    uncompared: Object.keys(standings).length
      ? null
      : ("few_references" as const),
  };
}

export function getCollectionStatistics(): CollectionStatistics {
  const { media } = getCollection();
  const references = getSkullReferences();
  const skulls = getCatalog().specimens.flatMap(
    ({ specimen, taxon, href }): StatisticsSkull[] => {
      const lateral = photo(media, specimen, "lateral");
      if (!lateral) return [];
      const { skullLength, skullMass } = specimen.measurements;
      return [
        {
          id: specimen.specimenId,
          href,
          name: nameOf(taxon),
          scientificName: formatScientificIdentification(taxon),
          aliases: [
            taxon.names.danish,
            taxon.hierarchy.familyName,
            ...taxon.names.aliases,
          ].filter((name): name is string => Boolean(name)),
          classSlug: taxon.hierarchy.classSlug,
          className: taxon.hierarchy.className,
          sex: specimen.sex,
          ageClass: specimen.ageClass,
          young: youngClasses.includes(specimen.ageClass),
          recordSource: specimen.recordSource,
          condition: specimen.condition,
          preparation: {
            defleshing: { method: specimen.preparation.defleshing.method },
          },
          measurements: { skullLength, skullMass },
          length: skullLength.value,
          width: broadestWidth(specimen.measurements).value,
          mass: skullMass.value,
          photos: { lateral, dorsal: photo(media, specimen, "dorsal") },
          ...standingsOf(taxon, specimen),
        },
      ];
    },
  );

  const classes = [
    ...new Map(skulls.map((skull) => [skull.classSlug, skull.className])),
  ].map(([slug, name]) => ({
    slug,
    name,
    // Young skulls are thinner, so the line describes the others.
    trend: fitWeightTrend(
      skulls.flatMap(({ classSlug, young, length, mass }) =>
        classSlug === slug && !young && length && mass
          ? [{ length, mass }]
          : [],
      ),
    ),
  }));

  const shown = new Map(skulls.map((skull) => [skull.id, skull]));
  const species = getCatalog()
    .taxa.flatMap(({ taxon, specimens }) => {
      const pictured = [
        taxon.defaultSpecimenId,
        ...specimens.map(({ specimen }) => specimen.specimenId),
      ].find((id) => id && shown.has(id));
      return pictured ? [{ taxon, skullId: pictured }] : [];
    })
    .map(({ taxon, skullId }): VisitorSpecies => ({
      taxonId: taxon.taxonId,
      name: nameOf(taxon),
      skullId,
      measures: Object.fromEntries(
        measureIds.flatMap((id) => {
          for (const key of standingMeasures[id].keys) {
            const groups = adultGroups(
              taxon.taxonId,
              key,
              references,
              "south_scandinavia",
            );
            if (groups.length) return [[id, { key, groups }]];
          }
          return [];
        }),
      ),
    }))
    .filter(({ measures }) => Object.keys(measures).length)
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  const samples = new Map<string, number>();
  for (const { sampleId, n } of references.groups)
    samples.set(sampleId, Math.max(samples.get(sampleId) ?? 0, n ?? 0));
  return {
    skulls,
    classes,
    species,
    sources: references.sources.length,
    referenceSkulls: [...samples.values()].reduce((sum, n) => sum + n, 0),
  };
}
