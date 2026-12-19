"use client";

import { useId } from "react";

import { canonicalViews } from "@/domain/content/types";
import { fieldRegistry } from "@/domain/submissions/fields";
import { textLimit } from "@/domain/submissions/rules/record";
import type { SubmissionAnswers } from "@/domain/submissions/schema";

import { fieldDomId, setAnswer } from "../draft";
import {
  Field,
  FindingList,
  PartialDateInput,
  TextInput,
} from "../FormControls";
import { useSubmissionForm } from "../formContext";
import { EmailVerification } from "./EmailVerification";

type Credit = NonNullable<SubmissionAnswers["credit"]>;
type Consents = NonNullable<SubmissionAnswers["consents"]>;

/** Consent labels come from the field registry, so findings use the same words. */
const consentKeys: (keyof Consents)[] = [
  "photos",
  "licence",
  "possession",
  "not_human",
  "privacy",
];
const consentLabel = (key: keyof Consents) =>
  fieldRegistry.find((field) => field.id === `consents.${key}`)?.label ?? key;
const consentHints: Partial<Record<keyof Consents, string>> = {
  licence:
    "You keep the copyright. The collection may show these photos and data on its website, and you can ask for removal at any time.",
};

const formatDate = (value: string) => {
  const [year, month, day] = value.split("-");
  if (!month) return year!;
  const date = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day ?? 1)),
  );
  return new Intl.DateTimeFormat("en-GB", {
    ...(day ? { day: "numeric" } : {}),
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
};

export function CreditStep() {
  const { draft, updateAnswers, touch, config, mode } = useSubmissionForm();
  const credit: Credit = draft.answers.credit ?? {};
  const consents: Consents = draft.answers.consents ?? {};
  const set = <K extends keyof Credit>(key: K, value: Credit[K]) =>
    updateAnswers((answers) => setAnswer(answers, "credit", key, value));
  const captured = canonicalViews
    .map((view) => draft.photos[view]?.capturedOn)
    .find((value): value is string => Boolean(value));
  const photographer = credit.photographer;

  return (
    <>
      {!draft.answers.correction ? (
        <>
          <Field
            field="credit.name"
            label="Your public credit name"
            tier="required"
            hint="Shown with the specimen. A pseudonym is fine."
          >
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                autoComplete="name"
                limit={textLimit("credit.name", config.text_limits)}
                value={credit.name}
                describedBy={describedBy}
                invalid={invalid}
                onChange={(value) => set("name", value)}
                onBlur={() => touch("credit.name")}
              />
            )}
          </Field>
          <div className="form-field">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={photographer !== undefined}
                onChange={(event) => {
                  set(
                    "photographer",
                    event.target.checked
                      ? { name: "", agreed: false }
                      : undefined,
                  );
                  touch("credit.photographer");
                }}
              />
              Someone else took the photos
            </label>
          </div>
          {photographer ? (
            <>
              <Field
                field="credit.photographer.name"
                className="form-field-follow-up"
                label="Photographer's name"
                tier="required"
              >
                {({ id, describedBy, invalid }) => (
                  <TextInput
                    id={id}
                    limit={textLimit(
                      "credit.photographer.name",
                      config.text_limits,
                    )}
                    value={photographer.name}
                    describedBy={describedBy}
                    invalid={invalid}
                    onChange={(value) =>
                      set("photographer", {
                        ...photographer,
                        name: value ?? "",
                      })
                    }
                    onBlur={() => touch("credit.photographer.name")}
                  />
                )}
              </Field>
              <Field
                field="credit.photographer.agreed"
                className="form-field-follow-up"
                label="Permission"
                tier="required"
                group
              >
                {({ describedBy }) => (
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={photographer.agreed}
                      aria-describedby={describedBy}
                      onChange={(event) => {
                        set("photographer", {
                          ...photographer,
                          agreed: event.target.checked,
                        });
                        touch("credit.photographer.agreed");
                      }}
                    />
                    The photographer agreed to these photos being used
                  </label>
                )}
              </Field>
            </>
          ) : null}
          <Field
            field="credit.photographed_on"
            label="Date photographed"
            tier="optional"
            group
            hint={
              captured && captured !== credit.photographed_on ? (
                <>
                  The photos say {formatDate(captured)}.{" "}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      set("photographed_on", captured);
                      touch("credit.photographed_on");
                    }}
                  >
                    Use this date
                  </button>
                </>
              ) : undefined
            }
          >
            {({ describedBy }) => (
              <PartialDateInput
                idPrefix="photographed"
                value={credit.photographed_on}
                describedBy={describedBy}
                onChange={(value) => set("photographed_on", value)}
                onBlur={() => touch("credit.photographed_on")}
              />
            )}
          </Field>
          <Field
            field="credit.own_label"
            label="Your own label for the specimen"
            tier="optional"
            hint="Public, if you give one. For example the number on its box."
          >
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                limit={textLimit("credit.own_label", config.text_limits)}
                value={credit.own_label}
                describedBy={describedBy}
                invalid={invalid}
                onChange={(value) => set("own_label", value)}
                onBlur={() => touch("credit.own_label")}
              />
            )}
          </Field>
        </>
      ) : null}
      {mode === "hosted" ? (
        <EmailVerification />
      ) : (
        <p className="step-note">
          This form saves a package file instead of sending anything. No email
          address is needed.
        </p>
      )}
      <fieldset
        className="form-field consent-group"
        id="field-consents"
        tabIndex={-1}
      >
        <legend className="form-field-label">
          <span className="form-field-title">Confirm</span>
          <span className="tier-tag tier-tag-required">Required</span>
        </legend>
        <p className="form-field-hint">
          Read the{" "}
          <a className="finding-guide" href="/contribute/terms" target="_blank">
            contributor terms ↗
          </a>{" "}
          and{" "}
          <a
            className="finding-guide"
            href="/privacy#submissions"
            target="_blank"
          >
            privacy notice ↗
          </a>{" "}
          before confirming.
        </p>
        {consentKeys
          .filter(
            (key) =>
              !draft.answers.correction ||
              key === "privacy" ||
              key === "licence",
          )
          .map((key) => (
            <ConsentRow
              key={key}
              consentKey={key}
              label={
                draft.answers.correction && key === "licence"
                  ? "I agree to the contributor terms for my proposed changes"
                  : consentLabel(key)
              }
              hint={draft.answers.correction ? undefined : consentHints[key]}
              checked={consents[key] === true}
            />
          ))}
      </fieldset>
    </>
  );
}

function ConsentRow({
  consentKey,
  label,
  hint,
  checked,
}: {
  consentKey: keyof Consents;
  label: string;
  hint: string | undefined;
  checked: boolean;
}) {
  const { updateAnswers, touch, findingsFor } = useSubmissionForm();
  const id = useId();
  const field = `consents.${consentKey}`;
  const findings = findingsFor(field);
  return (
    <div className="consent-row" id={fieldDomId(field)} tabIndex={-1}>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={
            [
              hint ? `${id}-hint` : undefined,
              findings.length > 0 ? `${id}-findings` : undefined,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
          aria-invalid={
            findings.some((finding) => finding.severity === "block") ||
            undefined
          }
          onChange={(event) => {
            updateAnswers((answers) =>
              setAnswer(
                answers,
                "consents",
                consentKey,
                event.target.checked || undefined,
              ),
            );
            touch(field);
          }}
        />
        <span>
          {label}
          {consentKey === "privacy" ? (
            <>
              {" "}
              <a href="/privacy" target="_blank">
                Read the privacy notice
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            </>
          ) : null}
        </span>
      </label>
      {hint ? (
        <p className="form-field-hint consent-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      <FindingList findings={findings} id={`${id}-findings`} />
    </div>
  );
}
