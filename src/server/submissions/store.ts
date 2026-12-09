import { createHash } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import {
  BlobNotFoundError,
  BlobPreconditionFailedError,
  del,
  get,
  head,
  issueSignedToken,
  list,
  presignUrl,
  put,
} from "@vercel/blob";

/**
 * The private intake store (plan sections 3.4 and 9.1). On Vercel it is the
 * environment's private Blob store, reached with short-lived OIDC
 * credentials; locally it is an ignored folder, so hosted mode can be tested
 * without an account (plan section 9.3).
 *
 * Layout:
 * - `keys/signing.json` — the website's own token keys;
 * - `submissions/{ID}/status.json` — state and history, no personal data;
 * - `submissions/{ID}/r{n}/submission.json` — the payload, with contact data;
 * - `submissions/{ID}/r{n}/photos/{view}.{ext}` — the uploaded photos;
 * - `submissions/{ID}/r{n}/candidates/…` — what processing keeps for review
 *   and ingest once the photos are deleted.
 */
export interface StoredFile {
  pathname: string;
  size: number;
  uploadedAt: Date;
}

export interface IntakeStore {
  kind: "blob" | "local";
  /** The parsed JSON at a path, or null when there is none. */
  readJson(pathname: string): Promise<unknown>;
  /** The parsed JSON and a version tag for {@link IntakeStore.writeJson}'s `ifVersion`. */
  readVersioned(
    pathname: string,
  ): Promise<{ value: unknown; version: string } | null>;
  /**
   * Writes JSON. With `overwrite: false` an existing file is kept and the
   * result is `exists`, so two instances racing to create one file agree.
   * With `ifVersion`, the file is replaced only if it has not changed since
   * it was read; otherwise the result is `conflict`.
   */
  writeJson(
    pathname: string,
    value: unknown,
    options: { overwrite: boolean; ifVersion?: string },
  ): Promise<"written" | "exists" | "conflict">;
  /** Size and media type of a stored file, or null when there is none. */
  stat(pathname: string): Promise<{ size: number; contentType: string } | null>;
  /** The raw bytes at a path, or null when there is none. */
  readBytes(
    pathname: string,
  ): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  /** Every file under a prefix (which should end with `/`). */
  list(prefix: string): Promise<StoredFile[]>;
  /** Deletes files; missing ones are ignored. */
  remove(pathnames: string[]): Promise<void>;
  /** A short-lived link to download one file, when the store can make one. */
  downloadUrl?(pathname: string, validMs: number): Promise<string>;
}

/**
 * The ETag as `ifMatch` expects it. A CDN may weaken a compressed
 * response's tag (`W/"…"`); the blob's version is the quoted value.
 */
