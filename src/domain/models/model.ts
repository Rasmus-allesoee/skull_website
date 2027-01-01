import { z } from "zod";

import type { Measurement, SpecimenRecord } from "../content/types";
import { turntableSpritePath } from "./turntable";

const finite = z.number().finite();
const vector = z.tuple([finite, finite, finite]);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const specimenId = z.string().regex(/^SPEC-\d{4,}$/);
export const modelIdSchema = z.string().regex(/^(?:SPEC|MODEL)-\d{4,}$/);
export const modelsArtifactPath = ".generated/models-v2.json";
const resourcePath = z
  .string()
  .regex(/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/)
  .refine(
    (p) => !p.split("/").some((s) => s === "." || s === ".."),
    "Unsafe model resource path",
  );

export const modelSchema = z
  .object({
    schemaVersion: z.literal(2),
    modelId: modelIdSchema,
    taxonId: z.string().regex(/^TAX-\d{4,}$/),
    specimenId: specimenId.nullable(),
    publicationStatus: z.enum(["draft", "published", "archived"]),
    revision: z.string().regex(/^[a-z0-9-]+$/),
    sourceHash: hash,
    title: z.string().min(1),
    description: z.string().min(1),
    credit: z.string().min(1),
    rights: z.literal("all_rights_reserved"),
    statistics: z
      .object({
        sourceFormat: z.literal("glb"),
        triangles: z.number().int().nonnegative(),
        vertices: z.number().int().nonnegative(),
        meshes: z.number().int().nonnegative(),
        materials: z.number().int().nonnegative(),
        uvSets: z.number().int().nonnegative(),
        vertexColors: z.boolean(),
        animations: z.number().int().nonnegative(),
        textures: z.array(
          z
            .object({
              width: z.number().int().positive(),
              height: z.number().int().positive(),
              format: z.string().min(1),
            })
            .strict(),
        ),
        captureImageCount: z.number().int().positive().nullable(),
      })
      .strict()
      .optional(),
    poster: z.string().regex(/^\/media\/models\/[A-Z0-9_-]+\.webp$/),
    field: z
      .object({
        still: z.string(),
        motion: z.string(),
        stillHash: hash,
        motionHash: hash,
        sweeps: z.tuple([hash, hash, hash, hash]).optional(),
      })
      .strict()
      .optional(),
    /** Hover/drag turntable sheet rendered with the poster by `models:turntable`. */
    turntable: z
      .object({
        path: z
          .string()
          .regex(/^\/media\/models\/[A-Z0-9_-]+-turntable\.webp$/),
        frames: z.number().int().min(12).max(72),
        columns: z.number().int().positive(),
        rows: z.number().int().positive(),
        frameWidth: z.number().int().positive().max(1200),
        frameHeight: z.number().int().positive().max(1200),
        bytes: z.number().int().positive().max(1_200_000),
        sha256: hash,
      })
      .strict()
      .nullable()
      .optional(),
    entry: resourcePath,
    resources: z
      .array(
        z
          .object({
            path: resourcePath,
            bytes: z
              .number()
              .int()
              .positive()
              .max(25 * 1024 * 1024),
            sha256: hash,
            mime: z.enum([
              "model/gltf-binary",
              "model/gltf+json",
              "application/octet-stream",
              "image/ktx2",
              "image/jpeg",
              "image/png",
            ]),
          })
          .strict(),
      )
      .min(1),
    requiredExtensions: z.array(
      z.enum([
        "KHR_draco_mesh_compression",
        "EXT_meshopt_compression",
        "KHR_meshopt_compression",
        "KHR_texture_basisu",
        "KHR_mesh_quantization",
        "KHR_texture_transform",
      ]),
    ),
    orientation: z
      .tuple([finite, finite, finite, finite])
      .refine(
        (q) => Math.abs(Math.hypot(...q) - 1) < 0.001,
        "Orientation must be a unit quaternion",
      ),
    translation: vector,
    orientationReference: z
      .object({
        landmarks: z.tuple([vector, vector, vector]),
        note: z.string().min(1),
      })
      .strict()
      .nullable()
      .optional(),
    calibration: z
      .object({
        measurementKey: z.literal("skullLength"),
        landmarks: z
          .tuple([vector, vector])
          .refine(
            ([a, b]) => Math.hypot(...a.map((n, i) => n - b[i]!)) > 1e-9,
            "Calibration landmarks must be distinct",
          ),
        note: z.string().min(1),
      })
      .strict()
      .nullable(),
    /**
     * Separate skull and mandible nodes (glTF node indices) and the jaw hinge:
     * the two jaw joint centres in source scene-root space. Those are the
     * mandibular condyles in mammals and the quadrates' condyles in birds.
     */
    articulation: z
      .object({
        skullNode: z.number().int().nonnegative(),
        mandibleNode: z.number().int().nonnegative(),
        hinge: z
          .tuple([vector, vector])
          .refine(
            ([a, b]) => Math.hypot(...a.map((n, i) => n - b[i]!)) > 1e-9,
            "Hinge condyles must be distinct",
          ),
        maxOpenDegrees: z.number().min(5).max(80),
        note: z.string().min(1),
      })
      .strict()
      .refine(
        (a) => a.skullNode !== a.mandibleNode,
        "Skull and mandible must be different nodes",
      )
      .nullable()
      .optional(),
    delivery: z
      .object({ verifiedOrigin: z.string().url(), inventoryHash: hash })
      .strict()
      .nullable(),
  })
  .strict()
  .superRefine((m, ctx) => {
    if (m.modelId.startsWith("SPEC-") && m.modelId !== m.specimenId)
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message: "A specimen-keyed model ID must match its linked specimen",
      });
    if (m.calibration && !m.specimenId)
      ctx.addIssue({
        code: "custom",
        path: ["calibration"],
        message: "Scale calibration requires a linked specimen measurement",
      });
    if (m.poster !== `/media/models/${m.modelId}.webp`)
      ctx.addIssue({
        code: "custom",
        path: ["poster"],
        message: "Poster path must match its model ID",
      });
    if (
      m.field &&
      (m.field.still !== `/media/models/${m.modelId}-field.webp` ||
        m.field.motion !== `/media/models/${m.modelId}-arc.webp`)
    )
      ctx.addIssue({
        code: "custom",
        path: ["field"],
        message: "Field renders must match the model ID",
      });
    if (m.turntable) {
      const { path, frames, columns, rows } = m.turntable;
      if (path !== turntableSpritePath(m.modelId))
        ctx.addIssue({
          code: "custom",
          path: ["turntable", "path"],
          message: "Turntable path must match its model ID",
        });
      if (frames > columns * rows || frames <= (rows - 1) * columns)
        ctx.addIssue({
          code: "custom",
          path: ["turntable", "frames"],
          message: "Turntable frames must fill every sheet row",
        });
    }
    if (m.orientationReference) {
      const points = m.orientationReference.landmarks.map((point) =>
        orientModelPoint(point, m.orientation),
      );
      const [a, b, c] = points as [Point3, Point3, Point3];
      const u = b.map((value, i) => value - a[i]!) as Point3;
      const v = c.map((value, i) => value - a[i]!) as Point3;
      const area = Math.hypot(
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      );
      if (
        !Number.isFinite(area) ||
        area <= Math.max(Math.hypot(...u), Math.hypot(...v)) ** 2 * 1e-6 ||
        Math.max(...points.map((point) => point[2])) -
          Math.min(...points.map((point) => point[2])) >
          Math.max(Math.hypot(...u), Math.hypot(...v)) * 1e-4
      )
        ctx.addIssue({
          code: "custom",
          path: ["orientationReference"],
          message:
            "Orientation reference must be non-collinear and align the reviewed midline points to the XY plane",
        });
    }
    if (!m.resources.some((r) => r.path === m.entry))
      ctx.addIssue({
        code: "custom",
        message: "Entry must be a declared resource",
      });
    if (new Set(m.resources.map((r) => r.path)).size !== m.resources.length)
      ctx.addIssue({ code: "custom", message: "Duplicate model resources" });
    if (
      m.publicationStatus === "published" &&
      (!m.delivery || !m.delivery.verifiedOrigin.startsWith("https://"))
    )
      ctx.addIssue({
        code: "custom",
        message: "Published models require verified HTTPS asset delivery",
      });
    if (
      m.publicationStatus === "published" &&
      m.requiredExtensions.includes("KHR_texture_basisu")
    )
      ctx.addIssue({
        code: "custom",
        message:
          "KTX2 publication requires a tested CSP-compatible Basis transcoder; the bundled upstream build requires unsafe-eval",
      });
  });

