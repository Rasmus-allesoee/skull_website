import { describe, expect, it } from "vitest";

import { submissionIdPattern } from "@/domain/content/vocabulary";

import {
  generateSubmissionId,
  nextStableId,
  normalizeSubmissionId,
  slugify,
} from "./ids";

describe("submission IDs", () => {
  it("draws ten Crockford base-32 characters from random bytes", () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateSubmissionId()).toMatch(submissionIdPattern);
    }
    expect(
      generateSubmissionId(() =>
        Uint8Array.from([0, 1, 9, 10, 17, 18, 20, 21, 27, 31]),
      ),
    ).toBe("SUB-019AHJMNVZ");
  });

  it("normalizes typed IDs, including Crockford look-alikes", () => {
    expect(normalizeSubmissionId(" sub-7k3q9xm2a4 ")).toBe("SUB-7K3Q9XM2A4");
    expect(normalizeSubmissionId("SUB-7K3Q9XM2AO")).toBe("SUB-7K3Q9XM2A0");
    expect(normalizeSubmissionId("SUB-7K3Q-9XM2-A4")).toBe("SUB-7K3Q9XM2A4");
    expect(normalizeSubmissionId("SUB-7K3Q9XM2U4")).toBeNull();
    expect(normalizeSubmissionId("nonsense")).toBeNull();
  });
});

describe("stable IDs", () => {
  it("takes the next number after every existing or reserved ID, never filling gaps", () => {
    expect(nextStableId("SPEC", ["SPEC-0001", "SPEC-0018", "TAX-0040"])).toBe(
      "SPEC-0019",
    );
    expect(nextStableId("TAX", ["TAX-0001", "TAX-0003"])).toBe("TAX-0004");
    expect(nextStableId("TAX", [])).toBe("TAX-0001");
    expect(nextStableId("SPEC", ["SPEC-9999"])).toBe("SPEC-10000");
  });
});

describe("slugs", () => {
  it("makes lower-case ASCII slugs from English and Danish names", () => {
    expect(slugify("Red fox")).toBe("red-fox");
    expect(slugify("Eurasian lynx")).toBe("eurasian-lynx");
    expect(slugify("Mårhund")).toBe("marhund");
    expect(slugify("Grævling")).toBe("graevling");
    expect(slugify("Ørn")).toBe("orn");
    expect(slugify("Müller's bat")).toBe("muller-s-bat");
    expect(slugify("  Larus  sp. ")).toBe("larus-sp");
  });
});
