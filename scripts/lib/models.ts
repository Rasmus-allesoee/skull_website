import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import {
  compileModel,
  modelsArtifactPath,
  modelSchema,
  resolveModelOrigin,
  type ModelDeclaration,
  type ModelRecord,
} from "../../src/domain/models/model";
import type { CompiledCollection } from "../../src/domain/content/types";
import {
  fieldTurntable,
  fieldSweep,
  sweepPath,
} from "../../src/domain/home/motion";
import { fromRepositoryRoot } from "./paths";

export async function readModelDeclarations(): Promise<ModelDeclaration[]> {
  const dir = fromRepositoryRoot("content/models");
  const names = (await readdir(dir)).filter((s) => s.endsWith(".json")).sort();
  return Promise.all(
    names.map(async (name) => {
      const result = modelSchema.parse(
        JSON.parse(await readFile(path.join(dir, name), "utf8")),
      );
      if (name !== `${result.modelId}.json`)
        throw new Error(`Model filename must match ${result.modelId}`);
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
  const selected =
    process.env.MODEL_PREVIEW_ID ?? process.env.MODEL_PREVIEW_SPECIMEN;
  const linkedSpecimens = new Set<string>();
  const models: ModelRecord[] = [];
  for (const sourceDeclaration of declarations) {
    let declaration = sourceDeclaration;
    if (
      process.env.MODEL_CANDIDATE &&
      sourceDeclaration.modelId === "SPEC-0007"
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
    const specimen = declaration.specimenId
      ? collection.specimens.find(
          (s) => s.specimenId === declaration.specimenId,
        )
      : null;
    // A linked scan follows the same physical specimen through reviewed moves.
    // Never accept a mismatch that is absent from the record's history.
    if (specimen?.previousTaxonIds?.includes(declaration.taxonId)) {
      const current = collection.taxa.find(
        (t) => t.taxonId === specimen.taxonId,
      );
      if (current) {
        const name = current.names.english ?? current.scientificName;
        declaration = {
          ...declaration,
          taxonId: current.taxonId,
          title: name + " skull",
          description: `Photogrammetric reconstruction of ${specimen.specimenId} (${name}).`,
        };
      }
    }
    const taxon = collection.taxa.find(
      (t) => t.taxonId === declaration.taxonId,
    );
    if (taxon?.publicationStatus !== "published")
      throw new Error(
        `Model ${declaration.modelId} requires a published taxon`,
      );
    if (
      declaration.specimenId &&
      (specimen?.publicationStatus !== "published" ||
        specimen.taxonId !== taxon.taxonId)
    )
      throw new Error(
        `Model ${declaration.modelId} requires a published specimen of its own taxon`,
      );
    if (
      declaration.specimenId &&
      declaration.publicationStatus !== "archived"
    ) {
      if (linkedSpecimens.has(declaration.specimenId))
        throw new Error(`Multiple active models for ${declaration.specimenId}`);
      linkedSpecimens.add(declaration.specimenId);
    }
    const draftPreview =
      preview &&
      (declaration.publicationStatus === "draft" ||
        process.env.MODEL_FIELD_CAPTURE === "1") &&
      (!selected || selected === declaration.modelId);
    const poster = await readFile(
      fromRepositoryRoot("public", declaration.poster.slice(1)),
    ).catch((error: NodeJS.ErrnoException) => {
      if (
        error.code === "ENOENT" &&
        draftPreview &&
        process.env.MODEL_CALIBRATION === "1"
      )
        return null;
      throw error;
    });
    const metadata = poster ? await sharp(poster).metadata() : null;
    if (
      poster &&
      (metadata?.format !== "webp" ||
        !metadata.width ||
        !metadata.height ||
        metadata.width > 1200 ||
        metadata.height > 1200 ||
        poster.length > 350_000 ||
        metadata.exif ||
        metadata.iptc ||
        metadata.xmp)
    )
      throw new Error(
        `Model poster must be a lightweight metadata-stripped WebP: ${declaration.modelId}`,
      );
    if (declaration.field) {
      const { still, motion, stillHash, motionHash } = declaration.field;
      for (const [url, hash, width, height] of [
        [still, stillHash, 1000, 580],
        [
          motion,
          motionHash,
          fieldTurntable.frameWidth * fieldTurntable.columns,
          fieldTurntable.frameHeight * fieldTurntable.rows,
        ],
        ...(declaration.field.sweeps ?? []).map(
          (digest, sheet) =>
            [
              sweepPath(declaration.modelId, sheet),
              digest,
              fieldSweep.frameWidth * fieldSweep.columns,
              fieldSweep.frameHeight * fieldSweep.rows,
            ] as const,
        ),
      ] as const) {
        const bytes = await readFile(
          fromRepositoryRoot("public", url.slice(1)),
        );
        const meta = await sharp(bytes).metadata();
        if (
          (url.endsWith(".avif")
            ? meta.format !== "heif" || meta.compression !== "av1"
            : meta.format !== "webp") ||
          !meta.hasAlpha ||
          meta.width !== width ||
          meta.height !== height ||
          meta.exif ||
          meta.xmp ||
          meta.iptc ||
          bytes.length > 800000 ||
          createHash("sha256").update(bytes).digest("hex") !== hash
        )
          throw new Error("Invalid Home model render: " + url);
      }
    }
    if (declaration.turntable) {
      const sheet = await readFile(
        fromRepositoryRoot("public", declaration.turntable.path.slice(1)),
      );
      const sheetMetadata = await sharp(sheet).metadata();
      const { columns, rows, frameWidth, frameHeight, bytes, sha256 } =
        declaration.turntable;
      if (
        sheetMetadata.format !== "webp" ||
        sheetMetadata.width !== columns * frameWidth ||
        sheetMetadata.height !== rows * frameHeight ||
        sheet.length !== bytes ||
        createHash("sha256").update(sheet).digest("hex") !== sha256 ||
        sheetMetadata.exif ||
        sheetMetadata.iptc ||
        sheetMetadata.xmp
      )
        throw new Error(
          `Model turntable must be the declared metadata-stripped WebP sheet: ${declaration.modelId}`,
        );
    }
    if (!draftPreview && declaration.publicationStatus !== "published")
      continue;
    const assetOrigin = draftPreview
      ? origin
      : ((preview ? undefined : origin) ??
        declaration.delivery?.verifiedOrigin);
    if (!assetOrigin)
      throw new Error(
        "Model preview requires MODEL_ASSET_ORIGIN; published models require verified delivery",
      );
    if (
      !draftPreview &&
      declaration.delivery?.verifiedOrigin !== resolveModelOrigin(assetOrigin)
    )
      throw new Error(
        "Published model asset origin must match its verified delivery record",
      );
    const compiled = compileModel(
      declaration,
      specimen ?? null,
      taxon.slug,
      assetOrigin,
      draftPreview,
    );
    if (!poster) compiled.poster = null;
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
      fromRepositoryRoot(modelsArtifactPath),
      JSON.stringify(models, null, 2) + "\n",
    );
  }
  return models;
}
