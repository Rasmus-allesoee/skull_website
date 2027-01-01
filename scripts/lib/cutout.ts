import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";

import sharp from "sharp";

import type { CanonicalView } from "../../src/domain/content/types";
import {
  scalePlane,
  trimToSubject,
} from "../../src/domain/submissions/checker";
import type {
  CheckerConfig,
  TrimResult,
} from "../../src/domain/submissions/checker";
import {
  assessCutout,
  cutBelow,
  safeMask,
} from "../../src/domain/submissions/cutout";
import type {
  CutoutAssessment,
  CutoutConfig,
  Plane,
} from "../../src/domain/submissions/cutout";
import { subjectOf } from "./checker";
import { fromRepositoryRoot } from "./paths";

/**
 * Automatic cut-outs for package-mode ingest (submission plan sections 6.1
 * and 17). A Python worker (`scripts/submissions/cutout/worker.py`) runs the
 * models; everything else happens here and in the pure
 * `src/domain/submissions/cutout.ts`, which the hosted workflow will share.
 *
 * The checking model (`checker.ts`, owner decision Q8) then trims both
 * models' planes to the skull it finds, which removes the stands and
 * reflections BiRefNet keeps, before the checks run.
 *
 * Planes are cached per photo in the work directory, keyed by the photo's
 * SHA-256, so re-running ingest after a decision does not run the models
 * again.
 */

export const cutoutWorkerDirectory = fromRepositoryRoot(
  "scripts",
  "submissions",
  "cutout",
);

interface ModelEntry {
  version: string;
  runtime: "torch" | "onnx";
  licence: string;
  source: string;
  path: string;
  files: { name: string; url: string; bytes: number; sha256: string }[];
}

export const modelCatalogue = JSON.parse(
  readFileSync(path.join(cutoutWorkerDirectory, "models.json"), "utf8"),
) as { schema_version: 1; models: Record<string, ModelEntry> };

/** The published model and its second opinion (plan section 17). */
export const cutoutModels = {
  primary: "birefnet-dynamic",
  second: "birefnet-lite",
} as const;

/** The checking model's name in cached planes and method strings. */
const checkerName = "u2netp";

/** The master's longest edge, as `writeSpecimenMaster` writes it. */
const masterLongEdge = 3200;
const charcoal = "#0b0d0c";

export function cutoutPython(): string {
  return (
    process.env.SKULL_CUTOUT_PYTHON ??
    fromRepositoryRoot(
      ".staging",
      "cutout-env",
      ...(process.platform === "win32"
        ? ["Scripts", "python.exe"]
        : ["bin", "python"]),
    )
  );
}

export function modelsDirectory(): string {
  return (
    process.env.SKULL_CUTOUT_MODELS ??
    fromRepositoryRoot(".staging", "cutout-models")
  );
}

/**
 * How a cut-out is made: the primary model's mask as is, the rough edge
 * (both models' union, widened), or the primary mask cut at a reflection's
 * mirror line (a reviewer's choice only).
 */
export type CutoutChoice = "as-is" | "rough-edge" | "reflection-cut";
export const cutoutChoices: readonly CutoutChoice[] = [
  "as-is",
  "rough-edge",
  "reflection-cut",
];

export interface PhotoCutout {
  view: CanonicalView;
  assessment: CutoutAssessment;
  /** What trimming to the checker's skull did (Q8). */
  trim: Pick<TrimResult, "status" | "removed">;
  /** The choice applied: the policy's, or the owner's. Null while undecided. */
  choice: CutoutChoice | null;
  /** `method@version` of the cut-out (as is, while undecided). */
  method: string;
  /** The RGBA cut-out at master size (as is, while undecided). */
  png: Uint8Array;
  /**
   * Every way this photo can be cut out, while undecided, so a reviewer can
   * pick one without the models running again. Empty once decided.
   */
  alternatives: { choice: CutoutChoice; method: string; png: Uint8Array }[];
}

export interface CutoutPhoto {
  view: CanonicalView;
  bytes: Uint8Array;
  sha256: string;
}

