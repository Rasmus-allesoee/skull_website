import { readFileSync } from "node:fs";
import path from "node:path";
import {
  scientificIdentificationParts,
  formatScientificIdentification,
} from "@/domain/content/display";
import { getCatalog } from "@/data/catalog";
import { getCollection } from "@/data/collection";
import { sweepPath } from "@/domain/home/motion";
import { getModels } from "@/data/models";
import type {
  CanonicalView,
  MediaAsset,
  TaxonRecord,
} from "@/domain/content/types";
import type { HomeMediaManifest } from "@/domain/home/types";

// Order is art direction only. Names, links, media and eligibility always come
// from the published records, including scans still awaiting a physical record.
const opening: Record<string, CanonicalView> = {
  "SPEC-0018": "lateral",
  "SPEC-0019": "lateral",
  "SPEC-0015": "lateral",
  "SPEC-0004": "lateral",
  "SPEC-0003": "lateral",
  "MODEL-0001": "lateral",
  "SPEC-0007": "lateral",
  "SPEC-0009": "dorsal",
  "SPEC-0002": "oblique",
  "SPEC-0008": "lateral",
  "MODEL-0002": "lateral",
  "SPEC-0005": "lateral",
  "SPEC-0012": "oblique",
  "SPEC-0016": "lateral",
  "SPEC-0017": "lateral",
  "SPEC-0013": "frontal",
  "SPEC-0001": "oblique",
  "SPEC-0014": "lateral",
  "SPEC-0006": "lateral",
  "SPEC-0010": "ventral",
  "SPEC-0011": "oblique",
  "SPEC-0020": "frontal",
};

export interface FieldSubject {
  id: string;
  commonName: string;
  scientificName: string;
  scientificParts: ReturnType<typeof scientificIdentificationParts>;
  href: string;
  length: number | null;
  image: MediaAsset | null;
  scan: {
    id: string;
    poster: string;
    motion?: string;
    sweeps?: string[];
    mb: number;
  } | null;
}

function identity(taxon: TaxonRecord) {
  return {
    commonName: taxon.names.english ?? taxon.scientificName,
    scientificName: formatScientificIdentification(taxon),
    scientificParts: scientificIdentificationParts(taxon),
  };
}

export function getHomePageModel() {
  const catalog = getCatalog();
  const { media, taxa } = getCollection();
  const models = getModels().filter((m) => m.poster);
  const subjects: FieldSubject[] = [];
  for (const m of models) {
    const taxon = taxa.find((t) => t.taxonId === m.taxonId);
    const record = catalog.specimens.find(
      (r) => r.specimen.specimenId === m.specimenId,
    );
    if (
      !taxon ||
      (m.specimenId && !record) ||
      record?.specimen.recordSource === "community" ||
      !m.poster
    )
      continue;
    subjects.push({
      id: m.specimenId ?? m.modelId,
      ...identity(taxon),
      href: record?.href ?? m.href,
      length: record?.specimen.measurements.skullLength.value ?? null,
      image: null,
      scan: {
        id: m.modelId,
        poster: m.field
          ? m.field.still + "?v=" + m.field.stillHash.slice(0, 12)
          : m.poster,
        sweeps: m.field?.sweeps?.map(
          (hash, sheet) =>
            sweepPath(m.modelId, sheet) + "?v=" + hash.slice(0, 12),
        ),
        motion: m.field
          ? m.field.motion + "?v=" + m.field.motionHash.slice(0, 12)
          : undefined,
        mb: Math.ceil(m.resources.reduce((n, r) => n + r.bytes, 0) / 1e6),
      },
    });
  }
  const represented = new Set(subjects.map((s) => s.id));
  for (const { specimen, taxon, href, image } of catalog.specimens) {
    const id = specimen.specimenId;
    if (represented.has(id) || specimen.recordSource !== "collection") continue;
    const asset =
      media.find(
        (m) => m.specimenId === id && m.view === (opening[id] ?? "lateral"),
      ) ?? image;
    if (asset)
      subjects.push({
        id,
        ...identity(taxon),
        href,
        length: specimen.measurements.skullLength.value,
        image: asset,
        scan: null,
      });
  }
  const order = new Map(Object.keys(opening).map((id, i) => [id, i]));
  subjects.sort(
    (a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size),
  );
  const homeMedia = JSON.parse(
    readFileSync(
      path.join(process.cwd(), ".generated", "home-media-v1.json"),
      "utf8",
    ),
  ) as HomeMediaManifest;
  function totals(source?: "collection" | "community") {
    const records = source
      ? catalog.specimens.filter((r) => r.specimen.recordSource === source)
      : catalog.specimens;
    const ids = new Set(records.map((r) => r.specimen.specimenId));
    return {
      ...(source
        ? sourceCounts(catalog, source)
        : { ...catalog.rankCounts, specimenCount: catalog.specimenCount }),
      photos: media.filter((m) => ids.has(m.specimenId)).length,
      models: models.filter(
        (m) => !source || (m.specimenId && ids.has(m.specimenId)),
      ).length,
    };
  }
  return {
    catalog,
    homeMedia,
    subjects,
    counts: {
      all: totals(),
      curator: totals("collection"),
      community: totals("community"),
    },
  };
}
export function sourceCounts(
  catalog: ReturnType<typeof getCatalog>,
  source: "collection" | "community",
) {
  const matches = catalog.specimens.filter(
    ({ specimen }) => specimen.recordSource === source,
  );
  const taxa = new Map(matches.map(({ taxon }) => [taxon.taxonId, taxon]));
  const count = (rank: import("@/domain/catalog/queries").TaxonomyRank) =>
    catalog.taxonomyNodes.filter(
      (node) => node.rank === rank && node.taxonIds.some((id) => taxa.has(id)),
    ).length;
  return {
    specimenCount: matches.length,
    species: [...taxa.values()].filter(
      (t) => t.rank === "species" || t.rank === "subspecies",
    ).length,
    classes: count("class"),
    orders: count("order"),
    families: count("family"),
    genera: count("genus"),
  };
}
