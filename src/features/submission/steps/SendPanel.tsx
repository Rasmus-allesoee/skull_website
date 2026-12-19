"use client";

import { useState } from "react";

import { stepForField } from "../draft";
import type { FormStep } from "../draft";
import { useSubmissionForm } from "../formContext";
import { IntakeRequestError } from "../hostedIntake";
import type { SendProgress } from "../hostedIntake";
import { TurnstileWidget } from "../Turnstile";

/**
 * Review in hosted mode (submission plan sections 4.3 and 4.7): the bot
 * check, Submit with upload progress, and the receipt with the status link.
 * Submit is final; nothing more is asked afterwards.
 */
export function SendPanel({
  onDownload,
  onNext,
  onNew,
}: {
  onDownload: () => Promise<void>;
  onNext: () => void;
  onNew: () => void;
}) {
  const { draft, evaluation, intake, verifiedEmail, send, goTo } =
    useSubmissionForm();
  const [turnstile, setTurnstile] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [progress, setProgress] = useState<SendProgress | null>(null);
  const [problem, setProblem] = useState<IntakeRequestError | Error | null>(
    null,
  );

  const correction = draft.answers.correction;
  if (!intake) return null;

  if (draft.submitted && !draft.revising) {
    return (
      <section className="package-panel" aria-labelledby="sent-title">
        <h3 id="sent-title">Sent</h3>
        <div className="package-saved" role="status">
          <p>
            Thank you. Your submission is <strong>{draft.submitted.id}</strong>.
            It is being checked now; nothing more is needed from you.
          </p>
          <p>
            <a href={draft.submitted.statusUrl}>Follow its progress</a>. We also
            emailed you this link; keep it private.
          </p>
          <div className="form-actions">
            {!correction ? (
              <button type="button" onClick={onNext}>
                Start the next specimen from this one
              </button>
            ) : null}
            <button type="button" className="text-button" onClick={onNew}>
              Start an empty submission
            </button>
          </div>
        </div>
      </section>
    );
  }

  const sending = progress !== null;
  const locked = !evaluation.canSubmit || !verifiedEmail;
  const lockReason = !verifiedEmail
    ? "Confirm your email address in step 7 first."
    : evaluation.blocking.length > 0
      ? "Fix the problems listed above first."
      : "Confirm each answer under “Please check” first.";
  const percent =
    progress && progress.total > 0
      ? Math.round((progress.loaded / progress.total) * 100)
      : 0;

  return (
    <section className="package-panel" aria-labelledby="send-title">
      <h3 id="send-title">
        {draft.revising
          ? "Send the changes"
          : correction
            ? "Send the correction"
            : "Send the submission"}
      </h3>
      {draft.revising ? (
        <p>
          This sends revision {draft.revising.revision} of {draft.revising.id}.
          {!correction
            ? "Photos you did not change are not uploaded or processed again."
            : null}
        </p>
      ) : (
        <p>
          {correction
            ? "Your proposed changes go to review."
            : "Your answers and photos go to the curator for review."}{" "}
          You will get an email with a link to follow the submission.
        </p>
      )}
      {locked ? (
        <p className="package-locked" id="send-locked">
          {lockReason}
        </p>
      ) : (
        <TurnstileWidget
          siteKey={intake.turnstile_site_key}
          action="submit"
          resetKey={resetKey}
          onToken={setTurnstile}
        />
      )}
      <div className="form-actions">
        <button
          type="button"
          className="primary-button"
          disabled={locked || sending || !turnstile}
          aria-describedby={locked ? "send-locked" : undefined}
          onClick={async () => {
            if (!turnstile) return;
            setProblem(null);
            setProgress({ stage: "checking", loaded: 0, total: 0 });
            try {
              await send(turnstile, setProgress);
            } catch (error) {
              setProblem(
                error instanceof Error
                  ? error
                  : new Error("The submission could not be sent."),
              );
            } finally {
              setProgress(null);
              setResetKey((key) => key + 1);
            }
          }}
        >
          {sending
            ? "Sending…"
            : draft.revising
              ? "Send the changes"
              : correction
                ? "Send the correction"
                : "Send the submission"}
        </button>
        <button
          type="button"
          className="text-button"
          disabled={!evaluation.canSubmit || sending}
          onClick={() => void onDownload()}
        >
          Save a package file instead
        </button>
      </div>
      {progress ? (
        <div role="status" className="send-progress">
          <p>
            {progress.stage === "checking"
              ? "Checking the answers…"
              : progress.stage === "uploading"
                ? `Uploading the photos… ${percent}%`
                : "Finishing…"}
          </p>
          {progress.stage === "uploading" ? (
            <progress max={100} value={percent} aria-label="Photos uploaded" />
          ) : null}
        </div>
      ) : null}
      {problem ? (
        <div className="finding finding-block" role="alert">
          <p>{problem.message}</p>
          {problem instanceof IntakeRequestError &&
          problem.findings.length > 0 ? (
            <ul>
              {problem.findings.map((finding) => (
                <li key={`${finding.rule}|${finding.field ?? ""}`}>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      goTo(
                        stepForField(finding.field) as FormStep,
                        finding.field,
                      )
                    }
                  >
                    {finding.message}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {problem instanceof IntakeRequestError &&
          problem.code === "verify-email" ? (
            <button
              type="button"
              className="text-button"
              onClick={() => goTo(7, "contact.email")}
            >
              Confirm your email address
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
