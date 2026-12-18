import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";

/**
 * The review pull request in the private review repository (plan section
 * 8.2): its title, labels and report, the labels the curator adds to decide,
 * and the message relayed to the contributor. Pure, so the workflows and the
 * tests share it.
 *
 * Everything a contributor typed is escaped before it reaches GitHub, so a
 * report cannot mention people, link issues or inject HTML (plan section
 * 10.1, "Injection into review").
 */

/** A cut-out the curator can choose with a label, `cutout:{view}:{choice}`. */
export const reviewCutoutChoices = [
  "as-is",
  "rough-edge",
  "reflection-cut",
] as const;
export type ReviewCutoutChoice = (typeof reviewCutoutChoices)[number];

const zeroWidth = "​";

/**
 * Contributor text as inert Markdown: HTML and Markdown syntax escaped,
 * mentions and issue references broken with a zero-width space, and line
 * breaks kept.
 */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\\`*_{}[\]()#+\-.!|<>~&"]/g, (character) =>
      character === "<"
        ? "&lt;"
        : character === ">"
          ? "&gt;"
          : character === "&"
            ? "&amp;"
            : character === '"'
              ? "&quot;"
              : `\\${character}`,
    )
    .replace(/@/g, `@${zeroWidth}`)
    .replace(/(^|\s)(\\#)(\d)/g, `$1$2${zeroWidth}$3`)
    .replace(/:\/\//g, `:${zeroWidth}//`);
}

/** Contributor text as an escaped block quote. */
export function contributorQuote(text: string): string {
  return escapeMarkdown(text.trim())
    .split("\n")
    .map((line) => `> ${line}`.trimEnd())
    .join("\n");
}

