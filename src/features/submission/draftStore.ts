import type { CanonicalView } from "@/domain/content/types";

import { parseDraft } from "./draft";
import type { Draft } from "./draft";

/**
 * Local draft storage (submission plan section 4.2, principle 8). Answers
 * are small JSON in `localStorage`; photo bytes and previews live in
 * IndexedDB, keyed by draft and view. Nothing leaves the device until the
 * person downloads a package (package mode) or submits (hosted mode, Gate 5).
 */

const indexKey = "skull-collection:submission-drafts:v1";
const draftKey = (id: string) => `skull-collection:submission-draft:v1:${id}`;
const databaseName = "skull-collection-submissions";
const photoStore = "photos";

export interface StoredPhoto {
  bytes: Uint8Array;
  mediaType: string;
  preview: Blob;
  /** The checker's cut-out preview, for a photo with a background (ADR 0019). */
  cutoutPreview?: Blob;
}

export interface DraftSummary {
  id: string;
  updatedAt: string;
  title: string;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readIndex(): DraftSummary[] {
  try {
    const raw = storage()?.getItem(indexKey);
    const value = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(value)
      ? value.filter(
          (entry): entry is DraftSummary =>
            typeof entry?.id === "string" &&
            typeof entry?.updatedAt === "string" &&
            typeof entry?.title === "string",
        )
      : [];
  } catch {
    return [];
  }
}

function writeIndex(index: DraftSummary[]) {
  storage()?.setItem(indexKey, JSON.stringify(index));
}

/** Drafts, most recently changed first. */
export function listDrafts(): DraftSummary[] {
  return readIndex().sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt),
  );
}

export function loadDraft(id: string): Draft | null {
  try {
    const raw = storage()?.getItem(draftKey(id));
    return raw ? parseDraft(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Saves a draft; returns false when the browser refused (storage full or blocked). */
export function saveDraft(draft: Draft, title: string): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(draftKey(draft.id), JSON.stringify(draft));
    writeIndex([
      ...readIndex().filter((entry) => entry.id !== draft.id),
      { id: draft.id, updatedAt: draft.updatedAt, title },
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function deleteDraft(id: string) {
  storage()?.removeItem(draftKey(id));
  writeIndex(readIndex().filter((entry) => entry.id !== id));
  await deletePhotos(id);
}

let database: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser cannot store photos locally."));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(photoStore);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Close other tabs with this form and try again."));
  });
  database.catch(() => {
    database = null;
  });
  return database;
}

async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(photoStore, mode);
    const request = run(tx.objectStore(photoStore));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? request.error);
    tx.onabort = () => reject(tx.error ?? new Error("Storage was refused."));
  });
}

const photoKey = (draftId: string, view: CanonicalView) => `${draftId}:${view}`;

export function putPhoto(
  draftId: string,
  view: CanonicalView,
  photo: StoredPhoto,
): Promise<IDBValidKey> {
  return transaction("readwrite", (store) =>
    store.put(photo, photoKey(draftId, view)),
  );
}

export async function getPhoto(
  draftId: string,
  view: CanonicalView,
): Promise<StoredPhoto | null> {
  const value = await transaction("readonly", (store) =>
    store.get(photoKey(draftId, view)),
  );
  return value && value.bytes instanceof Uint8Array
    ? (value as StoredPhoto)
    : null;
}

export function deletePhoto(draftId: string, view: CanonicalView) {
  return transaction("readwrite", (store) =>
    store.delete(photoKey(draftId, view)),
  );
}

export async function deletePhotos(draftId: string) {
  try {
    await transaction("readwrite", (store) =>
      store.delete(IDBKeyRange.bound(`${draftId}:`, `${draftId}:￿`)),
    );
  } catch {
    // Nothing stored, or storage unavailable: nothing to delete.
  }
}
