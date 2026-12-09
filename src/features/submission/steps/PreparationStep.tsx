"use client";

import { useState } from "react";

import { textLimit } from "@/domain/submissions/rules/record";
import {
  longDurationUnits,
  shortDurationUnits,
} from "@/domain/submissions/schema";
import type {
  DurationUnit,
  SubmissionAnswers,
} from "@/domain/submissions/schema";
import {
  defleshingChoices,
  degreasingChoices,
  whiteningChoices,
} from "@/domain/vocabulary/choices";

import { setAnswer, setSection } from "../draft";
import { ChoiceChips, DecimalInput, Field, TextInput } from "../FormControls";
import { useSubmissionForm } from "../formContext";

type Preparation = NonNullable<SubmissionAnswers["preparation"]>;
type DurationKey =
  "defleshing_duration" | "degreasing_duration" | "whitening_duration";

/** An amount with a fixed unit, such as the hydrogen peroxide strength. */
function Amount({ label, unit }: { label: string; unit: string }) {
  const { draft, updateAnswers, touch } = useSubmissionForm();
  const amount = draft.answers.preparation?.hydrogen_peroxide_percent;
  const path = "preparation.hydrogen_peroxide_percent";
  const set = (value: number | undefined, approximate: boolean) =>
    updateAnswers((answers) =>
      setAnswer(
        answers,
        "preparation",
        "hydrogen_peroxide_percent",
        value === undefined
          ? undefined
          : approximate
            ? { value, approximate: true }
            : { value },
      ),
    );
  return (
    <Field
      field={path}
      label={label}
      tier="optional"
      className="amount-field form-field-follow-up"
    >
      {({ id, describedBy, invalid }) => (
        <div className="measurement-inputs">
          <DecimalInput
            id={id}
            value={amount?.value}
            unit={unit}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => set(value, amount?.approximate === true)}
            onBlur={() => touch(path)}
          />
          <ApproximateBox
            checked={amount?.approximate === true}
            disabled={!amount}
            onChange={(checked) => {
              if (amount) set(amount.value, checked);
            }}
          />
        </div>
      )}
    </Field>
  );
}

function ApproximateBox({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="measurement-approximate">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      Approximate
    </label>
  );
}

/**
 * A cleaning time in the unit the person thinks in: maceration over a
 * winter is "5 months", not "152 days". Ingest converts to the record's
 * days or hours (months at the average month, recorded as approximate).
 */