export function strongEtag(etag: string): string {
  return etag.replace(/^W\//, "");
}

/** A store path: no empty, dot or traversal segments. */
export const safePathname = /^[A-Za-z0-9][\w.-]*(?:\/[A-Za-z0-9][\w.-]*)*$/;

export function createBlobStore(): IntakeStore {
  return {
    kind: "blob",
    async readJson(pathname) {
      const result = await get(pathname, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200) return null;
      return JSON.parse(await new Response(result.stream).text());
    },
    async readVersioned(pathname) {
      const result = await get(pathname, {
        access: "private",
        useCache: false,
        // Uncompressed, so the response carries the blob's own strong ETag:
        // a compressed response's weak ETag never satisfies `ifMatch`.
        headers: { "accept-encoding": "identity" },
      });
      if (!result || result.statusCode !== 200) return null;
      return {
        value: JSON.parse(await new Response(result.stream).text()),
        version: strongEtag(result.blob.etag),
      };
    },
    async writeJson(pathname, value, { overwrite, ifVersion }) {
      try {
        await put(pathname, `${JSON.stringify(value, null, 2)}\n`, {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: overwrite || ifVersion !== undefined,
          ...(ifVersion !== undefined ? { ifMatch: ifVersion } : {}),
          contentType: "application/json",
        });
        return "written";
      } catch (error) {
        if (
          ifVersion !== undefined &&
          error instanceof BlobPreconditionFailedError
        ) {
          return "conflict";
        }
        if (
          !overwrite &&
          (error instanceof BlobPreconditionFailedError ||
            (error instanceof Error && /already exists/i.test(error.message)))
        ) {
          return "exists";
        }
        throw error;
      }
    },
    async stat(pathname) {
      try {
        const result = await head(pathname);
        return { size: result.size, contentType: result.contentType };
      } catch (error) {
        if (error instanceof BlobNotFoundError) return null;
        throw error;
      }
    },
    async readBytes(pathname) {
      const result = await get(pathname, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200) return null;
      return {
        bytes: new Uint8Array(await new Response(result.stream).arrayBuffer()),
        contentType: result.blob.contentType,
      };
    },
    async list(prefix) {
      const files: StoredFile[] = [];
      let cursor: string | undefined;
      do {
        const page = await list({
          prefix,
          limit: 1000,
          ...(cursor ? { cursor } : {}),
        });
        for (const blob of page.blobs) {
          files.push({
            pathname: blob.pathname,
            size: blob.size,
            uploadedAt: blob.uploadedAt,
          });
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return files;
    },
    async downloadUrl(pathname, validMs) {
      const validUntil = Date.now() + validMs;
      const token = await issueSignedToken({
        pathname,
        operations: ["get"],
        validUntil,
      });
      const { presignedUrl } = await presignUrl(token, {
        operation: "get",
        pathname,
        access: "private",
        validUntil,
      });
      return presignedUrl;
    },
    async remove(pathnames) {
      // One call deletes many files; Blob counts it as one operation.
      for (let start = 0; start < pathnames.length; start += 500) {
        await del(pathnames.slice(start, start + 500));
      }
    },
  };
}

/** The local stand-in, under ignored `.staging/intake-local/`. */
export const localStoreRoot = path.join(
  process.cwd(),
  ".staging",
  "intake-local",
);

export function localStorePath(pathname: string): string {
  if (!safePathname.test(pathname)) {
    throw new Error(`Unsafe store path: ${pathname}`);
  }
  return path.join(localStoreRoot, ...pathname.split("/"));
}

const contentTypeFor = (pathname: string) => {
  const extension = path.extname(pathname).toLowerCase();
  return extension === ".png"
    ? "image/png"
    : extension === ".webp"
      ? "image/webp"
      : extension === ".jpg" || extension === ".jpeg"
        ? "image/jpeg"
        : extension === ".json"
          ? "application/json"
          : "application/octet-stream";
};

const missing = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === "ENOENT";

export function createLocalStore(): IntakeStore {
  const readText = async (pathname: string) => {
    try {
      return await readFile(localStorePath(pathname), "utf8");
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
  };
  const versionOf = (text: string) =>
    createHash("sha256").update(text).digest("hex");
  return {
    kind: "local",
    async readJson(pathname) {
      const text = await readText(pathname);
      return text === null ? null : JSON.parse(text);
    },
    async readVersioned(pathname) {
      const text = await readText(pathname);
      return text === null
        ? null
        : { value: JSON.parse(text), version: versionOf(text) };
    },
    async writeJson(pathname, value, { overwrite, ifVersion }) {
      const file = localStorePath(pathname);
      await mkdir(path.dirname(file), { recursive: true });
      if (ifVersion !== undefined) {
        // One local process; a compare-then-write is enough here.
        const current = await readText(pathname);
        if (current === null || versionOf(current) !== ifVersion) {
          return "conflict";
        }
        await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
        return "written";
      }
      try {
        await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, {
          flag: overwrite ? "w" : "wx",
        });
        return "written";
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") return "exists";
        throw error;
      }
    },
    async stat(pathname) {
      try {
        const info = await stat(localStorePath(pathname));
        return { size: info.size, contentType: contentTypeFor(pathname) };
      } catch (error) {
        if (missing(error)) return null;
        throw error;
      }
    },
    async readBytes(pathname) {
      try {
        return {
          bytes: new Uint8Array(await readFile(localStorePath(pathname))),
          contentType: contentTypeFor(pathname),
        };
      } catch (error) {
        if (missing(error)) return null;
        throw error;
      }
    },
    async list(prefix) {
      const files: StoredFile[] = [];
      const walk = async (directory: string, relative: string) => {
        let entries;
        try {
          entries = await readdir(directory, { withFileTypes: true });
        } catch (error) {
          if (missing(error)) return;
          throw error;
        }
        for (const entry of entries) {
          const pathname = relative ? `${relative}/${entry.name}` : entry.name;
          const full = path.join(directory, entry.name);
          if (entry.isDirectory()) await walk(full, pathname);
          else if (pathname.startsWith(prefix)) {
            const info = await stat(full);
            files.push({ pathname, size: info.size, uploadedAt: info.mtime });
          }
        }
      };
      await walk(localStoreRoot, "");
      return files.sort((a, b) => a.pathname.localeCompare(b.pathname));
    },
    async remove(pathnames) {
      for (const pathname of pathnames) {
        await rm(localStorePath(pathname), { force: true });
      }
    },
  };
}

/** Writes uploaded bytes to the local stand-in (local hosted mode only). */
export async function writeLocalUpload(pathname: string, bytes: Uint8Array) {
  const file = localStorePath(pathname);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
}

/**
 * An in-memory store for tests and scripts. `put` stands in for a browser
 * upload or a workflow writing a file; `clock` dates each write, so a test
 * with its own clock sees consistent upload times.
 */
export function createMemoryStore(
  clock: () => Date = () => new Date(),
): IntakeStore & {
  files: Map<string, { bytes: Uint8Array; contentType: string; at: Date }>;
  put(pathname: string, bytes: Uint8Array | number, contentType: string): void;
} {
  const files = new Map<
    string,
    { bytes: Uint8Array; contentType: string; at: Date }
  >();
  const versions = new Map<string, number>();
  const text = (pathname: string) => {
    const file = files.get(pathname);
    return file ? new TextDecoder().decode(file.bytes) : null;
  };
  const write = (pathname: string, value: unknown) => {
    files.set(pathname, {
      bytes: new TextEncoder().encode(JSON.stringify(value)),
      contentType: "application/json",
      at: clock(),
    });
    versions.set(pathname, (versions.get(pathname) ?? 0) + 1);
  };
  return {
    kind: "blob",
    files,
    put(pathname, bytes, contentType) {
      files.set(pathname, {
        bytes: typeof bytes === "number" ? new Uint8Array(bytes) : bytes,
        contentType,
        at: clock(),
      });
      versions.set(pathname, (versions.get(pathname) ?? 0) + 1);
    },
    async readJson(pathname) {
      const body = text(pathname);
      return body === null ? null : JSON.parse(body);
    },
    async readVersioned(pathname) {
      const body = text(pathname);
      return body === null
        ? null
        : { value: JSON.parse(body), version: String(versions.get(pathname)) };
    },
    async writeJson(pathname, value, { overwrite, ifVersion }) {
      if (ifVersion !== undefined) {
        if (String(versions.get(pathname)) !== ifVersion) return "conflict";
      } else if (!overwrite && files.has(pathname)) {
        return "exists";
      }
      write(pathname, value);
      return "written";
    },
    async stat(pathname) {
      const file = files.get(pathname);
      return file
        ? { size: file.bytes.length, contentType: file.contentType }
        : null;
    },
    async readBytes(pathname) {
      const file = files.get(pathname);
      return file ? { bytes: file.bytes, contentType: file.contentType } : null;
    },
    async list(prefix) {
      return [...files.entries()]
        .filter(([pathname]) => pathname.startsWith(prefix))
        .map(([pathname, file]) => ({
          pathname,
          size: file.bytes.length,
          uploadedAt: file.at,
        }))
        .sort((a, b) => a.pathname.localeCompare(b.pathname));
    },
    async remove(pathnames) {
      for (const pathname of pathnames) {
        files.delete(pathname);
        versions.delete(pathname);
      }
    },
  };
}
