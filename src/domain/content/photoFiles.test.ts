// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  checkArchiveHasPhotos,
  initPhotoArchive,
  preparePhotos,
  sha256,
} from "../../../scripts/lib/photo-host";
import { photoFolderName } from "../../../scripts/lib/photo-folder";

import {
  expectedVariantWidths,
  photoFilesSchema,
  photoFileUrl,
} from "./photoFiles";

const fixture = path.join(
  process.cwd(),
  "tests/fixtures/photos/SPEC-0018__lateral.webp",
);

describe(
  "publishing photos to the static host (ADR 0021)",
  { timeout: 60_000 },
  () => {
    let work: string;
    let archive: string;
    let records: string;
    beforeAll(async () => {
      work = await mkdtemp(path.join(tmpdir(), "photo-host-"));
      archive = path.join(work, "archive");
      records = path.join(work, "records");
      await initPhotoArchive(archive);
    });
    afterAll(async () => {
      await rm(work, { recursive: true, force: true });
    });

    it("writes the master and every variant below it, and records them", async () => {
      const record = await preparePhotos(
        "SPEC-9999",
        [{ view: "lateral", file: fixture }],
        archive,
        records,
      );
      expect(photoFilesSchema.parse(record)).toEqual(record);
      const [photo] = record.photos;
      const master = await readFile(fixture);
      expect(photo!.sha256).toBe(sha256(master));
      expect(photo!.path).toBe(
        `specimens/SPEC-9999/${photoFolderName("lateral", sha256(master))}`,
      );
      expect(photo!.variants.map((variant) => variant.width)).toEqual(
        expectedVariantWidths(photo!.width),
      );
      const folder = path.join(archive, "public", ...photo!.path.split("/"));
      expect((await readdir(folder)).sort()).toEqual(
        [
          ...photo!.variants.map((v) => `${v.width}.webp`),
          `${photo!.width}.webp`,
        ].sort(),
      );
      expect(photoFileUrl(record.origin, photo!, 640)).toBe(
        `${record.origin}/${photo!.path}/640.webp`,
      );
      await checkArchiveHasPhotos([record], archive);
      // The record on disk is what was returned.
      expect(
        JSON.parse(
          await readFile(path.join(records, "SPEC-9999.json"), "utf8"),
        ),
      ).toEqual(record);
    });

    it("reuses a published folder instead of changing its files", async () => {
      const before = JSON.parse(
        await readFile(path.join(records, "SPEC-9999.json"), "utf8"),
      );
      const again = await preparePhotos(
        "SPEC-9999",
        [{ view: "lateral", file: fixture }],
        archive,
        records,
      );
      expect(again).toEqual(before);
    });

    it("refuses to overwrite a published file with other bytes", async () => {
      const record = photoFilesSchema.parse(
        JSON.parse(
          await readFile(path.join(records, "SPEC-9999.json"), "utf8"),
        ),
      );
      const photo = record.photos[0]!;
      const master = path.join(
        archive,
        "public",
        ...photo.path.split("/"),
        `${photo.width}.webp`,
      );
      await writeFile(master, "changed");
      await expect(checkArchiveHasPhotos([record], archive)).rejects.toThrow(
        /other bytes/,
      );
      await expect(
        preparePhotos(
          "SPEC-9999",
          [{ view: "lateral", file: fixture }],
          archive,
          records,
        ),
      ).rejects.toThrow(/published files never change/);
    });
  },
);