export async function cutOutPhotos(
  photos: readonly CutoutPhoto[],
  options: {
    workDirectory: string;
    config: CutoutConfig;
    checker: CheckerConfig;
    choices?: Partial<Record<CanonicalView, CutoutChoice>>;
    log?: (line: string) => void;
  },
): Promise<PhotoCutout[]> {
  const { workDirectory, config } = options;
  const log = options.log ?? console.log;
  await mkdir(workDirectory, { recursive: true });
  const models = [cutoutModels.primary, cutoutModels.second];

  const prepared = await Promise.all(
    photos.map(async (photo) => {
      const prefix = path.join(
        workDirectory,
        `${photo.view}-${photo.sha256.slice(0, 16)}`,
      );
      return { ...photo, prefix, master: await masterSize(photo.bytes) };
    }),
  );
  const missing = (model: string) =>
    prepared.filter((photo) => !existsSync(`${photo.prefix}.${model}.png`));
  const pending = prepared.filter((photo) =>
    models.some((model) => missing(model).includes(photo)),
  );
  if (pending.length > 0) {
    for (const photo of pending) {
      await writeFile(`${photo.prefix}.input`, photo.bytes);
    }
    log(
      `Cutting out ${pending.length} photo(s) with ${models.join(" and ")}; this takes a few minutes per photo.`,
    );
  }
  // One process per model: a model keeps its working memory until its process
  // ends, and the hosted runner's 8 GB cannot hold both.
  for (const model of models) {
    const photosLeft = missing(model);
    if (photosLeft.length === 0) continue;
    await runWorker(
      {
        models_dir: modelsDirectory(),
        models: [model],
        photos: photosLeft.map((photo) => ({
          input: `${photo.prefix}.input`,
          output: photo.prefix,
          width: photo.master.width,
          height: photo.master.height,
        })),
      },
      path.join(workDirectory, "job.json"),
      log,
    );
  }

  for (const photo of prepared) {
    const file = `${photo.prefix}.${checkerName}.png`;
    if (existsSync(file)) continue;
    const subject = await subjectOf(photo.bytes, options.checker);
    await sharp(
      Uint8Array.from(subject.data, (value) => Math.round(value * 255)),
      { raw: { width: subject.width, height: subject.height, channels: 1 } },
    )
      .png()
      .toFile(file);
  }

  const results: PhotoCutout[] = [];
  const rows: Buffer[] = [];
  for (const photo of prepared) {
    const { width, height } = photo.master;
    const primary = await readPlane(
      `${photo.prefix}.${cutoutModels.primary}.png`,
      photo.master,
    );
    const second = await readPlane(
      `${photo.prefix}.${cutoutModels.second}.png`,
      photo.master,
    );
    const scale = Math.min(
      1,
      config.assessment_long_edge / Math.max(width, height),
    );
    const small = {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    };
    const rgb = await sharp(photo.bytes, { failOn: "error" })
      .rotate()
      .resize(width, height, { fit: "fill" })
      .removeAlpha()
      .toColourspace("srgb")
      .raw()
      .toBuffer();
    const subject = await readPlane(`${photo.prefix}.${checkerName}.png`);
    const trim = trimToSubject({
      primary: await resizePlane(primary, small),
      second: await resizePlane(second, small),
      subject: scalePlane(subject, small.width, small.height),
      checker: options.checker,
      cutout: config,
    });
    const assessment = assessCutout({
      view: photo.view,
      primary: trim.primary,
      second: trim.second,
      luminance: await luminance(rgb, photo.master, small),
      config,
      subjectConflict: trim.status === "refused",
    });
    // The same trim at the master's size: its keep mask, scaled up.
    const kept =
      trim.status === "trimmed"
        ? scalePlane(trim.keep, width, height).data
        : null;
    const trimmed: Plane = kept
      ? { ...primary, data: primary.data.map((value, i) => value * kept[i]!) }
      : primary;
    const choice =
      options.choices?.[photo.view] ??
      (assessment.outcome === "clean"
        ? "as-is"
        : assessment.outcome === "rough-edge"
          ? "rough-edge"
          : null);

    const variants = new Map<CutoutChoice, Plane>();
    variants.set("as-is", trimmed);
    const safe = await resizePlane(
      safeMask(
        trim.primary,
        trim.second,
        config.threshold,
        config.safe_margin_px,
      ),
      photo.master,
    );
    variants.set("rough-edge", {
      ...trimmed,
      data: trimmed.data.map((value, i) => Math.max(value, safe.data[i]!)),
    });
    if (assessment.reflection_row !== null) {
      variants.set(
        "reflection-cut",
        cutBelow(
          trimmed,
          Math.round((assessment.reflection_row * height) / small.height),
        ),
      );
    }
    if (choice && !variants.has(choice)) {
      throw new Error(
        `The ${photo.view} photo has no mirror line, so it cannot be cut at a reflection.`,
      );
    }

    const trimSummary = { status: trim.status, removed: trim.removed };
    const trimmedBy = trim.status === "trimmed" ? options.checker : null;
    const alternatives =
      choice === null
        ? await Promise.all(
            [...variants].map(async ([variant, plane]) => ({
              choice: variant,
              method: methodFor(variant, trimmedBy),
              png: await cutoutPng(rgb, plane),
            })),
          )
        : [];
    results.push({
      view: photo.view,
      assessment,
      trim: trimSummary,
      choice,
      method: methodFor(choice ?? "as-is", trimmedBy),
      png: await cutoutPng(rgb, variants.get(choice ?? "as-is")!),
      alternatives,
    });
    rows.push(
      await reviewRow(photo, rgb, variants, assessment, trimSummary, choice),
    );
  }

  if (rows.length > 0) {
    await sharp({
      create: {
        width: rows.length ? reviewWidth : 1,
        height: rowHeight * rows.length,
        channels: 3,
        background: charcoal,
      },
    })
      .composite(
        rows.map((input, k) => ({ input, left: 0, top: k * rowHeight })),
      )
      .jpeg({ quality: 86 })
      .toFile(path.join(workDirectory, "review.jpg"));
  }
  return results;
}

