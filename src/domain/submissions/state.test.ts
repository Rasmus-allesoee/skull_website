import { describe, expect, it } from "vitest";

import {
  publicStatusLabel,
  receivedStatus,
  submissionStates,
  terminalStates,
  transition,
  TransitionError,
} from "./state";
import type { SubmissionEvent, SubmissionStatus } from "./state";

const at = "2026-12-01T12:00:00Z";

function run(...events: SubmissionEvent[]): SubmissionStatus {
  return events.reduce(
    (status, event) => transition(status, event, at).status,
    receivedStatus("SUB-7K3Q9XM2A4", at),
  );
}

describe("submission state machine", () => {
  it("follows the happy path to publication", () => {
    const status = run(
      { type: "start_processing" },
      { type: "processing_succeeded" },
      { type: "approve" },
      { type: "start_ingest" },
      { type: "publish", url: "/species/red-fox/SPEC-0019" },
    );
    expect(status.state).toBe("published");
    expect(status.publishedUrl).toBe("/species/red-fox/SPEC-0019");
    expect(status.history.map((step) => step.to)).toEqual([
      "processing",
      "in_review",
      "approved",
      "ingesting",
      "published",
    ]);
    expect(publicStatusLabel(status)).toBe("Published");
  });

  it("counts revisions after a change request", () => {
    const status = run(
      { type: "start_processing" },
      { type: "processing_succeeded" },
      { type: "request_changes", message: "Please retake the lateral photo." },
    );
    expect(status.message).toBe("Please retake the lateral photo.");
    expect(publicStatusLabel(status)).toBe("Changes requested");
    const revised = transition(status, { type: "revise" }, at).status;
    expect(revised).toEqual(
      expect.objectContaining({
        state: "processing",
        revision: 2,
        message: null,
      }),
    );
  });

  it("retries a failure in the state it happened", () => {
    const processingFailure = run(
      { type: "start_processing" },
      { type: "fail", reason: "Actions quota" },
    );
    expect(publicStatusLabel(processingFailure)).toBe("Checking — delayed");
    expect(
      transition(processingFailure, { type: "retry" }, at).status.state,
    ).toBe("processing");

    const ingestFailure = run(
      { type: "start_processing" },
      { type: "processing_succeeded" },
      { type: "approve" },
      { type: "start_ingest" },
      { type: "fail", reason: "CI failed" },
    );
    expect(publicStatusLabel(ingestFailure)).toBe("Approved — publishing");
    expect(transition(ingestFailure, { type: "retry" }, at).status).toEqual(
      expect.objectContaining({ state: "ingesting", failedFrom: null }),
    );
  });

  it("treats a repeated event as a no-op, so retried requests are safe", () => {
    const confirmed = run({ type: "start_processing" });
    const again = transition(confirmed, { type: "start_processing" }, at);
    expect(again.changed).toBe(false);
    expect(again.status).toBe(confirmed);
  });

  it("throws on a disallowed transition instead of overwriting the state", () => {
    const received = run();
    expect(() => transition(received, { type: "approve" }, at)).toThrow(
      TransitionError,
    );
    const published = run(
      { type: "start_processing" },
      { type: "processing_succeeded" },
      { type: "approve" },
      { type: "start_ingest" },
      { type: "publish", url: "/x" },
    );
    expect(() => transition(published, { type: "withdraw" }, at)).toThrow(
      /cannot take event "withdraw"/,
    );
  });

  it("allows withdrawal from every state before publication", () => {
    const reachable: Record<string, SubmissionEvent[]> = {
      received: [],
      processing: [{ type: "start_processing" }],
      in_review: [
        { type: "start_processing" },
        { type: "processing_succeeded" },
      ],
      changes_requested: [
        { type: "start_processing" },
        { type: "processing_succeeded" },
        { type: "request_changes", message: "x" },
      ],
      approved: [
        { type: "start_processing" },
        { type: "processing_succeeded" },
        { type: "approve" },
      ],
      ingesting: [
        { type: "start_processing" },
        { type: "processing_succeeded" },
        { type: "approve" },
        { type: "start_ingest" },
      ],
      failed: [{ type: "start_processing" }, { type: "fail", reason: "x" }],
    };
    for (const state of submissionStates.filter(
      (entry) => !terminalStates.includes(entry),
    )) {
      const status = run(...reachable[state]!);
      expect(status.state).toBe(state);
      expect(transition(status, { type: "withdraw" }, at).status.state).toBe(
        "withdrawn",
      );
    }
    const rejected = run(
      { type: "start_processing" },
      { type: "processing_succeeded" },
      { type: "reject", reason: "Not a skull" },
    );
    expect(() => transition(rejected, { type: "withdraw" }, at)).toThrow(
      TransitionError,
    );
  });
});
