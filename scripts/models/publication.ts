import { spawn } from "node:child_process";
import { readFile, writeFile, readdir } from "node:fs/promises";
import path from "node:path";

import {
  modelSchema,
  type ModelDeclaration,
} from "../../src/domain/models/model";
import { fromRepositoryRoot } from "../lib/paths";
import { sha256 } from "./glb";

export function assertAssetOnly(config: {
  assets?: { directory?: string; [key: string]: unknown };
  [key: string]: unknown;
}) {
  if (
    Object.keys(config).some(
      (key) =>
        !["name", "compatibility_date", "workers_dev", "assets"].includes(key),
    ) ||
    config.assets?.directory !== "./asset-host" ||
    Object.keys(config.assets).some(
      (key) => !["directory", "not_found_handling"].includes(key),
    )
  )
    throw new Error(
      "Only the reviewed asset-only configuration is permitted; scripts and billable bindings are forbidden",
    );
}

interface Resource {
  path: string;
  bytes: number;
  sha256: string;
  mime: string;
}
interface Release {
  inventory: Resource[];
  inventoryHash: string;
}

async function releaseAt(staging: string): Promise<Release> {
  const release = JSON.parse(
    await readFile(path.join(staging, "release.json"), "utf8"),
  ) as Release;
  if (release.inventoryHash !== sha256(JSON.stringify(release.inventory)))
    throw new Error("Prepared inventory changed");
  return release;
}

export async function publishHost(staging: string, args: string[]) {
  const config = JSON.parse(
    await readFile(path.join(staging, "wrangler.json"), "utf8"),
  );
  assertAssetOnly(config);
  const release = await releaseAt(staging);
  const host = path.join(staging, "asset-host");
  const entries = await readdir(host, { recursive: true, withFileTypes: true });
  const actual = entries
    .filter((e) => e.isFile())
    .map((e) =>
      path
        .relative(host, path.join(e.parentPath, e.name))
        .replaceAll(path.sep, "/"),
    )
    .sort();
  const expected = [...release.inventory.map((r) => r.path), "_headers"].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(
      "Upload directory has missing or unreviewed files; prepare it again",
    );
  for (const r of release.inventory) {
    const bytes = await readFile(path.join(host, r.path));
    if (
      bytes.length !== r.bytes ||
      sha256(bytes) !== r.sha256 ||
      bytes.length > 25 * 1024 * 1024
    )
      throw new Error(`Prepared upload mismatch: ${r.path}`);
  }
  const dry = args.includes("--dry-run");
  if (
    !dry &&
    (args[args.indexOf("--release") + 1] !== release.inventoryHash ||
      !args.includes("--confirm-free-account"))
  )
    throw new Error(
      `Review release ${release.inventoryHash} and account/publication authorization, then supply --release and --confirm-free-account. No upload performed.`,
    );
  const child = spawn(
    "pnpm",
    [
      "exec",
      "wrangler",
      "deploy",
      "--config",
      path.join(staging, "wrangler.json"),
      ...(dry
        ? ["--dry-run", "--outdir", path.join(staging, "wrangler-dryrun")]
        : []),
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        WRANGLER_SEND_METRICS: "false",
        ...(dry
          ? { XDG_CONFIG_HOME: path.join(staging, "wrangler-local") }
          : {}),
      },
    },
  );
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`Asset deployment command exited ${code}`)),
    );
  });
}

export async function promote(staging: string, model: ModelDeclaration) {
  const delivery = JSON.parse(
    await readFile(path.join(staging, "verified-delivery.json"), "utf8"),
  );
  const release = await releaseAt(staging);
  if (delivery.inventoryHash !== release.inventoryHash)
    throw new Error(
      "Delivery verification does not match the prepared release",
    );
  for (const r of model.resources) {
    if (
      !release.inventory.some(
        (file) =>
          file.path ===
            `models/${model.specimenId}/${model.revision}/${r.path}` &&
          file.sha256 === r.sha256 &&
          file.bytes === r.bytes,
      )
    )
      throw new Error(
        "Verified release does not contain the current model revision",
      );
  }
  const published = modelSchema.parse({
    ...model,
    publicationStatus: "published",
    delivery: {
      verifiedOrigin: delivery.verifiedOrigin,
      inventoryHash: delivery.inventoryHash,
    },
  });
  await writeFile(
    fromRepositoryRoot(`content/models/${model.specimenId}.json`),
    JSON.stringify(published, null, 2) + "\n",
  );
  await writeFile(
    fromRepositoryRoot("content/model-assets.json"),
    JSON.stringify({ schemaVersion: 1, retained: release.inventory }, null, 2) +
      "\n",
  );
  console.log(
    `Promoted ${model.specimenId} using verified delivery; review and commit the declarations before a site release. No site deployment performed.`,
  );
}