const contributorHeading =
  /^\s{0,3}(?:#{1,6}\s*)?(?:\*\*|__)?\s*to\s+(?:the\s+)?contributor\s*:?\s*(?:\*\*|__)?\s*:?\s*(.*)$/i;
const sectionEnd =
  /^\s{0,3}(?:#{1,6}\s|(?:\*\*|__)[^*_]+(?:\*\*|__)\s*:?\s*$|-{3,}\s*$)/;

/**
 * The text under a "To contributor" heading in a review or comment (plan
 * section 8.2), up to the next heading. Null when there is none, so a
 * curator's private remarks are never relayed by accident.
 */
export function toContributor(body: string | null | undefined): string | null {
  if (!body) return null;
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((line) => contributorHeading.test(line));
  if (start < 0) return null;
  const collected: string[] = [];
  const inline = contributorHeading.exec(lines[start]!)?.[1]?.trim();
  if (inline) collected.push(inline);
  for (const line of lines.slice(start + 1)) {
    if (sectionEnd.test(line)) break;
    collected.push(line);
  }
  const text = collected.join("\n").trim();
  return text.length > 0 ? text.slice(0, 5000) : null;
}

/** The curator's decisions expressed as labels on the review pull request. */
export function readReviewLabels(labels: readonly string[]): {
  nonStandardViews: CanonicalView[];
  cutouts: Partial<Record<CanonicalView, ReviewCutoutChoice>>;
} {
  const nonStandardViews: CanonicalView[] = [];
  const cutouts: Partial<Record<CanonicalView, ReviewCutoutChoice>> = {};
  for (const label of labels) {
    const nonStandard = /^photo-nonstandard:(.+)$/.exec(label)?.[1];
    if (nonStandard && canonicalViews.includes(nonStandard as CanonicalView)) {
      nonStandardViews.push(nonStandard as CanonicalView);
    }
    const cutout = /^cutout:([a-z-]+):([a-z-]+)$/.exec(label);
    if (
      cutout &&
      canonicalViews.includes(cutout[1] as CanonicalView) &&
      reviewCutoutChoices.includes(cutout[2] as ReviewCutoutChoice)
    ) {
      cutouts[cutout[1] as CanonicalView] = cutout[2] as ReviewCutoutChoice;
    }
  }
  return { nonStandardViews, cutouts };
}

export interface ReviewFinding {
  rule: string;
  severity: "block" | "warn" | "tip";
  field?: string;
  message: string;
  /** For a warning: whether the contributor confirmed it, and their note. */
  acknowledged?: boolean;
  note?: string;
}

export interface ReviewPhoto {
  view: CanonicalView;
  /** The preview's path in the review repository, relative to the report. */
  preview: string;
  /** The uploaded photo's thumbnail, when the photo was cut out. */
  original?: string;
  /** The revision whose processing this photo reuses, when carried. */
  carriedFrom?: number;
  cutout?: {
    outcome: string;
    reasons: string[];
    /** The policy's choice; null when the curator must choose. */
    choice: ReviewCutoutChoice | null;
    available: ReviewCutoutChoice[];
    trimmed: number | null;
  };
}

export interface ReviewSummary {
  correction?: {
    id: string;
    reason: string;
    changes: import("./corrections").FactChange[];
  };
  submissionId: string;
  revision: number;
  recordSource: "collection" | "community";
  scientificName: string | null;
  className: string | null;
  country: string | null;
  creditName: string | null;
  identification: {
    kind: "collection" | "gbif" | "unmatched" | null;
    detail: string | null;
    /** GBIF's category as the server looked it up; undefined when it could not. */
    iucnCategory: string | null | undefined;
    threatened: boolean;
    /** What the server's GBIF check found that the curator should know. */
    notes: string[];
  };
  ruleset: string;
  findings: ReviewFinding[];
  ingest:
    | {
        ok: true;
        specimenId: string;
        taxonId: string;
        newTaxon: boolean;
        files: string[];
      }
    | { ok: false; message: string };
  location: {
    country: string | null;
    placeName: string | null;
    latitude: number | null;
    longitude: number | null;
    precision: string | null;
  };
  measurements: { field: string; value: string }[];
  photos: ReviewPhoto[];
  /** The cut-out review sheet's path, when any photo was cut out. */
  sheet: string | null;
  hasCuratorNote: boolean;
}

/** `SUB-7K3Q9XM2A4 · Vulpes vulpes · Sweden · Jane D. (community)`. */
export function reviewTitle(summary: ReviewSummary): string {
  const parts = [
    ...(summary.correction ? ["Correct " + summary.correction.id] : []),
    summary.submissionId,
    summary.scientificName ?? "Unidentified",
    summary.country ?? "Country not recorded",
    `${summary.creditName ?? "No credit name"} (${summary.recordSource})`,
  ];
  // Titles are plain text on GitHub, but mentions still notify.
  return parts
    .join(" · ")
    .replace(/@/g, `@${zeroWidth}`)
    .replace(/[\r\n]+/g, " ")
    .slice(0, 240);
}

export function reviewLabels(summary: ReviewSummary): string[] {
  const labels: string[] = [summary.recordSource];
  if (summary.className === "Mammalia") labels.push("class:mammals");
  if (summary.className === "Aves") labels.push("class:birds");
  if (summary.ingest.ok && summary.ingest.newTaxon) labels.push("new-taxon");
  if (summary.identification.threatened) labels.push("threatened-species");
  const warnings = summary.findings.filter(
    (finding) => finding.severity === "warn",
  ).length;
  if (warnings > 0) labels.push(`warnings:${Math.min(warnings, 9)}`);
  if (summary.photos.some((photo) => photo.cutout?.choice === null)) {
    labels.push("cutout-choice-needed");
  }
  if (!summary.ingest.ok) labels.push("needs-attention");
  return labels;
}

const viewNames: Record<CanonicalView, string> = Object.fromEntries(
  canonicalViews.map((view) => [view, view.replace(/-/g, " ")]),
) as Record<CanonicalView, string>;

const plain = (value: string | null | undefined) =>
  value ? escapeMarkdown(value) : "Not recorded";

export function renderReviewReport(summary: ReviewSummary): string {
  const lines: string[] = [];
  const push = (...entries: string[]) => lines.push(...entries);

  push(
    `# ${summary.submissionId}, revision ${summary.revision}`,
    "",
    `**${plain(summary.scientificName)}** · ${plain(summary.country)} · credit ${plain(summary.creditName)} · ${summary.recordSource}`,
    "",
  );

  if (summary.correction) {
    const correction = summary.correction;
    push(
      "## Correction to " + correction.id,
      "",
      contributorQuote(correction.reason),
      "",
      "Existing photographs, ownership and credits stay with the specimen.",
      "",
    );
    for (const change of correction.changes)
      push(
        "- `" +
          change.field +
          "` " +
          escapeMarkdown(change.before) +
          " → " +
          escapeMarkdown(change.after),
      );
    push("");
  }
  push("## Decide", "");
  push(
    "- **Approve:** merge this pull request. To change the record first, edit `proposal.json` here, then merge.",
    "- **Ask for changes:** submit a review with *Request changes*. Only the text under a `To contributor` heading is sent to the contributor; the rest stays here.",
    "- **Reject:** comment with a `To contributor` heading and the reason, then close the pull request.",
    ...(summary.correction
      ? []
      : [
          "- **A photo below the standard:** add the label `photo-nonstandard:{view}`, for example `photo-nonstandard:lateral`, before merging.",
        ]),
  );
  if (summary.photos.some((photo) => photo.cutout?.choice === null)) {
    push(
      "- **A cut-out needs your choice:** add a label `cutout:{view}:{choice}` before merging (choices listed under Photos), or ask for a new photo.",
    );
  }
  push("");

  if (summary.hasCuratorNote) {
    push(
      "> The contributor left you a private note. It was emailed to you and is not stored here.",
      "",
    );
  }

  push("## Checks", "");
  if (summary.ingest.ok) {
    const { ingest } = summary;
    push(
      summary.correction
        ? `Update **${ingest.specimenId}** in **${ingest.taxonId}**.`
        : `Ingest would add **${ingest.specimenId}** to ${ingest.newTaxon ? `the new taxon **${ingest.taxonId}**` : `**${ingest.taxonId}**`} (IDs are allocated again at publication).`,
      "",
    );
  } else {
    push(
      `**Ingest would refuse this proposal:** ${escapeMarkdown(summary.ingest.message)}`,
      "",
      "Fix it in `proposal.json`, ask the contributor for changes, or reject.",
      "",
    );
  }
  const bySeverity = (severity: ReviewFinding["severity"]) =>
    summary.findings.filter((finding) => finding.severity === severity);
  const blocking = bySeverity("block");
  push(
    blocking.length === 0
      ? "- Blocking checks: all passed."
      : `- Blocking checks: ${blocking.length} failed.`,
  );
  for (const finding of [
    ...blocking,
    ...bySeverity("warn"),
    ...bySeverity("tip"),
  ]) {
    const state =
      finding.severity !== "warn"
        ? ""
        : finding.acknowledged
          ? " *(the contributor confirmed it)*"
          : " *(not confirmed)*";
    push(
      `- \`${finding.rule}\`${finding.field ? ` \`${finding.field}\`` : ""} **${finding.severity}:** ${escapeMarkdown(finding.message)}${state}`,
    );
    if (finding.note) {
      push(`  Contributor's note: ${escapeMarkdown(finding.note)}`);
    }
  }
  push(`- Ruleset: \`${escapeMarkdown(summary.ruleset)}\``, "");

  push("## Identification", "");
  const id = summary.identification;
  push(
    `- ${plain(summary.scientificName)} (${summary.className ?? "class not recorded"})`,
    `- Source: ${id.kind === "collection" ? "a taxon already in the collection" : id.kind === "gbif" ? "a GBIF match" : id.kind === "unmatched" ? "not found in GBIF; resolve it in `proposal.json` (`review.taxon`)" : "none"}${id.detail ? `, ${escapeMarkdown(id.detail)}` : ""}`,
  );
  if (id.iucnCategory) {
    push(
      `- IUCN Red List (checked with GBIF): ${escapeMarkdown(id.iucnCategory)}${
        id.threatened
          ? summary.recordSource === "community"
            ? " — threatened, so the location is published generalized to about 10 km. Check that the place name and the story do not say more."
            : " — threatened; the collection's own location is published as recorded."
          : ""
      }`,
    );
  } else if (id.iucnCategory === undefined && id.kind !== "unmatched") {
    push(
      "- IUCN Red List: not checked yet; publication checks it with GBIF before anything is published.",
    );
  }
  for (const note of id.notes) push(`- ${escapeMarkdown(note)}`);
  push("");

  push("## Location", "");
  const { location } = summary;
  push(
    `- Country: ${plain(location.country)}`,
    `- Place: ${plain(location.placeName)}`,
  );
  if (location.latitude !== null && location.longitude !== null) {
    const lat = location.latitude.toFixed(5);
    const lon = location.longitude.toFixed(5);
    push(
      `- Point: ${lat}, ${lon} (${plain(location.precision)}), [OpenStreetMap](https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon})`,
    );
  } else {
    push("- Point: Not recorded");
  }
  push("");

  if (summary.measurements.length > 0) {
    push("## Measurements", "", "| Field | Value |", "| --- | --- |");
    for (const measurement of summary.measurements) {
      push(
        `| \`${measurement.field}\` | ${escapeMarkdown(measurement.value)} |`,
      );
    }
    push("");
  }

  if (!summary.correction) push("## Photos", "");
  for (const photo of summary.photos) {
    push(`### ${viewNames[photo.view]}`, "");
    if (photo.carriedFrom) {
      push(
        `Unchanged since revision ${photo.carriedFrom}; its processing was reused.`,
        "",
      );
    }
    if (photo.cutout) {
      const { cutout } = photo;
      push(
        `Automatic cut-out: **${cutout.outcome}**${cutout.reasons.length ? ` (${cutout.reasons.map(escapeMarkdown).join(", ")})` : ""}${cutout.trimmed !== null ? `, trimmed ${(cutout.trimmed * 100).toFixed(1)}% (stands or reflections)` : ""}. ${cutout.choice ? `Using **${cutout.choice}**.` : `**Choose one:** ${cutout.available.map((choice) => `\`cutout:${photo.view}:${choice}\``).join(", ")}.`}`,
        "",
      );
    }
    push(`![${viewNames[photo.view]} preview](${photo.preview})`, "");
    if (photo.original) {
      push(
        `<details><summary>Uploaded photo</summary>`,
        "",
        `![uploaded ${viewNames[photo.view]}](${photo.original})`,
        "",
        "</details>",
        "",
      );
    }
  }
  if (summary.sheet) {
    push(
      "Every cut-out, with the models' outlines and alternatives:",
      "",
      `![cut-out review sheet](${summary.sheet})`,
      "",
    );
  }

  if (summary.ingest.ok) {
    push(
      "## Files ingest would write",
      "",
      ...summary.ingest.files.map((file) => `- \`${file}\``),
      "",
    );
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
