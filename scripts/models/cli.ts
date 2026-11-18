import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFile, writeFile, mkdir, cp } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import { modelSchema, resolveModelOrigin } from "../../src/domain/models/model";
import { readModelDeclarations } from "../lib/models";
import { buildContent } from "../lib/content";
import { fromRepositoryRoot } from "../lib/paths";
import sources from "./sources.json";
import retainedAssets from "../../content/model-assets.json";
import { inspectGlb, inspectStatistics, sha256 } from "./glb";
import { textureCandidate } from "./texture-candidate";
import { publishHost, promote } from "./publication";
import { sanitizeGlb } from "./metadata";

const command = process.argv[2];
const args = process.argv.slice(3);
function option(name: string) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}
const id = option("--specimen") ?? "SPEC-0007";
const staging = fromRepositoryRoot(".staging/models");
const host = path.join(staging, "asset-host");
const resourceBase = (specimen: string, revision: string) =>
  `models/${specimen}/${revision}`;

async function declaration() {
  const declarations = await readModelDeclarations();
  const found = declarations.find((m) => m.specimenId === id);
  if (!found) throw new Error(`Unknown model ${id}`);
  return found;
}

async function sourceBytes() {
  const source = sources[id as keyof typeof sources];
  if (!source) throw new Error(`No allowlisted local source for ${id}`);
  const bytes = await readFile(fromRepositoryRoot(source.path));
  if (sha256(bytes) !== source.sha256)
    throw new Error(
      "Source hash changed; inspect and explicitly review the new revision",
    );
  return bytes;
}

async function prepare() {
  let model = await declaration();
  const source = await sourceBytes();
  const sanitized = await sanitizeGlb(source);
  const bytes = sanitized.bytes;
  const inventory = inspectGlb(bytes);
  const statistics = {
    ...(await inspectStatistics(bytes)),
    captureImageCount: model.statistics?.captureImageCount ?? null,
  };
  if (
    model.sourceHash !== sha256(source) ||
    model.resources.length !== 1 ||
    model.entry !== "model.glb"
  )
    throw new Error(
      "Baseline preparation requires the approved self-contained source GLB",
    );
  if (
    JSON.stringify(inventory.requiredExtensions) !==
    JSON.stringify(model.requiredExtensions)
  )
    throw new Error("Required decoder extensions differ from declaration");
  if (
    model.resources[0]?.sha256 !== inventory.sha256 ||
    model.resources[0]?.bytes !== bytes.length
  ) {
    if (model.publicationStatus !== "draft" || model.delivery)
      throw new Error(
        "Published bytes cannot change in place; declare a new draft revision",
      );
    model = modelSchema.parse({
      ...model,
      revision: `${model.sourceHash.slice(0, 12)}-web1`,
      resources: [
        {
          ...model.resources[0],
          sha256: inventory.sha256,
          bytes: bytes.length,
        },
      ],
    });
    await writeFile(
      fromRepositoryRoot(`content/models/${id}.json`),
      JSON.stringify(model, null, 2) + "\n",
    );
  }
  model = modelSchema.parse({ ...model, statistics });
  await writeFile(
    fromRepositoryRoot(`content/models/${id}.json`),
    JSON.stringify(model, null, 2) + "\n",
  );
  const dir = path.join(staging, "packages", resourceBase(id, model.revision));
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, model.entry), bytes);
  await writeFile(
    path.join(staging, `${id}-inspection.json`),
    JSON.stringify(
      { ...inventory, sourceHash: sha256(source), ...sanitized.report },
      null,
      2,
    ) + "\n",
  );
  await mkdir(fromRepositoryRoot("public/media/models"), { recursive: true });
  await sharp(
    fromRepositoryRoot(`public/media/specimens/${id}/${id}__oblique.webp`),
  )
    .resize({
      width: 1000,
      height: 800,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 88 })
    .toFile(fromRepositoryRoot("public", model.poster.slice(1)));
  console.log(
    `Prepared ${id}: ${inventory.triangles.toLocaleString()} triangles; ${bytes.length} bytes; geometry and decoded texture pixels preserved; metadata stripped: ${sanitized.report.metadataStripped}. Poster is a specimen photograph.`,
  );
}

