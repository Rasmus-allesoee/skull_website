import { unzipSync, zipSync } from "fflate";
import type { Zippable } from "fflate";

import { submissionPayloadSchema } from "./schema";
import type { SubmissionPayload } from "./schema";

/**
 * Submission packages (package mode, plan section 3.1): a `.zip` holding
 * `submission.json` and the photos under `photos/`. The form writes one in
 * the browser (Gate 3); `pnpm submissions:ingest` reads it.
 *
 * Reading enforces fixed limits before anything is decompressed, accepts
 * only the expected file names, and checks every photo's size and SHA-256
 * against the payload, so a damaged or altered package is refused.
 */

export const packagePayloadPath = "submission.json";
const photoPathPattern = /^photos\/[A-Za-z0-9][\w.-]*$/;
export const packageLimits = {
  entries: 12,
  payloadBytes: 1024 * 1024,
  photoBytes: 60 * 1024 * 1024,
  totalBytes: 300 * 1024 * 1024,
} as const;

export class PackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PackageError";
  }
}

export interface SubmissionPackage {
  payload: SubmissionPayload;
  /** Photo bytes by package path, such as `photos/lateral.jpg`. */
  photos: Map<string, Uint8Array>;
}

/** Builds a package. Photos are stored without recompression. */
export function createSubmissionPackage(
  payload: SubmissionPayload,
  photos: ReadonlyMap<string, Uint8Array>,
): Uint8Array {
  const entries: Zippable = {
    [packagePayloadPath]: [
      new TextEncoder().encode(
        `${JSON.stringify(submissionPayloadSchema.parse(payload), null, 2)}\n`,
      ),
      { level: 6 },
    ],
  };
  for (const [path, bytes] of photos) {
    if (!photoPathPattern.test(path)) {
      throw new PackageError(`Unsafe photo path ${path}`);
    }
    entries[path] = [bytes, { level: 0 }];
  }
  // A fixed timestamp keeps packages byte-identical for identical content.
  return zipSync(entries, { mtime: new Date("2000-01-01T00:00:00Z") });
}

export async function readSubmissionPackage(
  archive: Uint8Array,
): Promise<SubmissionPackage> {
  if (archive.length > packageLimits.totalBytes) {
    throw new PackageError("The package is larger than 300 MB.");
  }

  const declared = new Map<string, number>();
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(archive, {
      filter: (file) => {
        if (file.name.endsWith("/")) return false;
        const limit =
          file.name === packagePayloadPath
            ? packageLimits.payloadBytes
            : photoPathPattern.test(file.name)
              ? packageLimits.photoBytes
              : null;
        if (limit === null) {
          throw new PackageError(
            `Unexpected file in the package: ${file.name}`,
          );
        }
        if (file.originalSize > limit) {
          throw new PackageError(`${file.name} is larger than its limit.`);
        }
        declared.set(file.name, file.originalSize);
        if (declared.size > packageLimits.entries) {
          throw new PackageError("The package holds too many files.");
        }
        return true;
      },
    });
  } catch (error) {
    if (error instanceof PackageError) throw error;
    throw new PackageError(
      `The package is not a readable ZIP file (${error instanceof Error ? error.message : String(error)}).`,
    );
  }

  for (const [name, bytes] of Object.entries(files)) {
    if (bytes.length !== declared.get(name)) {
      throw new PackageError(`${name} is damaged: its size does not match.`);
    }
  }

  const payloadBytes = files[packagePayloadPath];
  if (!payloadBytes)
    throw new PackageError("The package has no submission.json.");
  let json: unknown;
  try {
    json = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(payloadBytes),
    );
  } catch {
    throw new PackageError("submission.json is not valid UTF-8 JSON.");
  }
  const parsed = submissionPayloadSchema.safeParse(json);
  if (!parsed.success) {
    throw new PackageError(
      `submission.json does not match the submission schema: ${parsed.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
    );
  }
  const payload = parsed.data;

  const photos = new Map<string, Uint8Array>();
  const described = Object.values(payload.answers.photos ?? {}).filter(
    (photo) => photo !== undefined,
  );
  for (const photo of described) {
    const bytes = files[photo.file];
    if (!bytes) throw new PackageError(`The package is missing ${photo.file}.`);
    if (bytes.length !== photo.bytes) {
      throw new PackageError(
        `${photo.file} is ${bytes.length} bytes, not ${photo.bytes}.`,
      );
    }
    if ((await sha256Hex(bytes)) !== photo.sha256) {
      throw new PackageError(
        `${photo.file} does not match its SHA-256 checksum.`,
      );
    }
    photos.set(photo.file, bytes);
  }
  const unused = Object.keys(files).filter(
    (name) => name !== packagePayloadPath && !photos.has(name),
  );
  if (unused.length > 0) {
    throw new PackageError(
      `Photos not described in submission.json: ${unused.join(", ")}`,
    );
  }
  return { payload, photos };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes as Uint8Array<ArrayBuffer>,
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
