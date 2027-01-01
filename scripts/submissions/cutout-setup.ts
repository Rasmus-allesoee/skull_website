import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import {
  cutoutModels,
  cutoutPython,
  cutoutWorkerDirectory,
  modelCatalogue,
  modelsDirectory,
} from "../lib/cutout";
import { fromRepositoryRoot } from "../lib/paths";

/**
 * `pnpm submissions:cutout-setup [--download]` prepares automatic cut-outs
 * (plan section 6.1):
 *
 * 1. A Python 3.12–3.14 virtual environment in ignored .staging/cutout-env
 *    with the pinned worker requirements. Set SKULL_CUTOUT_PYTHON to use an
 *    existing interpreter instead.
 * 2. The pinned models in ignored .staging/cutout-models (or
 *    SKULL_CUTOUT_MODELS), each file checked against its SHA-256. Missing
 *    files are listed with their size; they are downloaded only with
 *    --download, from the URLs in scripts/submissions/cutout/models.json.
 */

const download = process.argv.includes("--download");

await prepareEnvironment();
await prepareModels();
console.log("Automatic cut-outs are ready.");

async function prepareEnvironment() {
  if (process.env.SKULL_CUTOUT_PYTHON) {
    console.log(
      `Using SKULL_CUTOUT_PYTHON (${process.env.SKULL_CUTOUT_PYTHON}).`,
    );
  } else if (!existsSync(cutoutPython())) {
    const base = ["python3.12", "python3.13", "python3.14", "python3", "python"]
      .map((command) => ({ command, version: pythonVersion(command) }))
      .find(
        ({ version }) =>
          version && version[0] === 3 && version[1]! >= 12 && version[1]! <= 14,
      );
    if (!base) {
      throw new Error(
        "Automatic cut-outs need Python 3.12, 3.13 or 3.14 (on a Mac, for Apple silicon: PyTorch has no Intel Mac build). Install one, or set SKULL_CUTOUT_PYTHON to an interpreter that has the packages in scripts/submissions/cutout/requirements.txt.",
      );
    }
    const environment = fromRepositoryRoot(".staging", "cutout-env");
    console.log(
      `Creating ${path.relative(process.cwd(), environment)} with ${base.command}.`,
    );
    execFileSync(base.command, ["-m", "venv", environment], {
      stdio: "inherit",
    });
  }
  const python = cutoutPython();
  console.log(
    "Installing the pinned worker requirements (about 1 GB on first run).",
  );
  execFileSync(
    python,
    [
      "-I",
      "-m",
      "pip",
      "install",
      "--quiet",
      "-r",
      path.join(cutoutWorkerDirectory, "requirements.txt"),
    ],
    { stdio: "inherit" },
  );
}

async function prepareModels() {
  const directory = modelsDirectory();
  const missing: {
    name: string;
    url: string;
    bytes: number;
    sha256: string;
    target: string;
  }[] = [];
  for (const id of Object.values(cutoutModels)) {
    const model = modelCatalogue.models[id]!;
    for (const file of model.files) {
      const target =
        model.path === file.name
          ? path.join(directory, file.name)
          : path.join(directory, model.path, file.name);
      if (existsSync(target) && (await sha256(target)) === file.sha256)
        continue;
      missing.push({ ...file, target });
    }
  }
  if (missing.length === 0) {
    console.log(
      `Models verified in ${path.relative(process.cwd(), directory)}.`,
    );
    return;
  }
  const total = missing.reduce((sum, file) => sum + file.bytes, 0);
  if (!download) {
    throw new Error(
      `${missing.length} model file(s) are missing or changed (${(total / 1e9).toFixed(2)} GB):\n${missing
        .map((file) => `  ${file.name} from ${file.url}`)
        .join(
          "\n",
        )}\nRun pnpm submissions:cutout-setup --download to fetch them.`,
    );
  }
  for (const file of missing) {
    await mkdir(path.dirname(file.target), { recursive: true });
    const partial = `${file.target}.part`;
    console.log(
      `Downloading ${file.name} (${(file.bytes / 1e6).toFixed(0)} MB).`,
    );
    const response = await fetch(file.url);
    if (!response.ok || !response.body) {
      throw new Error(`${file.url}: HTTP ${response.status}`);
    }
    await pipeline(
      Readable.fromWeb(response.body as never),
      createWriteStream(partial),
    );
    const actual = await sha256(partial);
    if (actual !== file.sha256 || (await stat(partial)).size !== file.bytes) {
      await rm(partial, { force: true });
      throw new Error(`${file.name}: checksum mismatch (got ${actual}).`);
    }
    await rename(partial, file.target);
  }
}

function pythonVersion(command: string): number[] | null {
  try {
    const output = execFileSync(
      command,
      [
        "-I",
        "-c",
        "import sys; print(sys.version_info[0], sys.version_info[1])",
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    return output.trim().split(" ").map(Number);
  } catch {
    return null;
  }
}

function sha256(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });
}
