import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import {
  compileModel,
  modelSchema,
  resolveModelOrigin,
  type ModelDeclaration,
  type ModelRecord,
} from "../../src/domain/models/model";
import type { CompiledCollection } from "../../src/domain/content/types";
import { fromRepositoryRoot } from "./paths";

export async function readModelDeclarations(): Promise<ModelDeclaration[]> {
  const dir = fromRepositoryRoot("content/models");
  const names = (await readdir(dir)).filter((s) => s.endsWith(".json")).sort();
  return Promise.all(
    names.map(async (name) => {
      const result = modelSchema.parse(
        JSON.parse(await readFile(path.join(dir, name), "utf8")),
      );
      if (name !== `${result.specimenId}.json`)
        throw new Error(`Model filename must match ${result.specimenId}`);
      return result;
    }),
  );
}

export async function buildModels(
  collection: CompiledCollection,
  writeArtifact: boolean,
) {
  const declarations = await readModelDeclarations();
  const preview = process.env.MODEL_PREVIEW === "1";
  if (preview && process.env.VERCEL)
    throw new Error(
      "Draft model preview is restricted to local maintenance; cannot enable on Vercel",
    );
  const origin = process.env.MODEL_ASSET_ORIGIN;
  if (origin) resolveModelOrigin(origin, preview);
  const models: ModelRecord[] = [];
  for (const sourceDeclaration of declarations) {
    let declaration = sourceDeclaration;
    if (
      process.env.MODEL_CANDIDATE &&
      sourceDeclaration.specimenId === "SPEC-0007"
    ) {
      const candidateName = process.env.MODEL_CANDIDATE;
      if (
        !preview ||
        process.env.VERCEL ||
        !["4096", "8192"].includes(candidateName)
      )
        throw new Error(
          "Texture candidates are restricted to explicit local preview",
        );
      const candidate = JSON.parse(
        await readFile(
          fromRepositoryRoot(
            `.staging/models/experiments/SPEC-0007-uastc-${candidateName}/candidate.json`,
          ),
          "utf8",
        ),
      );
      declaration = modelSchema.parse({
        ...sourceDeclaration,
        ...candidate,
        revision: `${sourceDeclaration.sourceHash.slice(0, 12)}-uastc-${candidateName}`,
      });
    }
    const specimen = collection.specimens.find(
      (s) => s.specimenId === declaration.specimenId,
    );
    const taxon = collection.taxa.find((t) => t.taxonId === specimen?.taxonId);
    if (!specimen || !taxon)
      throw new Error(`Unknown model specimen ${declaration.specimenId}`);
    const poster = await readFile(
      fromRepositoryRoot("public", declaration.poster.slice(1)),
    );
    const metadata = await sharp(poster).metadata();
    if (
      metadata.format !== "webp" ||
      !metadata.width ||
      !metadata.height ||
      metadata.width > 1200 ||
      metadata.height > 1200 ||
      poster.length > 350_000 ||
      metadata.exif ||
      metadata.iptc ||
      metadata.xmp
    )
      throw new Error(
        `Model poster must be a lightweight metadata-stripped WebP: ${declaration.specimenId}`,
      );
    const eligible =
      declaration.publicationStatus === "published" ||
      (preview &&
        declaration.publicationStatus === "draft" &&
        (!process.env.MODEL_PREVIEW_SPECIMEN ||
          process.env.MODEL_PREVIEW_SPECIMEN === declaration.specimenId));
    if (!eligible) continue;
    if (
      specimen.publicationStatus !== "published" ||
      taxon.publicationStatus !== "published"
    )
      throw new Error("A public model requires a published specimen and taxon");
    const assetOrigin = origin ?? declaration.delivery?.verifiedOrigin;
    if (!assetOrigin)
      throw new Error(
        "Model preview requires MODEL_ASSET_ORIGIN; published models require verified delivery",
      );
    if (
      !preview &&
      declaration.delivery?.verifiedOrigin !== resolveModelOrigin(assetOrigin)
    )
      throw new Error(
        "Published model asset origin must match its verified delivery record",
      );
    const compiled = compileModel(
      declaration,
      specimen,
      taxon.slug,
      assetOrigin,
      preview,
    );
    if (process.env.MODEL_CANDIDATE && declaration.revision.includes("-uastc-"))
      compiled.assetUrl = compiled.assetUrl.replace(
        "/models/",
        "/experiments/models/",
      );
    models.push(compiled);
  }
  if (writeArtifact) {
    await mkdir(fromRepositoryRoot(".generated"), { recursive: true });
    await writeFile(
      fromRepositoryRoot(".generated/models-v1.json"),
      JSON.stringify(models, null, 2) + "\n",
    );
  }
  return models;
}
