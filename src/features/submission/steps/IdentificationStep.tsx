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
        Search by English, Danish or scientific name. If you’re unsure of the
        species, choose the genus or family.
      </p>
      <Field
        field="identification.taxon"
        label="Species, genus or family"
        tier="required"
        group
        hideRules={["IDENT-COLLECTION", "IDENT-UNMATCHED"]}
      >
        {() => <TaxonPicker />}
      </Field>
      <Field
        field="identification.confidence"
        label="How sure are you?"
        tier={draft.answers.correction && !confidence ? "optional" : "required"}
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
