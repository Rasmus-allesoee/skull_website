import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

import { toReferenceCollection } from "../../scripts/lib/reference-collection";

// Every loader sees the frozen reference collection, so a newly published
// specimen never changes a unit test's expectations
// (scripts/lib/reference-collection.ts).
vi.mock("@/data/collectionSource", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/data/collectionSource")>();
  return {
    ...actual,
    readCompiledCollection: () =>
      toReferenceCollection(actual.readCompiledCollection()),
  };
});

// A test file may opt into the Node environment (`@vitest-environment node`).
if (typeof window !== "undefined") {
  Object.defineProperty(window, "scrollTo", {
    configurable: true,
    value: vi.fn(),
    writable: true,
  });
}

afterEach(() => cleanup());