export type ModelDeclaration = z.infer<typeof modelSchema>;
export type Point3 = [number, number, number];
export interface TurntableMedia {
  /** Same-origin sheet URL, versioned by content hash. */
  src: string;
  frames: number;
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  bytes: number;
}
export interface ModelCardMedia {
  modelId: string;
  href: string;
  poster: string;
  turntable: TurntableMedia | null;
}

export function turntableMedia(
  model: Pick<ModelDeclaration, "turntable">,
): TurntableMedia | null {
  if (!model.turntable) return null;
  const { path, sha256, ...layout } = model.turntable;
  return { src: `${path}?v=${sha256.slice(0, 12)}`, ...layout };
}
export type ModelRecord = Omit<ModelDeclaration, "poster"> & {
  taxonSlug: string;
  /** Null only while preparing a new poster in the local inspector. */
  poster: string | null;
  href: string;
  assetUrl: string;
  scale: number;
  scaleStatus: "measured-reference" | "approximate-reference" | "unverified";
  referenceLengthMm: number | null;
  preview: boolean;
};

export function calibrationScale(
  landmarks: [Point3, Point3],
  measurement: Measurement,
): number {
  const d = Math.hypot(...landmarks[0].map((n, i) => n - landmarks[1][i]!));
  if (
    !Number.isFinite(d) ||
    d <= 1e-9 ||
    measurement.value === null ||
    measurement.unit !== "mm" ||
    measurement.value <= 0
  )
    throw new Error(
      "Calibration requires distinct landmarks and a positive recorded length in mm",
    );
  return measurement.value / 1000 / d;
}

