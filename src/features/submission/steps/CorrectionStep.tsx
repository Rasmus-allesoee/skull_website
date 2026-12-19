"use client";

import { z } from "zod";
import { siteConfig } from "@/config/site";
import { factChanges } from "@/domain/submissions/corrections";
import { fieldRegistry } from "@/domain/submissions/fields";
import { submissionAnswersSchema } from "@/domain/submissions/schema";
import { setAnswer, stepForField } from "../draft";
import { Field, TextInput } from "../FormControls";
import { useSubmissionForm } from "../formContext";

export async function fetchCorrection(id: string, signal: AbortSignal) {
  const response = await fetch(
    "/contribute/submit/records/" + encodeURIComponent(id),
    { signal, cache: "no-store" },
  );
  if (!response.ok) throw new Error("Missing record");
  return z
    .strictObject({
      specimen_id: z.literal(id),
      base_sha256: z.string().regex(/^[0-9a-f]{64}$/),
      answers: submissionAnswersSchema,
      generalized: z.boolean(),
    })
    .parse(await response.json());
}

const sections = [
  [1, "Identification"],
  [3, "Measurements"],
  [4, "Biology"],
  [5, "Origin"],
  [6, "Preparation"],
] as const;

export function CorrectionStep() {
  const { draft, updateAnswers, touch, goTo, config } = useSubmissionForm();
  const target = draft.answers.correction!;
  return (
    <>
      <p className="step-intro">
        The published facts are filled in. Choose a section to edit, explain
        your evidence here, then confirm the terms and review your changes.
      </p>
      <div className="correction-sections">
        {sections.map(([step, label]) => (
          <button type="button" key={step} onClick={() => goTo(step)}>
            {label} <span aria-hidden="true">↗</span>
          </button>
        ))}
      </div>
      <Field
        field="correction.reason"
        label="Reason for the correction"
        tier="required"
        hint="What did you notice and how did you check it? This explanation stays in the private review. Leave out personal details, links and sensitive locations."
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            describedBy={describedBy}
            invalid={invalid}
            value={target.reason}
            multiline
            rows={4}
            limit={config.text_limits.long}
            onChange={(value) =>
              updateAnswers((a) => setAnswer(a, "correction", "reason", value))
            }
            onBlur={() => touch("correction.reason")}
          />
        )}
      </Field>
      <p className="step-note">
        For photographs, ownership, credit or removal,{" "}
        <a
          href={
            "mailto:" +
            siteConfig.contactEmail +
            "?subject=" +
            encodeURIComponent("Report a problem with " + target.specimen_id)
          }
        >
          report a problem
        </a>
        .
      </p>
      <CorrectionChanges />
    </>
  );
}

export function CorrectionChanges() {
  const { draft, correctionBase: base, goTo, pickerTaxa } = useSubmissionForm();
  if (!base || base.base_sha256 !== draft.answers.correction?.base_sha256)
    return null;
  const changes = factChanges(base.answers, draft.answers);
  const show = (value: string) =>
    pickerTaxa.find((t) => t.taxonId === value)?.scientificName ??
    value.replaceAll("_", " ");
  return (
    <section className="summary-card correction-changes">
      <h3>Proposed changes · {changes.length}</h3>
      {changes.length ? (
        <dl>
          {changes.map((change) => {
            const field = fieldRegistry.find(
              (entry) =>
                entry.id === change.field ||
                change.field.startsWith(entry.id + "."),
            );
            const suffix = field ? change.field.slice(field.id.length + 1) : "";
            return (
              <div key={change.field}>
                <dt>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => goTo(stepForField(change.field), field?.id)}
                  >
                    {field?.label ?? change.field}
                    {suffix && " · " + suffix.replaceAll("_", " ")}
                  </button>
                </dt>
                <dd>
                  <span className="visually-hidden">Published </span>
                  <del>{show(change.before)}</del>{" "}
                  <span aria-hidden="true">→</span>{" "}
                  <span className="visually-hidden">Proposed </span>
                  <strong>{show(change.after)}</strong>
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p className="summary-empty">
          Edit a fact to see the original and proposed values side by side.
        </p>
      )}
    </section>
  );
}
