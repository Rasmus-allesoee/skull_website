"use client";

import { useId, useState } from "react";

import { textLimit } from "@/domain/submissions/rules/record";

import { Field, TextInput } from "../FormControls";
import { useSubmissionForm } from "../formContext";
import {
  confirmEmailCode,
  forgetVerifiedEmail,
  IntakeRequestError,
  requestEmailCode,
} from "../hostedIntake";
import { TurnstileWidget } from "../Turnstile";

/**
 * Step 7 in hosted mode (owner decision Q7): the email is confirmed with a
 * six-digit code before Submit, so nothing is asked after it. A confirmed
 * address is remembered in this browser for every draft.
 */
export function EmailVerification() {
  const { intake, verifiedEmail, touch, draft, setCuratorNote, config } =
    useSubmissionForm();
  const statusId = useId();
  const [email, setEmail] = useState("");
  const [turnstile, setTurnstile] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [challenge, setChallenge] = useState<{
    token: string;
    email: string;
    shownCode: string | null;
  } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!intake) return null;

  const sendCode = async () => {
    if (!turnstile) return;
    setBusy(true);
    setProblem(null);
    try {
      const sent = await requestEmailCode(email, turnstile);
      setChallenge({
        token: sent.challenge,
        email: email.trim(),
        shownCode: sent.code ?? null,
      });
      setCode("");
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "The code was not sent.",
      );
    } finally {
      // A Turnstile token works once.
      setResetKey((key) => key + 1);
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!challenge) return;
    setBusy(true);
    setProblem(null);
    try {
      await confirmEmailCode(challenge.token, code);
      setChallenge(null);
      setCode("");
      touch("contact.email");
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "The code was not accepted.",
      );
      if (error instanceof IntakeRequestError && error.code === "expired") {
        setChallenge(null);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Field
        field="contact.email"
        label="Email (private)"
        tier="required"
        hint={
          <>
            We use this only for this submission: a code now, a receipt with
            your status link, and news about the specimen. See the{" "}
            <a href="/privacy">privacy notice</a>.
          </>
        }
      >
        {({ id, describedBy, invalid }) =>
          verifiedEmail ? (
            <p className="email-verified" id={id}>
              Confirmed: <strong>{verifiedEmail.email}</strong>{" "}
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  forgetVerifiedEmail();
                  setEmail(verifiedEmail.email);
                }}
              >
                Change
              </button>
            </p>
          ) : (
            <div className="email-verification">
              <input
                id={id}
                type="email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                aria-invalid={invalid || undefined}
                aria-describedby={
                  [describedBy, challenge ? null : `${id}-how`, statusId]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onChange={(event) => {
                  setEmail(event.target.value);
                  setChallenge(null);
                }}
                onBlur={() => touch("contact.email")}
              />
              {challenge ? (
                <div className="email-code">
                  <label htmlFor={`${id}-code`}>
                    Code sent to {challenge.email}
                  </label>
                  <input
                    id={`${id}-code`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9 ]*"
                    maxLength={7}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void confirm();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy || code.replace(/\s/g, "").length !== 6}
                    onClick={() => void confirm()}
                  >
                    {busy ? "Checking…" : "Confirm"}
                  </button>
                  {challenge.shownCode ? (
                    <p className="step-note">
                      Test deployment: no email is sent. The code is{" "}
                      <strong data-testid="shown-code">
                        {challenge.shownCode}
                      </strong>
                      .
                    </p>
                  ) : (
                    <p className="step-note">
                      Check your inbox and spam folder. The code works for 10
                      minutes.{" "}
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setChallenge(null)}
                      >
                        Send a new code
                      </button>
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <p className="step-note email-how" id={`${id}-how`}>
                    Press <strong>Send code</strong> and we email you a 6-digit
                    code. Type it here to confirm that the address is yours;
                    until then this answer is not complete.
                  </p>
                  <TurnstileWidget
                    siteKey={intake.turnstile_site_key}
                    action="send-code"
                    resetKey={resetKey}
                    onToken={setTurnstile}
                  />
                  <button
                    type="button"
                    disabled={busy || !turnstile || !email.includes("@")}
                    onClick={() => void sendCode()}
                  >
                    {busy ? "Sending…" : "Send code"}
                  </button>
                </>
              )}
              <p id={statusId} role="status" className="email-status">
                {problem ? (
                  <span className="finding finding-block">{problem}</span>
                ) : null}
              </p>
            </div>
          )
        }
      </Field>
      <Field
        field="contact.curator_note"
        label="Private note to the curator"
        tier="optional"
        hint="Only the curator sees this."
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            multiline
            limit={textLimit("contact.curator_note", config.text_limits)}
            value={draft.curatorNote}
            describedBy={describedBy}
            invalid={invalid}
            onChange={setCuratorNote}
            onBlur={() => touch("contact.curator_note")}
          />
        )}
      </Field>
    </>
  );
}