export function resolveModelOrigin(
  origin: string,
  localPreview = false,
): string {
  const url = new URL(origin);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.protocol !== "https:" &&
      !(localPreview && loopback && url.protocol === "http:"))
  )
    throw new Error(
      "Model asset origin must be a clean HTTPS origin (HTTP loopback only for explicit local preview)",
    );
  return url.origin;
}

export function modelHref(taxonSlug: string, specimenId: string) {
  return `/species/${taxonSlug}/specimens/${specimenId}/3d`;
}

export function standaloneModelHref(modelId: string) {
  return `/3d/${modelId}`;
}

export function modelResourceBase(
  model: Pick<ModelDeclaration, "modelId" | "revision">,
) {
  return `models/${model.modelId}/${model.revision}`;
}

export function compileModel(
  model: ModelDeclaration,
  specimen: SpecimenRecord | null,
  slug: string,
  origin: string,
  preview: boolean,
): ModelRecord {
  const reference = specimen?.measurements.skullLength;
  return {
    ...model,
    taxonSlug: slug,
    href: model.specimenId
      ? modelHref(slug, model.specimenId)
      : standaloneModelHref(model.modelId),
    assetUrl: `${resolveModelOrigin(origin, preview)}/${modelResourceBase(model)}/${model.entry}`,
    scale:
      model.calibration && reference
        ? calibrationScale(model.calibration.landmarks, reference)
        : 1,
    scaleStatus:
      model.calibration && reference?.status === "measured"
        ? "measured-reference"
        : model.calibration && reference?.status === "approximate"
          ? "approximate-reference"
          : "unverified",
    referenceLengthMm: reference?.value ?? null,
    preview,
  };
}

/** Quaternion rotation without pulling Three.js into the domain/client metadata. */
export function orientModelPoint(
  point: Point3,
  q: [number, number, number, number],
): Point3 {
  const [x, y, z, w] = q;
  const tx = 2 * (y * point[2] - z * point[1]);
  const ty = 2 * (z * point[0] - x * point[2]);
  const tz = 2 * (x * point[1] - y * point[0]);
  return [
    point[0] + w * tx + y * tz - z * ty,
    point[1] + w * ty + z * tx - x * tz,
    point[2] + w * tz + x * ty - y * tx,
  ];
}
