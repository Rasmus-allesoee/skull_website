import { readFile, writeFile, rename, rm } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { mediaSourceSchema } from "../../src/domain/content/schemas";
import type { IngestFile } from "../../src/domain/submissions/ingest";
import type { SubmissionAnswers } from "../../src/domain/submissions/schema";
import { fromRepositoryRoot } from "./paths";

export async function correctionMedia(target: SubmissionAnswers["correction"]) {
  if (!target) return [];
  const file = fromRepositoryRoot(
    "content",
    "media",
    target.specimen_id + ".json",
  );
  return [mediaSourceSchema.parse(JSON.parse(await readFile(file, "utf8")))];
}

async function replaceFile(path: string, contents: string) {
  const tmp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(tmp, contents, { flag: "wx" });
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true });
  }
}

/** New files stay create-only. Restore existing files byte for byte on a failed build. */
export class IngestWrites {
  readonly paths: string[] = [];
  private readonly backups = new Map<
    string,
    { before: string; after: string }
  >();
  async write(file: IngestFile) {
    const path = fromRepositoryRoot(file.path);
    if (file.previous === undefined)
      await writeFile(path, file.contents, { flag: "wx" });
    else {
      const before = await readFile(path, "utf8");
      if (!isDeepStrictEqual(JSON.parse(before), JSON.parse(file.previous)))
        throw new Error(
          file.path +
            " changed during ingest. Review the current record again.",
        );
      await replaceFile(path, file.contents);
      this.backups.set(path, { before, after: file.contents });
    }
    this.paths.push(path);
  }
  async rollback() {
    for (const file of [...this.paths].reverse()) {
      const backup = this.backups.get(file);
      if (!backup) await rm(file, { force: true });
      else if ((await readFile(file, "utf8")) === backup.after)
        await replaceFile(file, backup.before);
      else
        console.error(
          "Skipped rollback of a concurrently edited file: " + file,
        );
    }
  }
}
