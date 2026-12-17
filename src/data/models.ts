import {
  getCatalogTaxonomyTree,
  getTaxonomyNodes,
} from "@/domain/catalog/queries";
import { readFileSync } from "node:fs";
import path from "node:path";

import { getCollection } from "@/data/collection";
import {
  modelsArtifactPath,
  type ModelCardMedia,
  type ModelRecord,
  turntableMedia,
} from "@/domain/models/model";

export function getModels(): ModelRecord[] {
  const records = JSON.parse(
    readFileSync(path.join(process.cwd(), modelsArtifactPath), "utf8"),
  ) as ModelRecord[];
  const localPreview = process.env.MODEL_PREVIEW === "1" && !process.env.VERCEL;
  return localPreview ? records : records.filter((model) => !model.preview);
}

export function getSpecimenModel(specimenId: string) {
  return getModels().find((model) => model.specimenId === specimenId) ?? null;
}

export function getSpecimenModelParams() {
  return getModels().flatMap(({ taxonSlug, specimenId }) =>
    specimenId ? [{ taxonSlug, specimenId }] : [],
  );
}

/** The 3D pages, with the previous taxon slugs that redirect to them. */
export function getSpecimenModelPageParams() {
  const { taxa } = getCollection();
  return getSpecimenModelParams().flatMap(({ taxonSlug, specimenId }) => {
    const previous =
      taxa.find((taxon) => taxon.slug === taxonSlug)?.previousSlugs ?? [];
    return [taxonSlug, ...previous].map((slug) => ({
      taxonSlug: slug,
      specimenId,
    }));
  });
}

export function getModelCards() {
  const { taxa, specimens } = getCollection();
  const taxaById = new Map(taxa.map((taxon) => [taxon.taxonId, taxon]));
  const specimensById = new Map(
    specimens.map((specimen) => [specimen.specimenId, specimen]),
  );
  return getModels().flatMap(
    ({ modelId, taxonId, specimenId, href, poster, turntable }) => {
      const taxon = taxaById.get(taxonId);
      const specimen = specimenId ? specimensById.get(specimenId) : null;
      if (!poster || !taxon || (specimenId && !specimen)) return [];
      return [
        {
          model: {
            modelId,
            href,
            poster,
            turntable: turntableMedia({ turntable }),
          } satisfies ModelCardMedia,
          taxon,
          specimen: specimen
            ? {
                specimenId: specimen.specimenId,
                measurements: {
                  skullLength: specimen.measurements.skullLength,
                  skullMass: specimen.measurements.skullMass,
                },
                recordSource: specimen.recordSource,
                ageClass: specimen.ageClass,
                sex: specimen.sex,
                condition: specimen.condition,
                acquisitionDate: specimen.acquisitionDate,
                // Only what the 3D catalog's defleshing filter reads.
                preparation: {
                  defleshing: {
                    method: specimen.preparation.defleshing.method,
                  },
                },
              }
            : null,
        },
      ];
    },
  );
}

export function getModelTree(cards: ReturnType<typeof getModelCards>) {
  const collection = getCollection();
  const ids = new Set(cards.map(({ taxon }) => taxon.taxonId));
  const taxa = collection.taxa.filter((taxon) => ids.has(taxon.taxonId));
  return getCatalogTaxonomyTree(
    getTaxonomyNodes({ ...collection, taxa }),
    taxa.map((taxon) => ({ taxon, href: `/species/${taxon.slug}` })),
  );
}
