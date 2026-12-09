"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { readSubmissionStatus, withdrawSubmission } from "./hostedIntake";
import type { SubmissionStatusView as StatusResult } from "./hostedIntake";

/**
 * The status page's island: reads the token from the link's fragment, shows
 * the contributor-facing state, and offers what the contributor may do next
 * (plan section 4.7): revise when the curator asked for changes, or withdraw
 * before publishing starts.
 */

const explanations: Record<string, string> = {
  received: "Your submission arrived and is waiting to be checked.",
  processing:
    "The photos are being cut out and checked. This can take up to an hour.",
  in_review: "The curator is reviewing your submission.",
  changes_requested:
    "The curator asks for a change. See the message below, then revise the submission.",
  approved: "Approved. The specimen is being added to the collection.",
  ingesting: "Approved. The specimen is being added to the collection.",
  published: "Published in the collection.",
  rejected: "The curator could not accept this submission.",
  withdrawn:
    "You withdrew this submission. Its full-size photos and your contact details are deleted within seven days.",
  failed: "Checking is delayed. Nothing is lost; it continues automatically.",
};

const subscribeHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

type Fetched =
  { kind: "found"; status: StatusResult } | { kind: "error"; message: string };

export function SubmissionStatusView() {
  const token = useSyncExternalStore(
    subscribeHash,
    () => decodeURIComponent(window.location.hash.slice(1)),
    () => null,
  );
  const [fetched, setFetched] = useState<{
    token: string;
    result: Fetched;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void readSubmissionStatus(token)
      .then(
        (status): Fetched => ({ kind: "found", status }),
        (error: unknown): Fetched => ({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "The status could not be read. Please try again later.",
        }),
      )
      .then((result) => {
        if (!cancelled) setFetched({ token, result });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (token === "") {
    return (
      <p role="alert" className="finding finding-block">
        Open the status link from your receipt email. It ends with a long code
        after #.
      </p>
    );
  }
  const result = fetched && fetched.token === token ? fetched.result : null;
  if (!token || !result) {
    return (
      <p role="status" className="submission-status-loading">
        Reading the status…
      </p>
    );
  }
  if (result.kind === "error") {
    return (
      <p role="alert" className="finding finding-block">
        {result.message}
      </p>
    );
  }
  return (
    <StatusDetails
      key={`${result.status.state}|${result.status.updated_at}`}
      token={token}
      status={result.status}
      onChange={(status) =>
        setFetched({ token, result: { kind: "found", status } })
      }
    />
  );
}

function StatusDetails({
  token,
  status,
  onChange,
}: {
  token: string;
  status: StatusResult;
  onChange: (status: StatusResult) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const withdrawRef = useRef<HTMLButtonElement>(null);
  const updated = new Date(status.updated_at);

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  const withdraw = async () => {
    setBusy(true);
    setProblem(null);
    try {
      onChange(await withdrawSubmission(token));
    } catch (error) {
      setProblem(
        error instanceof Error
          ? error.message
          : "The submission could not be withdrawn. Please try again later.",
      );
      setBusy(false);
    }
  };

  return (
    <section className="submission-status" aria-labelledby="status-title">
      <h2 id="status-title">
        {status.submission_id}: {status.label}
      </h2>
      <p>{explanations[status.state] ?? ""}</p>
      {status.message ? (
        <blockquote className="submission-status-message">
          {status.message}
        </blockquote>
      ) : null}
      {status.published_url ? (
        <p>
          <a href={status.published_url}>See the specimen</a>
        </p>
      ) : null}
      {status.can_revise ? (
        <p>
          {/* A document navigation: the form has its own security policy. */}
          <a
            className="button-like primary-button"
            href={`/contribute/submit#revise=${encodeURIComponent(token)}`}
          >
            Revise the submission
          </a>
        </p>
      ) : null}
      <p className="step-note">
        Revision {status.revision}
        {Number.isNaN(updated.getTime())
          ? ""
          : ` · updated ${new Intl.DateTimeFormat("en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(updated)}`}
      </p>
      {status.can_withdraw ? (
        <div className="submission-status-withdraw">
          {confirming ? (
            <div role="group" aria-labelledby="withdraw-question">
              <p id="withdraw-question">
                Withdraw {status.submission_id}? The curator will not review it,
                and its full-size photos and your contact details are deleted
                within seven days. This cannot be undone.
              </p>
              <div className="form-actions">
                <button
                  ref={confirmRef}
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() => void withdraw()}
                >
                  {busy ? "Withdrawing…" : "Withdraw"}
                </button>
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() => {
                    setConfirming(false);
                    window.requestAnimationFrame(() =>
                      withdrawRef.current?.focus(),
                    );
                  }}
                >
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <button
              ref={withdrawRef}
              type="button"
              className="text-button"
              onClick={() => setConfirming(true)}
            >
              Withdraw this submission
            </button>
          )}
          {problem ? (
            <p role="alert" className="finding finding-block">
              {problem}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