function Duration({
  durationKey,
  label,
  units,
}: {
  durationKey: DurationKey;
  label: string;
  units: readonly DurationUnit[];
}) {
  const unitLabel = `Unit for the ${durationKey.split("_")[0]} time`;
  const { draft, updateAnswers, touch } = useSubmissionForm();
  const duration = draft.answers.preparation?.[durationKey];
  // The unit chosen before a value is typed; afterwards the answer holds it.
  const [pendingUnit, setPendingUnit] = useState<DurationUnit>(units[0]!);
  const unit = duration?.unit ?? pendingUnit;
  const path = `preparation.${durationKey}`;
  const set = (
    value: number | undefined,
    nextUnit: DurationUnit,
    approximate: boolean,
  ) =>
    updateAnswers((answers) =>
      setAnswer(
        answers,
        "preparation",
        durationKey,
        value === undefined
          ? undefined
          : ({
              value,
              unit: nextUnit,
              ...(approximate ? { approximate: true } : {}),
            } as Preparation[DurationKey]),
      ),
    );
  return (
    <Field
      field={path}
      label={label}
      tier="optional"
      className="amount-field form-field-follow-up"
    >
      {({ id, describedBy, invalid }) => (
        <div className="measurement-inputs">
          <span className="duration-input">
            <DecimalInput
              id={id}
              value={duration?.value}
              describedBy={describedBy}
              invalid={invalid}
              onChange={(value) =>
                set(value, unit, duration?.approximate === true)
              }
              onBlur={() => touch(path)}
            />
            <select
              aria-label={unitLabel}
              value={unit}
              onChange={(event) => {
                const next = event.target.value as DurationUnit;
                setPendingUnit(next);
                if (duration) {
                  set(duration.value, next, duration.approximate === true);
                  touch(path);
                }
              }}
            >
              {units.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </span>
          <ApproximateBox
            checked={duration?.approximate === true}
            disabled={!duration}
            onChange={(checked) => {
              if (duration) set(duration.value, duration.unit, checked);
            }}
          />
        </div>
      )}
    </Field>
  );
}

export function PreparationStep() {
  const { draft, updateAnswers, touch, config } = useSubmissionForm();
  const preparation: Preparation = draft.answers.preparation ?? {};
  const set = <K extends keyof Preparation>(key: K, value: Preparation[K]) =>
    updateAnswers((answers) => setAnswer(answers, "preparation", key, value));
  const cleaned = preparation.already_cleaned === true;

  return (
    <>
      <p className="step-intro">
        Optional. How the skull was cleaned helps others learn the methods; skip
        this step if you do not know.
      </p>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={cleaned}
          onChange={(event) => {
            updateAnswers((answers) =>
              setSection(
                answers,
                "preparation",
                event.target.checked ? { already_cleaned: true } : undefined,
              ),
            );
            touch("preparation");
          }}
        />
        I bought or received it already cleaned
      </label>
      {cleaned ? null : (
        <>
          <Field
            field="preparation.defleshing"
            label="Removing the flesh"
            tier="optional"
            group
          >
            {({ describedBy }) => (
              <ChoiceChips
                choices={defleshingChoices}
                values={preparation.defleshing ?? []}
                describedBy={describedBy}
                onChange={(values) => {
                  set("defleshing", values);
                  touch("preparation.defleshing");
                }}
              />
            )}
          </Field>
          <Duration
            durationKey="defleshing_duration"
            label="How long did it take?"
            units={longDurationUnits}
          />
          <Field
            field="preparation.degreasing"
            label="Degreasing"
            tier="optional"
            group
          >
            {({ describedBy }) => (
              <ChoiceChips
                choices={degreasingChoices}
                values={preparation.degreasing ?? []}
                describedBy={describedBy}
                onChange={(values) => {
                  set("degreasing", values);
                  touch("preparation.degreasing");
                }}
              />
            )}
          </Field>
          {preparation.degreasing?.includes("none") ? null : (
            <Duration
              durationKey="degreasing_duration"
              label="How long was it degreased?"
              units={longDurationUnits}
            />
          )}
          <Field
            field="preparation.whitening"
            label="Whitening"
            tier="optional"
            group
          >
            {({ describedBy }) => (
              <ChoiceChips
                choices={whiteningChoices}
                values={preparation.whitening ?? []}
                describedBy={describedBy}
                onChange={(values) => {
                  updateAnswers((answers) => {
                    let next = setAnswer(
                      answers,
                      "preparation",
                      "whitening",
                      values,
                    );
                    if (!values.includes("hydrogen_peroxide")) {
                      next = setAnswer(
                        next,
                        "preparation",
                        "hydrogen_peroxide_percent",
                        undefined,
                      );
                    }
                    return next;
                  });
                  touch("preparation.whitening");
                }}
              />
            )}
          </Field>
          {preparation.whitening?.includes("hydrogen_peroxide") ? (
            <Amount label="Hydrogen peroxide strength" unit="%" />
          ) : null}
          {preparation.whitening?.includes("none") ? null : (
            <Duration
              durationKey="whitening_duration"
              label="How long was it whitened?"
              units={shortDurationUnits}
            />
          )}
          <Field
            field="preparation.notes"
            label="Notes on the cleaning"
            tier="optional"
            hint="Public. Anything that went well or badly."
          >
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                multiline
                limit={textLimit("preparation.notes", config.text_limits)}
                value={preparation.notes}
                describedBy={describedBy}
                invalid={invalid}
                onChange={(value) => set("notes", value)}
                onBlur={() => touch("preparation.notes")}
              />
            )}
          </Field>
        </>
      )}
    </>
  );
}
