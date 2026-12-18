import { describe, expect, it } from "vitest";

import {
  contributorQuote,
  escapeMarkdown,
  readReviewLabels,
  renderReviewReport,
  reviewLabels,
  reviewTitle,
  toContributor,
} from "./review";
import type { ReviewSummary } from "./review";

const summary = (overrides: Partial<ReviewSummary> = {}): ReviewSummary => ({
  submissionId: "SUB-7K3Q9XM2A4",
  revision: 1,
  recordSource: "community",
  scientificName: "Vulpes vulpes",
  className: "Mammalia",
  country: "Sweden",
  creditName: "Jane D.",
  identification: {
    kind: "collection",
    detail: null,
    iucnCategory: null,
    threatened: false,
    notes: [],
  },
  ruleset: "rules-v1",
  findings: [
    {
      rule: "MEAS-RANGE",
      severity: "warn",
      field: "measurements.values.skull_length",
      message: "Longer than any published red fox.",
      acknowledged: true,
      note: "Measured twice @someone",
    },
  ],
  ingest: {
    ok: true,
    specimenId: "SPEC-0042",
    taxonId: "TAX-0003",
    newTaxon: false,
    files: ["content/specimens/SPEC-0042.json"],
  },
  location: {
    country: "SE",
    placeName: "Near <script>alert(1)</script>",
    latitude: 59.3293,
    longitude: 18.0686,
    precision: "1km",
  },
  measurements: [{ field: "skull_length", value: "152 mm" }],
  photos: [
    {
      view: "lateral",
      preview: "r1/lateral.webp",
      original: "r1/lateral-original.webp",
      cutout: {
        outcome: "retake",
        reasons: ["edge"],
        choice: null,
        available: ["as-is", "rough-edge"],
        trimmed: null,
      },
    },
  ],
  sheet: "r1/cutouts.jpg",
  hasCuratorNote: true,
  ...overrides,
});

describe("the review pull request", () => {
  it("makes contributor text inert", () => {
    const escaped = escapeMarkdown(
      "Hi @owner, see #12 and <img src=x> [link](https://evil.example) **bold**",
    );
    expect(escaped).not.toMatch(/@owner/);
    expect(escaped).toContain("@\u200bowner");
    expect(escaped).toContain("\\#\u200b12");
    expect(escaped).toContain("&lt;img src=x&gt;");
    expect(escaped).not.toContain("https://");
    expect(escaped).toContain("\\*\\*bold\\*\\*");
    expect(contributorQuote("one\ntwo")).toBe("> one\n> two");
  });

  it("titles, labels and reports a submission without raw contributor text", () => {
    const value = summary();
    expect(reviewTitle(value)).toBe(
      "SUB-7K3Q9XM2A4 · Vulpes vulpes · Sweden · Jane D. (community)",
    );
    expect(reviewTitle(summary({ creditName: "@octocat" }))).not.toContain(
      "@octocat",
    );
    expect(reviewLabels(value)).toEqual([
      "community",
      "class:mammals",
      "warnings:1",
      "cutout-choice-needed",
    ]);
    const report = renderReviewReport(value);
    expect(report).not.toContain("<script>");
    expect(report).not.toContain("@someone");
    expect(report).toContain(
      "`cutout:lateral:as-is`, `cutout:lateral:rough-edge`",
    );
    expect(report).toContain("![lateral preview](r1/lateral.webp)");
    expect(report).toContain("It was emailed to you and is not stored here.");
    expect(report).toContain("*(the contributor confirmed it)*");
    expect(report).toContain("Ingest would add **SPEC-0042**");
    expect(
      renderReviewReport(
        summary({
          ingest: { ok: false, message: "No usable identification." },
        }),
      ),
    ).toContain("**Ingest would refuse this proposal:**");
    expect(
      reviewLabels(
        summary({ ingest: { ok: false, message: "x" }, photos: [] }),
      ),
    ).toContain("needs-attention");
  });

  it("reports the server's Red List check and its notes", () => {
    const threatened = renderReviewReport(
      summary({
        identification: {
          kind: "gbif",
          detail: null,
          iucnCategory: "EN",
          threatened: true,
          notes: ["GBIF matches @x to Lynx lynx (2435240)."],
        },
      }),
    );
    expect(threatened).toContain(
      "IUCN Red List (checked with GBIF): EN — threatened, so the location is published generalized to about 10 km.",
    );
    expect(threatened).not.toContain("@x");
    expect(
      renderReviewReport(
        summary({
          identification: {
            kind: "gbif",
            detail: null,
            iucnCategory: undefined,
            threatened: false,
            notes: [],
          },
        }),
      ),
    ).toContain("IUCN Red List: not checked yet");
  });

  it("relays only the text under a To contributor heading", () => {
    expect(toContributor("Looks good but the photo is dark.")).toBeNull();
    expect(toContributor(null)).toBeNull();
    expect(
      toContributor(
        "Private: check the GBIF match.\n\n## To contributor\n\nPlease retake the lateral photo\nin daylight.\n\n## Notes\nInternal only.",
      ),
    ).toBe("Please retake the lateral photo\nin daylight.");
    expect(
      toContributor("**To contributor:** The mandible is from another animal."),
    ).toBe("The mandible is from another animal.");
    expect(toContributor("To the contributor:\nNot a skull.\n---\nend")).toBe(
      "Not a skull.",
    );
    expect(toContributor("### To contributor\n\n")).toBeNull();
  });

  it("reads the curator's labels", () => {
    expect(
      readReviewLabels([
        "community",
        "photo-nonstandard:lateral",
        "photo-nonstandard:tail",
        "cutout:dorsal:rough-edge",
        "cutout:dorsal:sideways",
      ]),
    ).toEqual({
      nonStandardViews: ["lateral"],
      cutouts: { dorsal: "rough-edge" },
    });
  });
});

it("shows a correction as an escaped change to the original specimen", () => {
  const change = summary({
    correction: {
      id: "SPEC-0003",
      reason: "<review> @someone",
      changes: [{ field: "biology.sex", before: "unknown", after: "female" }],
    },
    photos: [],
  });
  expect(reviewTitle(change)).toContain("Correct SPEC-0003");
  const text = renderReviewReport(change);
  expect(text).toContain("unknown → female");
  expect(text).not.toContain("<review>");
  expect(text).not.toContain("@someone");
  expect(text).not.toContain("## Photos");
});
