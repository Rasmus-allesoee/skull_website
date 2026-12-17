/**
 * `pnpm media:publish` and `pnpm media:verify`: specimen photographs on the
 * free static host (ADR 0021).
 *
 *   pnpm media:publish                 publish every master waiting in
 *                                      .staging/photos/outgoing/
 *   pnpm media:publish SPEC-0021       only these specimens
 *   pnpm media:publish --dry-run       prepare and check the upload; nothing
 *                                      is pushed, uploaded or verified
 *   pnpm media:publish --setup         clone the private archive repository
 *   pnpm media:publish --setup --scratch
 *                                      an empty archive for dry runs
 *   pnpm media:publish --migrate       publish the photos still committed
 *                                      under public/media/specimens/
 *   pnpm media:verify [SPEC-…]         check recorded files on the host
 *
 * Order: prepare into the archive, push the archive (the durable copy),
 * deploy the host, verify every file on it, and only then keep the records
 * in content/media-files/ that let pages refer to the files.
 */
import { spawn } from "node:child_process";
import { readdir, rm, rmdir } from "node:fs/promises";
import path from "node:path";

import type { PhotoFiles } from "../../src/domain/content/photoFiles";
import { canonicalViews } from "../../src/domain/content/types";
import type { CanonicalView } from "../../src/domain/content/types";
import { buildContent } from "../lib/content";
import { fromRepositoryRoot } from "../lib/paths";
import {
  assertPhotoArchive,
  checkArchiveHasPhotos,
  commitPhotoArchive,
  deployPhotoHost,
  initPhotoArchive,
  outgoingMasters,
  photoArchiveDirectory,
  photoFilesDirectory,
  preparePhotos,
  printPhotoHostError,
  readPhotoFiles,
  verifyPhotos,
} from "../lib/photo-host";
import { outgoingPhotosDirectory } from "../lib/specimen-derivatives";

const archiveRepository = "Rasmus-allesoee/skull-collection-media";

const [command = "publish", ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((arg) => arg.startsWith("--")));
const specimenIds = rest.filter((arg) => /^SPEC-\d{4,}$/.test(arg));
const unknown = rest.filter(
  (arg) => !arg.startsWith("--") && !/^SPEC-\d{4,}$/.test(arg),
);

