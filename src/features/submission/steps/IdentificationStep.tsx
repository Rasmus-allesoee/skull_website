"use client";

import { identificationConfidenceCriteria } from "@/domain/vocabulary/criteria";

import { ChoiceCards, Field } from "../FormControls";
import { useSubmissionForm } from "../formContext";
import { TaxonPicker } from "../TaxonPicker";

export function IdentificationStep() {
  const { draft, updateAnswers, touch } = useSubmissionForm();
  const confidence = draft.answers.identification?.confidence;
  return (
    <>
      <p className="step-intro">
        Search by any name you know. Choose the genus or family instead when you
        are unsure of the species: family is enough. The answer decides which
        measurements the form asks for.
      </p>
      <Field
        field="identification.taxon"
        label="What animal is it?"
        tier="required"
        group
        hideRules={["IDENT-COLLECTION", "IDENT-UNMATCHED"]}
      >
        {() => <TaxonPicker />}
      </Field>
      <Field
        field="identification.confidence"
        label="How sure are you?"
        tier="required"
        group
      >
        {({ describedBy }) => (
          <ChoiceCards
            name="confidence"
            describedBy={describedBy}
            choices={identificationConfidenceCriteria.map((criterion) => ({
              value: criterion.value,
              label: criterion.label,
              description: criterion.description,
            }))}
            value={confidence}
            onChange={(value) => {
              updateAnswers((answers) => ({
                ...answers,
                identification: {
                  ...answers.identification,
                  confidence: value,
                },
              }));
              touch("identification.confidence");
            }}
          />
        )}
      </Field>
    </>
  );
}
