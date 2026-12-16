import { readdir, readFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";

import type { RuleSubject } from "../../src/domain/submissions/rules/types";
import { ruleRegistry } from "../../src/domain/submissions/rules/registry";
import type { PhotoAnswer } from "../../src/domain/submissions/schema";
import { photoArchiveDirectory } from "../lib/photo-host";
import {
  analysePhotoBytes,
  loadRulesConfig,
} from "../lib/submission-artifacts";

/**
 * `pnpm submissions:photo-report [--dir <folder>]` — recalibration aid for
 * the photo-quality rules (plan section 5.4). Runs the form's photo analysis
 * on every photo in a folder (default: the published specimen photographs),
 * applies the thresholds in `content/submissions/rules-config.json`, and
 * prints how many photos each rule would flag, with the statistics'
 * spread. Nothing is written.
 */

const quality = [
  "IMG-SHARP",
  "IMG-EXPOSURE",
  "IMG-FRAMING",
  "IMG-CAST",
  "IMG-SUBJECT-RES",
];
const argumentsList = process.argv.slice(2);
const dirIndex = argumentsList.indexOf("--dir");
// The published photos are in the archive's working copy (ADR 0021).
const directory =
  dirIndex >= 0
    ? path.resolve(argumentsList[dirIndex + 1] ?? "")
    : path.join(photoArchiveDirectory(), "public", "specimens");

async function listPhotos(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  // A published photo's folder holds its master and smaller variants, each
  // named by its width; only the master is checked.
  const widths = entries
    .map((entry) => /^(\d+)\.webp$/.exec(entry.name)?.[1])
    .filter((width): width is string => width !== undefined)
    .map(Number);
  const master = widths.length > 0 ? `${Math.max(...widths)}.webp` : null;
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) return listPhotos(full);
      if (master && /^\d+\.webp$/.test(entry.name)) {
        return entry.name === master ? [full] : [];
      }
      return /\.(jpe?g|png|webp)$/i.test(entry.name) ? [full] : [];
    }),
  );
  return nested.flat().sort();
}

const config = await loadRulesConfig();
const files = await listPhotos(directory);
if (files.length === 0) {
  console.error(`No JPEG, PNG or WebP photos in ${directory}.`);
  process.exit(1);
}

const rules = ruleRegistry.filter((rule) => quality.includes(rule.id));
const flagged = new Map<string, string[]>(quality.map((id) => [id, []]));
const values = {
  blur: [] as number[],
  clipped: [] as number[],
  highlight: [] as number[],
};
let estimated = 0;
let next = 0;

async function worker() {
  while (next < files.length) {
    const file = files[next++]!;
    const bytes = new Uint8Array(await readFile(file));
    const analysis = await analysePhotoBytes(bytes);
    if (analysis.quality.mask === "estimated") estimated += 1;
    else {
      values.blur.push(analysis.quality.blur);
      values.clipped.push(analysis.quality.clipped_highlights);
      values.highlight.push(analysis.quality.highlight_level);
    }
    const photo: PhotoAnswer = {
      file: "photos/lateral.png",
      media_type: "image/png",
      bytes: bytes.byteLength,
      width: analysis.width,
      height: analysis.height,
      sha256: "0".repeat(64),
      has_alpha: analysis.quality.mask === "alpha",
      fingerprint: analysis.fingerprint,
      subject: analysis.subject,
      quality: analysis.quality,
    };
    const subject: RuleSubject = {
      answers: { photos: { lateral: photo } },
      mode: "package",
      context: { config, today: "2000-01-01", taxa: [] },
      identification: null,
    };
    for (const rule of rules) {
      if (rule.check(subject).length > 0) {
        flagged.get(rule.id)!.push(path.relative(directory, file));
      }
    }
  }
}

await Promise.all(
  Array.from({ length: Math.min(4, availableParallelism()) }, worker),
);

const spread = (list: number[]) => {
  const sorted = [...list].sort((left, right) => left - right);
  const at = (share: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  return sorted.length
    ? `min ${sorted[0]} · median ${at(0.5)} · max ${sorted.at(-1)}`
    : "none";
};

console.log(
  `${files.length} photos in ${path.relative(process.cwd(), directory) || "."}`,
);
console.log(
  `${files.length - estimated} with an exact subject outline (transparent), ${estimated} with a background (quality rules wait for Gate 4).`,
);
console.log(
  `blur: ${spread(values.blur)} (warns above ${config.photos.quality.max_blur})`,
);
console.log(
  `clipped share: ${spread(values.clipped)} (warns above ${config.photos.quality.max_clipped_share})`,
);
console.log(
  `highlight level: ${spread(values.highlight)} (warns below ${config.photos.quality.min_highlight_level})`,
);
for (const [rule, list] of flagged) {
  console.log(
    `${rule}: ${list.length} flagged${list.length ? ` — ${list.slice(0, 8).join(", ")}${list.length > 8 ? ", …" : ""}` : ""}`,
  );
}
