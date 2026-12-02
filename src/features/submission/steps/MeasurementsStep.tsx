"use client";

import { useState } from "react";

import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";
import {
  measurementDefinitions,
  measurementProfileLayouts,
} from "@/domain/content/types";
import { methodologyHref } from "@/domain/methodology/links";
import type { MethodologyDefinitions } from "@/domain/methodology/links";
import { isIncomplete } from "@/domain/submissions/rules/measurements";

import { DecimalInput, Field } from "../FormControls";
import { useSubmissionForm } from "../formContext";

type MeasurementKey = keyof typeof measurementDefinitions;

const fieldByKey = new Map(
  (
    Object.entries(measurementFields) as [MeasurementField, MeasurementKey][]
  ).map(([field, key]) => [key, field]),
);

function MeasurementRow({
  measurementKey,
  definitions,
}: {
  measurementKey: MeasurementKey;
  definitions: MethodologyDefinitions;
}) {
  const { draft, updateAnswers, touch, profile } = useSubmissionForm();
  const field = fieldByKey.get(measurementKey)!;
  const definition = measurementDefinitions[measurementKey];
  const answer = draft.answers.measurements?.values?.[field];
  const path = `measurements.values.${field}`;
  const incomplete = isIncomplete(draft.answers.biology?.condition);
  const isSkullLength = field === "skull_length_mm";
  const tier = isSkullLength
    ? "required"
    : field === "skull_mass_g"
      ? "recommended"
      : "optional";
  const reviewed = definitions[measurementKey];
  const setValue = (value: number | undefined, approximate: boolean) =>
    updateAnswers((answers) => {
      const values = { ...answers.measurements?.values };
      if (value === undefined) delete values[field];
      else
        values[field] = {
          value,
          method: approximate ? "approximate" : "calipers",
        };
      return { ...answers, measurements: { ...answers.measurements, values } };
    });
  const approximate = answer?.method === "approximate";

  return (
    <Field
      field={path}
      label={`${definition.label} (${definition.unit})`}
      tier={tier}
      hint={
        isSkullLength && incomplete
          ? "The skull is incomplete: give the greatest length of what remains, and say what is missing in the condition description (step 4)."
          : field === "body_mass_g"
            ? "The whole animal's weight, if it was known. Not the skull."
            : undefined
      }
      info={
        <>
          <p>{reviewed ?? definition.description}</p>
          {reviewed ? (
            <p>
              <a href={methodologyHref(measurementKey)} target="_blank">
                See the diagram on Measurements
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            </p>
          ) : profile === "bird" ? (
            <p>Bird measurement diagrams are not published yet.</p>
          ) : null}
        </>
      }
      infoTopic={definition.label}
      className="measurement-field"
    >
      {({ id, describedBy, invalid }) => (
        <div className="measurement-inputs">
          <DecimalInput
            id={id}
            value={answer?.value}
            unit={definition.unit}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => setValue(value, approximate)}
            onBlur={() => touch(path)}
          />
          <label className="measurement-approximate">
            <input
              type="checkbox"
              checked={approximate}
              disabled={answer === undefined}
              onChange={(event) => {
                if (answer) setValue(answer.value, event.target.checked);
                touch(path);
              }}
            />
            Approximate (ruler, tape or estimate)
          </label>
        </div>
      )}
    </Field>
  );
}

export function MeasurementsStep({
  definitions,
}: {
  definitions: MethodologyDefinitions;
}) {
  const { profile, goTo, draft } = useSubmissionForm();
  const values = draft.answers.measurements?.values ?? {};
  const [moreOpen] = useState(() =>
    profile
      ? measurementProfileLayouts[profile].additional.some(
          (key) => values[fieldByKey.get(key)!] !== undefined,
        )
      : false,
  );
  if (!profile) {
    return (
      <div className="step-blocked">
        <p>
          The measurements depend on whether the animal is a mammal or a bird.
          Choose the animal first.
        </p>
        <button type="button" onClick={() => goTo(1, "identification.taxon")}>
          Go to “What animal is it?”
        </button>
      </div>
    );
  }
  const layout = measurementProfileLayouts[profile];
  return (
    <>
      <p className="step-intro">
        Values count as measured with calipers unless you tick Approximate. Use
        millimetres and grams; a decimal comma is fine. Leave a field empty when
        it was not measured.
      </p>
      <div className="measurement-list">
        {layout.primary.map((key) => (
          <MeasurementRow
            key={key}
            measurementKey={key}
            definitions={definitions}
          />
        ))}
      </div>
      <details className="measurement-more" open={moreOpen}>
        <summary>More measurements</summary>
        <div className="measurement-list">
          {layout.additional.map((key) => (
            <MeasurementRow
              key={key}
              measurementKey={key}
              definitions={definitions}
            />
          ))}
        </div>
      </details>
    </>
  );
}
