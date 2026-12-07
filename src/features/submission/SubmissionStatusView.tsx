"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * The status page's island: reads the token from the link's fragment and
 * shows the contributor-facing state (plan section 4.7).
 */

interface StatusResult {
  submission_id: string;
  state: string;
  label: string;
  revision: number;
  message: string | null;
  published_url: string | null;
  updated_at: string;
}

const explanations: Record<string, string> = {
  received: "Your submission arrived and is waiting to be checked.",
  processing:
    "The photos are being cut out and checked. This can take up to an hour.",
  in_review: "The curator is reviewing your submission.",
  changes_requested: "The curator asks for a change. See the message below.",
  approved: "Approved. The specimen is being added to the collection.",
  ingesting: "Approved. The specimen is being added to the collection.",
  published: "Published in the collection.",
  rejected: "The curator could not accept this submission.",
  withdrawn: "You withdrew this submission.",
  failed: "Checking is delayed. Nothing is lost; it continues automatically.",
};

const subscribeHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

export function SubmissionStatusView() {
  const token = useSyncExternalStore(
    subscribeHash,
    () => decodeURIComponent(window.location.hash.slice(1)),
    () => null,
  );
  const [fetched, setFetched] = useState<{
    token: string;
    result:
      | { kind: "found"; status: StatusResult }
      | { kind: "error"; message: string };
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const settle = (result: NonNullable<typeof fetched>["result"]) => {
      if (!cancelled) setFetched({ token, result });
    };
    void fetch("/api/submissions/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status_token: token }),
    })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as Record<
          string,
          unknown
        >;
        settle(
          response.ok
            ? { kind: "found", status: data as unknown as StatusResult }
            : {
                kind: "error",
                message:
                  typeof data.message === "string"
                    ? data.message
                    : "The status could not be read. Please try again later.",
              },
        );
      })
      .catch(() =>
        settle({
          kind: "error",
          message: "No connection. Try again when you are online.",
        }),
      );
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
  if (!result) {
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
  const { status } = result;
  const updated = new Date(status.updated_at);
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
      <p className="step-note">
        Revision {status.revision}
        {Number.isNaN(updated.getTime())
          ? ""
          : ` · updated ${new Intl.DateTimeFormat("en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(updated)}`}
      </p>
    </section>
  );
}
