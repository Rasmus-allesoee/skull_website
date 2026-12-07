import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  BlobNotFoundError,
  BlobPreconditionFailedError,
  get,
  head,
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
 * - `submissions/{ID}/r{n}/photos/{view}.{ext}` — the uploaded photos.
 */
export interface IntakeStore {
  kind: "blob" | "local";
  /** The parsed JSON at a path, or null when there is none. */
  readJson(pathname: string): Promise<unknown>;
  /**
   * Writes JSON. With `overwrite: false` an existing file is kept and the
   * result is `exists`, so two instances racing to create one file agree.
   */
  writeJson(
    pathname: string,
    value: unknown,
    options: { overwrite: boolean },
  ): Promise<"written" | "exists">;
  /** Size and media type of a stored file, or null when there is none. */
  stat(pathname: string): Promise<{ size: number; contentType: string } | null>;
}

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
    async writeJson(pathname, value, { overwrite }) {
      try {
        await put(pathname, `${JSON.stringify(value, null, 2)}\n`, {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: overwrite,
          contentType: "application/json",
        });
        return "written";
      } catch (error) {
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
  };
}

/** The local stand-in, under ignored `.staging/intake-local/`. */
export const localStoreRoot = path.join(
  process.cwd(),
  ".staging",
  "intake-local",
);

const safePathname = /^[A-Za-z0-9][\w.-]*(?:\/[A-Za-z0-9][\w.-]*)*$/;

export function localStorePath(pathname: string): string {
  if (!safePathname.test(pathname)) {
    throw new Error(`Unsafe store path: ${pathname}`);
  }
  return path.join(localStoreRoot, ...pathname.split("/"));
}

export function createLocalStore(): IntakeStore {
  return {
    kind: "local",
    async readJson(pathname) {
      try {
        return JSON.parse(await readFile(localStorePath(pathname), "utf8"));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async writeJson(pathname, value, { overwrite }) {
      const file = localStorePath(pathname);
      await mkdir(path.dirname(file), { recursive: true });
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
        const extension = path.extname(pathname).toLowerCase();
        return {
          size: info.size,
          contentType:
            extension === ".png"
              ? "image/png"
              : extension === ".webp"
                ? "image/webp"
                : extension === ".jpg" || extension === ".jpeg"
                  ? "image/jpeg"
                  : "application/octet-stream",
        };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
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
