"use client";

import { useMemo } from "react";

import { textLimit } from "@/domain/submissions/rules/record";
import type { SubmissionAnswers } from "@/domain/submissions/schema";
import { acquisitionSourceChoices } from "@/domain/vocabulary/choices";
import { countryCodes } from "@/domain/vocabulary/countries";

import { setAnswer } from "../draft";
import {
  ChoiceCards,
  Field,
  PartialDateInput,
  TextInput,
} from "../FormControls";
import { useSubmissionForm } from "../formContext";
import { MapPicker } from "../MapPicker";

type Location = NonNullable<SubmissionAnswers["location"]>;

/** Country names in English, sorted, from the browser's own region names. */
export function countryOptions(): { code: string; name: string }[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    names = null;
  }
  return countryCodes
    .map((code) => ({ code, name: names?.of(code) ?? code }))
    .sort((left, right) => left.name.localeCompare(right.name, "en"));
}

export function LocationStep() {
  const { correctionBase, draft, updateAnswers, touch, config } =
    useSubmissionForm();
  const location = draft.answers.location ?? {};
  const countries = useMemo(() => countryOptions(), []);
  const set = <K extends keyof Location>(key: K, value: Location[K]) =>
    updateAnswers((answers) => setAnswer(answers, "location", key, value));

  return (
    <>
      <Field
        field="location.country"
        label="Country where it was found"
        tier="required"
      >
        {({ id, describedBy, invalid }) => (
          <select
            id={id}
            value={location.country ?? ""}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              set("country", event.target.value || undefined);
              touch("location.country");
            }}
          >
            <option value="">Choose a country</option>
            <option value="unknown">Unknown</option>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field
        field="location.place_name"
        label="Place name"
        tier="recommended"
        hint="Public. A beach, forest, town or region. Not a home address."
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            limit={textLimit("location.place_name", config.text_limits)}
            value={location.place_name}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => set("place_name", value)}
            onBlur={() => touch("location.place_name")}
          />
        )}
      </Field>
      {correctionBase?.generalized ? (
        <p className="step-note">
          This pin is protected. Use Report a problem for a location change.
        </p>
      ) : (
        <MapPicker />
      )}
      <Field
        field="location.date_found"
        label="Date found"
        tier="recommended"
        hint="Give as much as you know: the year alone is fine."
        group
      >
        {({ describedBy }) => (
          <PartialDateInput
            idPrefix="date-found"
            value={location.date_found}
            describedBy={describedBy}
            onChange={(value) => set("date_found", value)}
            onBlur={() => touch("location.date_found")}
          />
        )}
      </Field>
      <Field
        field="location.acquisition_source"
        label="How did you get it?"
        tier="recommended"
        group
      >
        {({ describedBy }) => (
          <ChoiceCards
            name="acquisition"
            compact
            allowClear
            describedBy={describedBy}
            choices={acquisitionSourceChoices}
            value={location.acquisition_source}
            onChange={(value) => {
              set("acquisition_source", value);
              touch("location.acquisition_source");
            }}
          />
        )}
      </Field>
      {!draft.answers.correction ? (
        <Field
          field="location.found_by"
          label="Collected by someone else?"
          tier="optional"
          hint="Public credit for whoever collected the animal or skull, if not you, such as a relative who gave you the body."
        >
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              limit={textLimit("location.found_by", config.text_limits)}
              value={location.found_by}
              describedBy={describedBy}
              invalid={invalid}
              onChange={(value) => set("found_by", value)}
              onBlur={() => touch("location.found_by")}
            />
          )}
        </Field>
      ) : null}
      <Field
        field="location.story"
        label="Story"
        tier="optional"
        hint="Public. How it was found and anything else worth knowing. No contact details."
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            multiline
            rows={5}
            limit={textLimit("location.story", config.text_limits)}
            value={location.story}
            describedBy={describedBy}
            invalid={invalid}
            onChange={(value) => set("story", value)}
            onBlur={() => touch("location.story")}
          />
        )}
      </Field>
    </>
  );
}