/**
 * The cut-out's `method@version`. A cut-out trimmed to the checker's skull
 * names the checker too: `birefnet-dynamic-u2netp-rough@2803060.309c846`.
 */
export function methodFor(
  choice: CutoutChoice,
  trimmedBy: CheckerConfig | null = null,
): string {
  const model = modelCatalogue.models[cutoutModels.primary]!;
  const suffix =
    choice === "as-is"
      ? ""
      : choice === "rough-edge"
        ? "-rough"
        : "-reflection-cut";
  return trimmedBy
    ? `${cutoutModels.primary}-${checkerName}${suffix}@${model.version}.${trimmedBy.version}`
    : `${cutoutModels.primary}${suffix}@${model.version}`;
}

async function masterSize(bytes: Uint8Array) {
  const metadata = await sharp(bytes, { failOn: "error" }).metadata();
  const width = metadata.autoOrient?.width ?? metadata.width!;
  const height = metadata.autoOrient?.height ?? metadata.height!;
  const scale = Math.min(1, masterLongEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function runWorker(
  job: object,
  jobPath: string,
  log: (line: string) => void,
) {
  await writeFile(jobPath, JSON.stringify(job, null, 1));
  const python = cutoutPython();
  if (!existsSync(python)) {
    throw new Error(
      `No cut-out environment at ${python}. Run pnpm submissions:cutout-setup first.`,
    );
  }
  const child = spawn(
    python,
    ["-I", path.join(cutoutWorkerDirectory, "worker.py"), jobPath],
    {
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        HF_HUB_OFFLINE: "1",
        HF_HUB_DISABLE_TELEMETRY: "1",
        TRANSFORMERS_OFFLINE: "1",
      },
    },
  );
  for await (const line of createInterface({ input: child.stdout })) {
    const { output, seconds } = JSON.parse(line) as {
      output: string;
      seconds: Record<string, number>;
    };
    log(
      `  ${path.basename(output)}: ${Object.entries(seconds)
        .map(([model, value]) => `${model} ${value.toFixed(0)} s`)
        .join(", ")}`,
    );
  }
  const code = await new Promise<number | null>((resolve) =>
    child.once("close", resolve),
  );
  if (code !== 0) {
    throw new Error(`The cut-out worker failed (exit code ${code}).`);
  }
}

async function readPlane(
  file: string,
  size?: { width: number; height: number },
): Promise<Plane> {
  const { data, info } = await sharp(file)
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (size && (info.width !== size.width || info.height !== size.height)) {
    throw new Error(`${path.basename(file)} has the wrong size`);
  }
  return {
    width: info.width,
    height: info.height,
    data: Float32Array.from(data, (value) => value / 255),
  };
}

async function resizePlane(
  plane: Plane,
  size: { width: number; height: number },
): Promise<Plane> {
  if (plane.width === size.width && plane.height === size.height) return plane;
  const bytes = Uint8Array.from(plane.data, (value) =>
    Math.round(Math.min(1, Math.max(0, value)) * 255),
  );
  const data = await sharp(bytes, {
    raw: { width: plane.width, height: plane.height, channels: 1 },
  })
    .resize(size.width, size.height, { fit: "fill" })
    .extractChannel(0)
    .raw()
    .toBuffer();
  return { ...size, data: Float32Array.from(data, (value) => value / 255) };
}

async function luminance(
  rgb: Buffer,
  size: { width: number; height: number },
  target: { width: number; height: number },
): Promise<Float32Array> {
  const small = await sharp(rgb, { raw: { ...size, channels: 3 } })
    .resize(target.width, target.height, { fit: "fill" })
    .raw()
    .toBuffer();
  const values = new Float32Array(target.width * target.height);
  for (let i = 0; i < values.length; i++) {
    values[i] =
      0.2126 * small[i * 3]! +
      0.7152 * small[i * 3 + 1]! +
      0.0722 * small[i * 3 + 2]!;
  }
  return values;
}

async function cutoutPng(rgb: Buffer, alpha: Plane): Promise<Uint8Array> {
  const rgba = Buffer.alloc(alpha.width * alpha.height * 4);
  for (let i = 0; i < alpha.data.length; i++) {
    rgba[i * 4] = rgb[i * 3]!;
    rgba[i * 4 + 1] = rgb[i * 3 + 1]!;
    rgba[i * 4 + 2] = rgb[i * 3 + 2]!;
    rgba[i * 4 + 3] = Math.round(
      Math.min(1, Math.max(0, alpha.data[i]!)) * 255,
    );
  }
  return new Uint8Array(
    await sharp(rgba, {
      raw: { width: alpha.width, height: alpha.height, channels: 4 },
    })
      .png()
      .toBuffer(),
  );
}

const tile = { width: 600, height: 400 };
const labelHeight = 30;
const rowHeight = tile.height + labelHeight;
const reviewWidth = tile.width * 4;

/**
 * One row of the review sheet: the original, then each way of cutting it
 * out on the site's charcoal stage, the one in use framed.
 */
async function reviewRow(
  photo: {
    view: CanonicalView;
    bytes: Uint8Array;
    master: { width: number; height: number };
  },
  rgb: Buffer,
  variants: Map<CutoutChoice, Plane>,
  assessment: CutoutAssessment,
  trim: Pick<TrimResult, "status" | "removed">,
  choice: CutoutChoice | null,
): Promise<Buffer> {
  const panels: { input: Buffer; left: number; top: number }[] = [];
  panels.push({
    input: await sharp(rgb, { raw: { ...photo.master, channels: 3 } })
      .resize(tile.width, tile.height, { fit: "contain", background: "#333" })
      .jpeg()
      .toBuffer(),
    left: 0,
    top: labelHeight,
  });
  for (const [k, variant] of cutoutChoices.entries()) {
    const plane = variants.get(variant);
    if (!plane) continue;
    const onStage = await sharp(await cutoutPng(rgb, plane))
      .flatten({ background: charcoal })
      .resize(tile.width - 8, tile.height - 8, {
        fit: "contain",
        background: charcoal,
      })
      .extend({
        top: 4,
        bottom: 4,
        left: 4,
        right: 4,
        background: variant === choice ? "#c9a227" : charcoal,
      })
      .jpeg()
      .toBuffer();
    panels.push({
      input: onStage,
      left: (k + 1) * tile.width,
      top: labelHeight,
    });
  }
  const { signals } = assessment;
  const trimText =
    trim.status === "trimmed"
      ? `trimmed ${(trim.removed * 100).toFixed(1)}%`
      : trim.status === "refused"
        ? `trim refused (${(trim.removed * 100).toFixed(0)}%)`
        : "no trim";
  const text = `${photo.view}: ${assessment.outcome}${assessment.reasons.length ? ` (${assessment.reasons.join(", ")})` : ""} · using ${choice ?? "nothing yet"} · ${trimText} · edge ${signals.edge_contact} · agreement ${signals.agreement} · mirror ${signals.mirror ?? "–"} · ring ${signals.ring_luminance}`;
  const label = Buffer.from(
    `<svg width="${reviewWidth}" height="${labelHeight}"><rect width="100%" height="100%" fill="#1c211e"/><text x="10" y="21" font-family="Helvetica" font-size="16" fill="#e8e1d3">${escapeXml(text)}  —  original | as is | rough edge | reflection cut</text></svg>`,
  );
  return sharp({
    create: {
      width: reviewWidth,
      height: rowHeight,
      channels: 3,
      background: charcoal,
    },
  })
    .composite([{ input: label, left: 0, top: 0 }, ...panels])
    .jpeg()
    .toBuffer();
}

function escapeXml(text: string) {
  return text.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
}