async function prepareHost() {
  const declarations = await readModelDeclarations();
  await mkdir(host, { recursive: true });
  const inventory: {
    path: string;
    bytes: number;
    sha256: string;
    mime: string;
  }[] = [];
  for (const model of declarations.filter(
    (m) =>
      m.publicationStatus === "published" ||
      (m.publicationStatus === "draft" && m.specimenId === id),
  )) {
    for (const r of model.resources) {
      const relative = `${resourceBase(model.specimenId, model.revision)}/${r.path}`;
      const file = path.join(staging, "packages", relative);
      const bytes = await readFile(file);
      if (
        bytes.length !== r.bytes ||
        sha256(bytes) !== r.sha256 ||
        bytes.length > 25 * 1024 * 1024
      )
        throw new Error(`Invalid or oversized asset: ${relative}`);
      const dest = path.join(host, relative);
      await mkdir(path.dirname(dest), { recursive: true });
      await cp(file, dest, { errorOnExist: false });
      inventory.push({ ...r, path: relative });
    }
  }
  // Only an explicit retained inventory can add old revisions. Never publish
  // arbitrary staging files, experiments, or other draft specimens.
  const retained = retainedAssets.retained as {
    path: string;
    bytes: number;
    sha256: string;
    mime: string;
  }[];
  for (const r of retained) {
    if (
      !/^models\/SPEC-\d+\/[a-z0-9-]+\/[A-Za-z0-9_.\/-]+$/.test(r.path) ||
      r.path.split("/").includes("..")
    )
      throw new Error("Unsafe retained asset path");
    const current = inventory.find((n) => n.path === r.path);
    if (current) {
      if (
        current.sha256 !== r.sha256 ||
        current.bytes !== r.bytes ||
        current.mime !== r.mime
      )
        throw new Error(`Published resource paths are immutable: ${r.path}`);
      continue;
    }
    const bytes = await readFile(path.join(staging, "packages", r.path));
    if (
      bytes.length !== r.bytes ||
      sha256(bytes) !== r.sha256 ||
      bytes.length > 25 * 1024 * 1024
    )
      throw new Error(`Retained asset mismatch: ${r.path}`);
    const dest = path.join(host, r.path);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, bytes);
    inventory.push(r);
  }
  if (inventory.length + 1 > 20000)
    throw new Error("Free static asset file limit exceeded");
  // Rebuild only the upload root so stale experiments cannot leak from a prior run.
  const { rm } = await import("node:fs/promises");
  await rm(host, { recursive: true, force: true });
  await mkdir(host, { recursive: true });
  for (const r of inventory) {
    const dest = path.join(host, r.path);
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(path.join(staging, "packages", r.path), dest);
  }
  inventory.sort((a, b) => a.path.localeCompare(b.path));
  const release = {
    schemaVersion: 1,
    inventory,
    retainedFiles: inventory.length,
    inventoryHash: sha256(JSON.stringify(inventory)),
  };
  await writeFile(
    path.join(staging, "release.json"),
    JSON.stringify(release, null, 2) + "\n",
  );
  await writeFile(
    path.join(host, "_headers"),
    "/*\n  Access-Control-Allow-Origin: *\n  Access-Control-Expose-Headers: Content-Length, ETag\n  Timing-Allow-Origin: *\n  Cache-Control: public, max-age=31536000, immutable\n  X-Content-Type-Options: nosniff\n  X-Robots-Tag: noindex\n",
  );
  await writeFile(
    path.join(staging, "wrangler.json"),
    JSON.stringify(
      {
        name: "skull-collection-models",
        compatibility_date: "2026-10-28",
        workers_dev: true,
        assets: { directory: "./asset-host", not_found_handling: "none" },
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Prepared free asset-only release ${release.inventoryHash}; ${inventory.length} approved candidate/retained assets. No upload performed. Review ${staging}/release.json and wrangler.json.`,
  );
}

async function verifyHost() {
  const inputOrigin = option("--origin") ?? process.env.MODEL_ASSET_ORIGIN;
  if (!inputOrigin?.startsWith("https://"))
    throw new Error(
      "--origin or MODEL_ASSET_ORIGIN must name the actual HTTPS host to verify",
    );
  const origin = resolveModelOrigin(inputOrigin);
  const release = JSON.parse(
    await readFile(path.join(staging, "release.json"), "utf8"),
  );
  for (const resource of release.inventory) {
    const response = await fetch(`${origin}/${resource.path}`, {
      headers: { Origin: "https://skullwebsite-xi.vercel.app" },
    });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes(resource.mime) ||
      response.headers.get("access-control-allow-origin") !== "*" ||
      !response.headers.get("cache-control")?.includes("immutable")
    )
      throw new Error(`Host response/header failure: ${resource.path}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== resource.bytes || sha256(bytes) !== resource.sha256)
      throw new Error(`Hosted content mismatch: ${resource.path}`);
  }
  const missing = await fetch(
    `${origin}/models/missing-model-does-not-exist.glb`,
  );
  if (missing.status !== 404)
    throw new Error("Asset host must return real 404s");
  await writeFile(
    path.join(staging, "verified-delivery.json"),
    JSON.stringify(
      {
        verifiedOrigin: origin,
        inventoryHash: release.inventoryHash,
        verifiedAt: new Date().toISOString(),
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Published asset hashes, sizes, MIME, CORS, cache, and missing-file response verified. Publication status must be promoted explicitly with this delivery evidence.",
  );
}

async function serve(mode: "serve" | "preview" | "calibrate") {
  if (mode === "preview") {
    if (process.env.VERCEL) throw new Error("Model preview is local only.");
    const model = await declaration();
    for (const resource of model.resources) {
      const relative = `${resourceBase(id, model.revision)}/${resource.path}`;
      const bytes = await readFile(path.join(host, relative)).catch(() => null);
      if (bytes?.length !== resource.bytes || sha256(bytes) !== resource.sha256)
        throw new Error(
          `Missing or invalid local preview asset ${relative}. Run pnpm models:prepare --specimen ${id} and pnpm models:assets:prepare --specimen ${id}, then retry.`,
        );
    }
  }
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(
        new URL(request.url ?? "/", "http://localhost").pathname,
      );
      const relative = pathname.slice(1);
      const experiment =
        /^experiments\/models\/(SPEC-\d+)\/[a-f0-9]{12}-uastc-(4096|8192)\/(model\.gltf|model\.glb|geometry\.bin|texture\.ktx2)$/.exec(
          relative,
        );
      if (
        (!experiment &&
          !/^models\/[A-Z0-9_-]+\/[a-z0-9-]+\/[A-Za-z0-9_.\/-]+$/.test(
            relative,
          )) ||
        relative.split("/").some((s) => s === "..")
      )
        throw new Error("Not a model resource");
      const file = experiment
        ? path.join(
            staging,
            "experiments",
            `${experiment[1]}-uastc-${experiment[2]}`,
            experiment[3]!,
          )
        : path.join(host, relative);
      const bytes = await readFile(file);
      const mime = file.endsWith(".glb")
        ? "model/gltf-binary"
        : file.endsWith(".gltf")
          ? "model/gltf+json"
          : file.endsWith(".ktx2")
            ? "image/ktx2"
            : "application/octet-stream";
      response.writeHead(200, {
        "Content-Type": mime,
        "Content-Length": bytes.length,
        "Access-Control-Allow-Origin": "*",
        "Timing-Allow-Origin": "*",
        "Cache-Control": "no-cache",
      });
      response.end(request.method === "HEAD" ? undefined : bytes);
    } catch {
      response.writeHead(404, { "Access-Control-Allow-Origin": "*" });
      response.end("Model resource not found");
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(4317, "127.0.0.1", resolve);
  });
  console.log("Allowlisted local model assets: http://127.0.0.1:4317");
  if (mode !== "serve") {
    const grouped = process.platform !== "win32";
    const child = spawn(
      "pnpm",
      ["dev", "--hostname", "127.0.0.1", "--port", "3000"],
      {
        detached: grouped,
        stdio: "inherit",
        env: {
          ...process.env,
          MODEL_PREVIEW: "1",
          WATCHPACK_POLLING: process.env.WATCHPACK_POLLING ?? "1000",
          MODEL_PREVIEW_SPECIMEN: id,
          MODEL_CALIBRATION: mode === "calibrate" ? "1" : "0",
          MODEL_ASSET_ORIGIN: "http://127.0.0.1:4317",
        },
      },
    );
    const stop = () => {
      server.close();
      if (!child.pid || child.exitCode !== null || child.signalCode !== null)
        return;
      try {
        if (grouped) process.kill(-child.pid, "SIGTERM");
        else child.kill("SIGTERM");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
      }
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    child.once("error", (error) => {
      console.error(error.message);
      process.exitCode = 1;
      server.close();
    });
    child.once("exit", (code) => {
      server.close();
      process.exitCode = code ?? 0;
    });
  }
}

try {
  if (command === "inspect")
    console.log(JSON.stringify(inspectGlb(await sourceBytes()), null, 2));
  else if (command === "prepare") await prepare();
  else if (command === "assets:prepare") await prepareHost();
  else if (command === "texture-candidate") {
    const encoder = args[args.indexOf("--encoder") + 1];
    if (!args.includes("--encoder") || !encoder)
      throw new Error(
        "Provide an explicitly installed local toktx --encoder path",
      );
    const size = args.includes("--size")
      ? Number(args[args.indexOf("--size") + 1])
      : undefined;
    if (size !== undefined && ![2048, 4096, 8192].includes(size))
      throw new Error("Candidate resolution must be 2048, 4096, or 8192");
    const report = await textureCandidate(
      await sourceBytes(),
      path.join(staging, "experiments", `${id}-uastc-${size ?? 8192}`),
      path.resolve(encoder),
      size,
    );
    console.log(JSON.stringify(report, null, 2));
  } else if (command === "assets:verify") await verifyHost();
  else if (command === "assets:publish") await publishHost(staging, args);
  else if (command === "assets:promote")
    await promote(staging, await declaration());
  else if (
    command === "serve" ||
    command === "preview" ||
    command === "calibrate"
  )
    await serve(command);
  else if (command === "validate") {
    await buildContent({ writeArtifact: false });
    console.log("Model declarations and collection links validated offline.");
  } else if (command === "apply-calibration") {
    const file = option("--file");
    if (!file)
      throw new Error("Provide --file with the local inspector export");
    const current = await declaration();
    const update = JSON.parse(await readFile(file, "utf8"));
    if (
      update.sourceHash !== current.sourceHash ||
      update.specimenId !== current.specimenId
    )
      throw new Error("Calibration export belongs to a different source");
    const next = modelSchema.parse({
      ...current,
      orientation: update.orientation,
      orientationReference:
        "orientationReference" in update
          ? update.orientationReference
          : current.orientationReference,
      translation: update.translation,
      calibration: update.calibration,
    });
    await writeFile(
      fromRepositoryRoot(`content/models/${id}.json`),
      JSON.stringify(next, null, 2) + "\n",
    );
    console.log(
      `Applied calibration for ${id}; rebuild content before reloading.`,
    );
  } else
    throw new Error(
      "Use inspect, prepare, validate, assets:prepare, assets:verify, serve, calibrate, or apply-calibration",
    );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
