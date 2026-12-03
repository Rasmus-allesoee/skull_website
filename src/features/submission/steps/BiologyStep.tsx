"use client";

import { textLimit } from "@/domain/submissions/rules/record";
import type { SubmissionAnswers } from "@/domain/submissions/schema";
import {
  observationChoices,
  sexChoices,
  skeletonChoices,
} from "@/domain/vocabulary/choices";
import {
  ageClassCriteria,
  ageClassNote,
  conditionCriteria,
  conditionNote,
} from "@/domain/vocabulary/criteria";

import { setAnswer } from "../draft";
import { ChoiceCards, DecimalInput, Field, TextInput } from "../FormControls";
import { useSubmissionForm } from "../formContext";

type Biology = NonNullable<SubmissionAnswers["biology"]>;

function Observation({ kind }: { kind: "pathology" | "trauma" }) {
  const { draft, updateAnswers, touch, config } = useSubmissionForm();
  const observation = draft.answers.biology?.[kind];
  const label = kind === "pathology" ? "Pathology" : "Trauma";
  const set = (next: Biology[typeof kind]) =>
    updateAnswers((answers) => setAnswer(answers, "biology", kind, next));
  return (
    <>
      <Field
        field={`biology.${kind}`}
        label={
          kind === "pathology"
            ? "Signs of disease or abnormal growth?"
            : "Signs of injury, such as healed fractures or bite marks?"
        }
        tier="optional"
        group
        info={
          <p>
            {kind === "pathology"
              ? "Pathology is disease or abnormal development visible on the bone, such as infection, tumours or malformed teeth."
              : "Trauma is injury the animal had, such as healed or fresh fractures, bite marks or projectile damage. Damage from cleaning or handling counts as condition, not trauma."}
          </p>
        }
        infoTopic={label}
      >
        {({ describedBy }) => (
          <ChoiceCards
            name={kind}
            compact
            allowClear
            describedBy={describedBy}
            choices={observationChoices}
            value={observation?.status}
            onChange={(status) => {
              set(
                status === undefined
                  ? undefined
                  : status === "yes"
                    ? { status, description: observation?.description ?? "" }
                    : { status },
              );
              touch(`biology.${kind}`);
            }}
          />
        )}
      </Field>
      {observation?.status === "yes" ? (
        <Field
          field={`biology.${kind}.description`}
          label={`Describe the ${kind === "pathology" ? "pathology" : "trauma"}`}
          tier="required"
          hint="Public. What you see and where on the skull."
          className="form-field-follow-up"
        >
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              multiline
              limit={textLimit(
                `biology.${kind}.description`,
                config.text_limits,
              )}
              value={observation.description}
              describedBy={describedBy}
              invalid={invalid}
              onChange={(description) =>
                set({ status: "yes", description: description ?? "" })
              }
              onBlur={() => touch(`biology.${kind}.description`)}
            />
          )}
        </Field>
      ) : null}
    </>
  );
}

export function BiologyStep() {
  const { draft, updateAnswers, touch, profile, config } = useSubmissionForm();
  const biology = draft.answers.biology ?? {};
  const set = <K extends keyof Biology>(key: K, value: Biology[K]) =>
    updateAnswers((answers) => setAnswer(answers, "biology", key, value));
  const choose =
    <K extends keyof Biology>(key: K) =>
    (value: Biology[K]) => {
      set(key, value);
      touch(`biology.${key}`);
    };

  return (
    <>
      <Field
        field="biology.condition"
        label="Condition"
        tier="required"
        hint={conditionNote}
        group
      >
        {({ describedBy }) => (
          <ChoiceCards
            name="condition"
            describedBy={describedBy}
            choices={conditionCriteria.map((criterion) => ({
              value: criterion.value,
              label: `${criterion.scale} · ${criterion.label}`,
              description: criterion.description,
            }))}
            value={biology.condition}
            onChange={choose("condition")}
          />
        )}
      </Field>
      <Field
        field="biology.condition_description"
        className="form-field-follow-up"
        label="Condition description"
        tier="optional"
        hint="Public. For example missing teeth, a broken arch, or what is missing from an incomplete skull."
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            multiline
            limit={textLimit(
              "biology.condition_description",
              config.text_limits,
            )}
            value={biology.condition_description}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => set("condition_description", value)}
            onBlur={() => touch("biology.condition_description")}
          />
        )}
      </Field>
      <Field
        field="biology.age_class"
        label="Age"
        tier="recommended"
        hint={ageClassNote}
        group
      >
        {({ describedBy }) => (
          <ChoiceCards
            name="age"
            allowClear
            describedBy={describedBy}
            choices={ageClassCriteria.map((criterion) => ({
              value: criterion.value,
              label: criterion.label,
              description: criterion.description,
            }))}
            value={biology.age_class}
            onChange={choose("age_class")}
          />
        )}
      </Field>
      <Field
        field="biology.age_detail"
        className="form-field-follow-up"
        label="How did you judge the age?"
        tier="optional"
        hint="Public. For example tooth wear or open sutures."
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            multiline
            limit={textLimit("biology.age_detail", config.text_limits)}
            value={biology.age_detail}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => set("age_detail", value)}
            onBlur={() => touch("biology.age_detail")}
          />
        )}
      </Field>
      <Field field="biology.sex" label="Sex" tier="optional" group>
        {({ describedBy }) => (
          <ChoiceCards
            name="sex"
            compact
            allowClear
            describedBy={describedBy}
            choices={sexChoices}
            value={biology.sex}
            onChange={choose("sex")}
          />
        )}
      </Field>
      <Observation kind="pathology" />
      <Observation kind="trauma" />
      {profile !== "bird" ? (
        <Field
          field="biology.missing_teeth_count"
          label="Missing teeth"
          tier="optional"
          hint="How many teeth are missing, lost in life or after death. Leave empty if not counted."
        >
          {({ id, describedBy, invalid }) => (
            <DecimalInput
              id={id}
              value={biology.missing_teeth_count}
              describedBy={describedBy}
              invalid={invalid}
              onChange={(value) => set("missing_teeth_count", value)}
              onBlur={() => touch("biology.missing_teeth_count")}
            />
          )}
        </Field>
      ) : null}
      <Field
        field="biology.skeleton"
        label="Did you keep the rest of the skeleton?"
        tier="optional"
        group
      >
        {({ describedBy }) => (
          <ChoiceCards
            name="skeleton"
            compact
            allowClear
            describedBy={describedBy}
            choices={skeletonChoices}
            value={biology.skeleton}
            onChange={choose("skeleton")}
          />
        )}
      </Field>
    </>
  );
}
