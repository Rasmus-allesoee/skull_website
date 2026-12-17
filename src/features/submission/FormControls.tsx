"use client";

import { useId, useState, type ChangeEvent, type ReactNode } from "react";

import { InfoHint } from "@/components/InfoHint";
import { fieldRegistry, type FieldTier } from "@/domain/submissions/fields";
import type { Finding } from "@/domain/submissions/rules/types";

import { fieldDomId } from "./draft";
import { guideHref, useSubmissionForm } from "./formContext";

/**
 * Form building blocks (submission plan section 4.2 and design system
 * "Submission form"): a text tier label, never colour alone; findings bound
 * to their control with `aria-describedby`; native inputs throughout, so
 * keyboard, screen-reader and phone behaviour come from the platform.
 */

export function TierTag({ tier }: { tier: FieldTier }) {
  if (tier === "optional") return null;
  return (
    <span className={`tier-tag tier-tag-${tier}`}>
      {tier === "required" ? "Required" : "Recommended"}
    </span>
  );
}

const severityLabel = { block: "Fix needed", warn: "Check", tip: "Tip" };

export function FindingList({
  findings,
  id,
}: {
  findings: readonly Finding[];
  id?: string;
}) {
  const { updateAnswers, touch, profile } = useSubmissionForm();
  if (findings.length === 0) return null;
  return (
    <ul className="finding-list" id={id}>
      {findings.map((finding) => {
        const href = guideHref(finding.guide, profile);
        return (
          <li
            key={`${finding.rule}|${finding.field ?? ""}|${finding.message}`}
            className={`finding finding-${finding.severity}`}
          >
            <span className="finding-severity">
              {severityLabel[finding.severity]}
              <span className="visually-hidden">:</span>
            </span>{" "}
            <span className="finding-message">{finding.message}</span>
            {finding.fix ? (
              <button
                type="button"
                className="finding-fix"
                onClick={() => {
                  const fix = finding.fix!;
                  if ("point" in fix) {
                    // A corrected map point keeps its chosen precision.
                    updateAnswers((answers) => {
                      const current = answers.location?.point;
                      if (!current) return answers;
                      return {
                        ...answers,
                        location: {
                          ...answers.location,
                          point: { ...current, ...fix.point },
                        },
                      };
                    });
                    touch(fix.field);
                    return;
                  }
                  const [, , field] = fix.field.split(".");
                  updateAnswers((answers) => {
                    const values = answers.measurements?.values ?? {};
                    const current = values[field as keyof typeof values];
                    if (!current) return answers;
                    return {
                      ...answers,
                      measurements: {
                        ...answers.measurements,
                        values: {
                          ...values,
                          [field!]: { ...current, value: fix.value },
                        },
                      },
                    };
                  });
                  touch(fix.field);
                }}
              >
                {finding.fix.label}
              </button>
            ) : null}
            {href ? (
              <a className="finding-guide" href={href} target="_blank">
                How to
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

interface FieldProps {
  /** Dotted payload path; findings for it and its sub-fields are shown. */
  field: string;
  label: ReactNode;
  tier: FieldTier;
  hint?: ReactNode;
  info?: ReactNode;
  infoTopic?: string;
  /** Group of controls (radio cards, chips): a fieldset with a legend. */
  group?: boolean;
  /**
   * A group whose title, hint and control line up with its neighbours' in a
   * CSS subgrid (the photo slots). A `<legend>` cannot be a grid item, so
   * this renders `role="group"` named by its title instead of a fieldset.
   */
  subgrid?: boolean;
  /** Rules whose findings this field already states in its own content. */
  hideRules?: readonly string[];
  className?: string;
  children: (control: {
    id: string;
    describedBy: string | undefined;
    invalid: boolean;
  }) => ReactNode;
}

export function Field({
  field,
  label,
  tier,
  hint,
  info,
  infoTopic,
  group = false,
  subgrid = false,
  hideRules,
  className,
  children,
}: FieldProps) {
  const { findingsFor, profile } = useSubmissionForm();
  const more =
    Boolean(info) &&
    guideHref(
      fieldRegistry.find((entry) => entry.id === field)?.guide,
      profile,
    );
  const id = useId();
  const findings = findingsFor(field).filter(
    (finding) => !hideRules?.includes(finding.rule),
  );
  const hintId = hint ? `${id}-hint` : undefined;
  const findingsId = findings.length > 0 ? `${id}-findings` : undefined;
  const describedBy =
    [hintId, findingsId].filter(Boolean).join(" ") || undefined;
  const invalid = findings.some((finding) => finding.severity === "block");
  const heading = (
    <>
      <span className="form-field-title">{label}</span>
      <TierTag tier={tier} />
    </>
  );
  const body = (
    <>
      {hint ? (
        <p className="form-field-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {children({ id: `${id}-control`, describedBy, invalid })}
      <FindingList findings={findings} id={findingsId} />
    </>
  );
  const infoButton = info ? (
    <InfoHint topic={infoTopic ?? (typeof label === "string" ? label : field)}>
      {info}
      {more && (
        <a className="finding-guide" target="_blank" href={more}>
          {" "}
          Read the guide ↗
        </a>
      )}
    </InfoHint>
  ) : null;
  const classes = ["form-field", invalid ? "form-field-invalid" : "", className]
    .filter(Boolean)
    .join(" ");

  if (group && subgrid) {
    const titleId = `${id}-title`;
    return (
      <div
        className={classes}
        id={fieldDomId(field)}
        role="group"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        <div className="form-field-label" id={titleId}>
          {heading}
          {infoButton}
        </div>
        {body}
      </div>
    );
  }
  if (group) {
    return (
      <fieldset
        className={classes}
        id={fieldDomId(field)}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        <legend className="form-field-label">
          {heading}
          {infoButton}
        </legend>
        {body}
      </fieldset>
    );
  }
  return (
    <div className={classes} id={fieldDomId(field)} tabIndex={-1}>
      <div className="form-field-label">
        <label htmlFor={`${id}-control`}>{heading}</label>
        {infoButton}
      </div>
      {body}
    </div>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: ReactNode;
  description?: ReactNode;
}

/** Radio cards for up to about six choices; arrow keys move between them. */
export function ChoiceCards<T extends string>({
  name,
  choices,
  value,
  onChange,
  describedBy,
  compact = false,
  allowClear = false,
}: {
  name: string;
  choices: readonly Choice<T>[];
  value: T | undefined;
  onChange: (value: T | undefined) => void;
  describedBy?: string | undefined;
  compact?: boolean;
  allowClear?: boolean;
}) {
  const id = useId();
  return (
    <div
      className={compact ? "choice-cards choice-cards-compact" : "choice-cards"}
    >
      {choices.map((choice) => {
        const inputId = `${id}-${choice.value}`;
        const descriptionId = choice.description
          ? `${inputId}-description`
          : undefined;
        return (
          <label key={choice.value} className="choice-card" htmlFor={inputId}>
            <input
              id={inputId}
              type="radio"
              name={`${name}-${id}`}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
              aria-describedby={
                [descriptionId, describedBy].filter(Boolean).join(" ") ||
                undefined
              }
            />
            <span className="choice-card-text">
              <span className="choice-card-label">{choice.label}</span>
              {choice.description ? (
                <span className="choice-card-description" id={descriptionId}>
                  {choice.description}
                </span>
              ) : null}
            </span>
          </label>
        );
      })}
      {allowClear && value !== undefined ? (
        <button
          type="button"
          className="text-button choice-clear"
          onClick={() => onChange(undefined)}
        >
          Clear answer
        </button>
      ) : null}
    </div>
  );
}

/** Checkbox chips for several values, such as cleaning methods. */
export function ChoiceChips<T extends string>({
  choices,
  values,
  onChange,
  describedBy,
}: {
  choices: readonly Choice<T>[];
  values: readonly T[];
  onChange: (values: T[]) => void;
  describedBy?: string | undefined;
}) {
  const id = useId();
  return (
    <div className="choice-chips">
      {choices.map((choice) => {
        const inputId = `${id}-${choice.value}`;
        const checked = values.includes(choice.value);
        return (
          <label key={choice.value} className="choice-chip" htmlFor={inputId}>
            <input
              id={inputId}
              type="checkbox"
              checked={checked}
              aria-describedby={describedBy}
              onChange={() =>
                onChange(
                  checked
                    ? values.filter((entry) => entry !== choice.value)
                    : [...values, choice.value],
                )
              }
            />
            <span>{choice.label}</span>
          </label>
        );
      })}
    </div>
  );
}

/** Reads `84,5` or `84.5`; null when the text is not a plain decimal number. */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/**
 * A decimal input with a fixed unit. It keeps what the person types until it
 * reads as a number, so "84," never jumps to "84", and accepts a decimal
 * comma. Empty clears the answer.
 */
export function DecimalInput({
  id,
  value,
  onChange,
  onBlur,
  unit,
  describedBy,
  invalid,
  label,
}: {
  id: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  onBlur?: () => void;
  unit?: string;
  describedBy?: string | undefined;
  invalid?: boolean;
  /** Accessible name when the input has no visible `<label>`. */
  label?: string;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  const [unreadable, setUnreadable] = useState(false);
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    // An outside change, such as a unit conversion, replaces the text
    // (React's "adjust state while rendering" pattern, not an effect).
    setShown(value);
    if (parseDecimal(text) !== (value ?? null)) {
      setText(value === undefined ? "" : String(value));
    }
  }
  const errorId = `${id}-format`;
  return (
    <span className="decimal-input">
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-label={label}
        aria-invalid={invalid || unreadable || undefined}
        aria-describedby={
          [unreadable ? errorId : undefined, describedBy]
            .filter(Boolean)
            .join(" ") || undefined
        }
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (next.trim() === "") {
            setUnreadable(false);
            onChange(undefined);
            return;
          }
          const parsed = parseDecimal(next);
          if (parsed !== null) {
            setUnreadable(false);
            onChange(parsed);
          }
        }}
        onBlur={() => {
          setUnreadable(text.trim() !== "" && parseDecimal(text) === null);
          onBlur?.();
        }}
      />
      {unit ? <span className="decimal-input-unit">{unit}</span> : null}
      {unreadable ? (
        <span className="decimal-input-error" id={errorId}>
          Enter a number, such as 84.5.
        </span>
      ) : null}
    </span>
  );
}

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * A partial date: year, then optionally month, then optionally day. The
 * answer is `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, so nothing is invented
 * (content data model: missing data never becomes a fabricated date).
 */
export function PartialDateInput({
  idPrefix,
  value,
  onChange,
  onBlur,
  describedBy,
}: {
  idPrefix: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  onBlur?: () => void;
  describedBy?: string | undefined;
}) {
  const [year = "", month = "", day = ""] = (value ?? "").split("-");
  const [yearText, setYearText] = useState(year);
  const [shownYear, setShownYear] = useState(year);
  if (shownYear !== year) {
    setShownYear(year);
    if (/^\d{4}$/.test(yearText) || year !== "") setYearText(year);
  }
  const emit = (nextYear: string, nextMonth: string, nextDay: string) => {
    if (!/^\d{4}$/.test(nextYear)) {
      onChange(undefined);
      return;
    }
    if (!nextMonth) onChange(nextYear);
    else if (!nextDay) onChange(`${nextYear}-${nextMonth}`);
    else onChange(`${nextYear}-${nextMonth}-${nextDay}`);
  };
  return (
    <span className="partial-date" onBlur={onBlur}>
      <span className="partial-date-part">
        <label htmlFor={`${idPrefix}-year`}>Year</label>
        <input
          id={`${idPrefix}-year`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          pattern="[0-9]{4}"
          value={yearText}
          aria-describedby={describedBy}
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, "").slice(0, 4);
            setYearText(next);
            emit(
              next,
              next.length === 4 ? month : "",
              next.length === 4 ? day : "",
            );
          }}
        />
      </span>
      <span className="partial-date-part">
        <label htmlFor={`${idPrefix}-month`}>Month</label>
        <select
          id={`${idPrefix}-month`}
          value={month}
          disabled={!/^\d{4}$/.test(yearText)}
          aria-describedby={describedBy}
          onChange={(event) =>
            emit(yearText, event.target.value, event.target.value ? day : "")
          }
        >
          <option value="">Don&apos;t know</option>
          {months.map((name, index) => (
            <option key={name} value={String(index + 1).padStart(2, "0")}>
              {name}
            </option>
          ))}
        </select>
      </span>
      <span className="partial-date-part">
        <label htmlFor={`${idPrefix}-day`}>Day</label>
        <select
          id={`${idPrefix}-day`}
          value={day}
          disabled={!month}
          aria-describedby={describedBy}
          onChange={(event) => emit(yearText, month, event.target.value)}
        >
          <option value="">Don&apos;t know</option>
          {Array.from({ length: 31 }, (_, index) => {
            const label = String(index + 1).padStart(2, "0");
            return (
              <option key={label} value={label}>
                {index + 1}
              </option>
            );
          })}
        </select>
      </span>
    </span>
  );
}

/** A text input or text area with a live character count near the limit. */
export function TextInput({
  id,
  value,
  onChange,
  onBlur,
  limit,
  multiline = false,
  describedBy,
  invalid,
  autoComplete = "off",
  rows = 3,
}: {
  id: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  onBlur?: () => void;
  limit: number | null;
  multiline?: boolean;
  describedBy?: string | undefined;
  invalid?: boolean;
  autoComplete?: string;
  rows?: number;
}) {
  const text = value ?? "";
  const countId = `${id}-count`;
  const nearLimit = limit !== null && text.length > limit * 0.8;
  const props = {
    id,
    value: text,
    "aria-invalid": invalid || undefined,
    "aria-describedby":
      [describedBy, nearLimit ? countId : undefined]
        .filter(Boolean)
        .join(" ") || undefined,
    onBlur,
    autoComplete,
    spellCheck: true,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value === "" ? undefined : event.target.value),
  };
  return (
    <span className="text-input">
      {multiline ? (
        <textarea rows={rows} {...props} />
      ) : (
        <input type="text" {...props} />
      )}
      {nearLimit ? (
        <span
          className={
            text.length > limit! ? "text-count text-count-over" : "text-count"
          }
          id={countId}
        >
          {text.length.toLocaleString("en")} of {limit!.toLocaleString("en")}{" "}
          characters
        </span>
      ) : null}
    </span>
  );
}
