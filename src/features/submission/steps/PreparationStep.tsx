"use client";

import { textLimit } from "@/domain/submissions/rules/record";
import type { SubmissionAnswers } from "@/domain/submissions/schema";
import {
  defleshingChoices,
  degreasingChoices,
  whiteningChoices,
} from "@/domain/vocabulary/choices";

import { setAnswer, setSection } from "../draft";
import { ChoiceChips, DecimalInput, Field, TextInput } from "../FormControls";
import { useSubmissionForm } from "../formContext";

type Preparation = NonNullable<SubmissionAnswers["preparation"]>;
type AmountKey =
  | "defleshing_days"
  | "degreasing_days"
  | "hydrogen_peroxide_percent"
  | "whitening_hours";

function Amount({
  amountKey,
  label,
  unit,
}: {
  amountKey: AmountKey;
  label: string;
  unit: string;
}) {
  const { draft, updateAnswers, touch } = useSubmissionForm();
  const amount = draft.answers.preparation?.[amountKey];
  const path = `preparation.${amountKey}`;
  const set = (value: number | undefined, approximate: boolean) =>
    updateAnswers((answers) =>
      setAnswer(
        answers,
        "preparation",
        amountKey,
        value === undefined
          ? undefined
          : approximate
            ? { value, approximate: true }
            : { value },
      ),
    );
  return (
    <Field field={path} label={label} tier="optional" className="amount-field">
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
          <label className="measurement-approximate">
            <input
              type="checkbox"
              checked={amount?.approximate === true}
              disabled={!amount}
              onChange={(event) => {
                if (amount) set(amount.value, event.target.checked);
              }}
            />
            Approximate
          </label>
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
          <Amount
            amountKey="defleshing_days"
            label="How long did it take?"
            unit="days"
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
            <Amount
              amountKey="degreasing_days"
              label="How long was it degreased?"
              unit="days"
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
            <Amount
              amountKey="hydrogen_peroxide_percent"
              label="Hydrogen peroxide strength"
              unit="%"
            />
          ) : null}
          {preparation.whitening?.includes("none") ? null : (
            <Amount
              amountKey="whitening_hours"
              label="How long was it whitened?"
              unit="hours"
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