function run(command: string, args: string[], cwd = fromRepositoryRoot()) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${command} ${args.join(" ")} exited with ${code}`)),
    );
  });
}

async function setUpArchive() {
  const archive = photoArchiveDirectory();
  if (flags.has("--scratch")) {
    // An empty archive for a dry run, such as the test review repository's.
    await initPhotoArchive(archive);
    console.log(`Set up an empty scratch photo archive at ${archive}.`);
    return;
  }
  try {
    await assertPhotoArchive(archive);
    console.log(`The photo archive is ready at ${archive}.`);
    return;
  } catch {
    // Not cloned yet.
  }
  await run("gh", ["repo", "clone", archiveRepository, archive]);
  try {
    await assertPhotoArchive(archive);
  } catch {
    // A new, empty archive repository gets its fixed files.
    const entries = (await readdir(archive)).filter(
      (entry) => entry !== ".git",
    );
    if (entries.length > 0)
      throw new Error(`${archive} is not a photo archive.`);
    await initPhotoArchive(archive);
    await commitPhotoArchive("Set up the static photo host", archive);
  }
  console.log(`Cloned the photo archive to ${archive}.`);
}

async function waitingSpecimens(): Promise<string[]> {
  try {
    return (await readdir(outgoingPhotosDirectory))
      .filter((entry) => /^SPEC-\d{4,}$/.test(entry))
      .sort();
  } catch {
    return [];
  }
}

/** Masters still committed under `public/media/specimens/` (before Gate 6). */
async function committedMasters(specimenId: string) {
  const directory = fromRepositoryRoot(
    "public",
    "media",
    "specimens",
    specimenId,
  );
  const pattern = new RegExp(
    `^${specimenId}__(${canonicalViews.join("|")})\\.webp$`,
  );
  return (await readdir(directory))
    .flatMap((file) => {
      const match = pattern.exec(file);
      return match
        ? [
            {
              view: match[1] as CanonicalView,
              file: path.join(directory, file),
            },
          ]
        : [];
    })
    .sort(
      (a, b) => canonicalViews.indexOf(a.view) - canonicalViews.indexOf(b.view),
    );
}

async function publish() {
  const dryRun = flags.has("--dry-run");
  const migrate = flags.has("--migrate");
  const archive = photoArchiveDirectory();
  await assertPhotoArchive(archive);
  if (!dryRun) await run("git", ["pull", "-q", "--ff-only"], archive);

  const ids =
    specimenIds.length > 0
      ? specimenIds
      : migrate
        ? (await readdir(fromRepositoryRoot("public", "media", "specimens")))
            .filter((entry) => /^SPEC-\d{4,}$/.test(entry))
            .sort()
        : await waitingSpecimens();
  if (ids.length === 0) {
    console.log("No photos are waiting in .staging/photos/outgoing/.");
    return;
  }

  const records: PhotoFiles[] = [];
  const published: { id: string; files: string[] }[] = [];
  for (const id of ids) {
    const masters = migrate
      ? await committedMasters(id)
      : await outgoingMasters(id);
    if (masters.length === 0)
      throw new Error(`${id} has no masters to publish.`);
    const record = await preparePhotos(id, masters, archive);
    records.push(record);
    published.push({ id, files: masters.map((master) => master.file) });
    console.log(
      `Prepared ${id}: ${masters.map((master) => master.view).join(", ")}.`,
    );
  }
  await checkArchiveHasPhotos(records, archive);

  if (dryRun) {
    const { files } = await deployPhotoHost({ archive, dryRun: true });
    console.log(
      `Dry run: the host would serve ${files} files. Nothing was pushed, uploaded or verified; the records in content/media-files/ were written.`,
    );
    return;
  }

  const message =
    ids.length === 1
      ? `Publish ${ids[0]}`
      : `Publish ${ids.length} specimens' photos`;
  await commitPhotoArchive(message, archive);
  const { files } = await deployPhotoHost({ archive });
  const verified = await verifyPhotos(records);
  console.log(
    `Deployed ${files} files; verified ${verified.files} on the host byte for byte.`,
  );

  // The masters are now on the host and in the archive.
  for (const { files: masters } of published) {
    for (const file of masters) await rm(file, { force: true });
    await rmdir(path.dirname(masters[0]!)).catch(() => undefined);
  }
  const build = await buildContent({ writeArtifact: true });
  console.log(
    `The content build passed with ${build.collection.media.length} photos. Commit content/media-files/${ids.length === 1 ? `${ids[0]}.json` : ""} with the specimen.`,
  );
}

async function verify() {
  const ids =
    specimenIds.length > 0
      ? specimenIds
      : (await readdir(photoFilesDirectory))
          .filter((file) => file.endsWith(".json"))
          .map((file) => file.replace(/\.json$/, ""))
          .sort();
  const records: PhotoFiles[] = [];
  for (const id of ids) {
    const record = await readPhotoFiles(id);
    if (!record)
      throw new Error(`${id} has no record in content/media-files/.`);
    records.push(record);
  }
  const { files } = await verifyPhotos(records, { attempts: 1 });
  console.log(
    `Verified ${files} files of ${records.length} specimens on the host.`,
  );
}

try {
  if (unknown.length > 0)
    throw new Error(`Unknown arguments: ${unknown.join(" ")}`);
  if (command === "publish" && flags.has("--setup")) await setUpArchive();
  else if (command === "publish") await publish();
  else if (command === "verify") await verify();
  else throw new Error(`Unknown command ${command}; use publish or verify.`);
} catch (error) {
  printPhotoHostError(error);
}
