"use client";

import { useId, useState, type ReactNode } from "react";

import { measurementFields } from "@/domain/content/sources";
import type { MeasurementField } from "@/domain/content/sources";
import { canonicalViews, measurementDefinitions } from "@/domain/content/types";
import {
  assessCompleteness,
  submissionSteps,
} from "@/domain/submissions/fields";
import { findingKey } from "@/domain/submissions/rules/registry";
import type { Finding } from "@/domain/submissions/rules/types";
import {
  acquisitionSourceChoices,
  defleshingChoices,
  degreasingChoices,
  observationChoices,
  pointPrecisionChoices,
  sexChoices,
  skeletonChoices,
  whiteningChoices,
} from "@/domain/vocabulary/choices";
import {
  ageClassCriteria,
  conditionCriteria,
  identificationConfidenceCriteria,
} from "@/domain/vocabulary/criteria";

import { fieldDomId, stepForField } from "../draft";
import { SendPanel } from "./SendPanel";
import type { FormStep } from "../draft";
import { useSubmissionForm } from "../formContext";
import { countryOptions } from "./LocationStep";
import { viewCopy } from "@/domain/submissions/photoViews";

const levelCopy = {
  incomplete: ["Incomplete", "Some required answers are missing."],
  basic: ["Basic", "Every required answer is given."],
  good: ["Good", "Most recommended answers are given too."],
  excellent: ["Excellent", "Every recommended answer is given."],
} as const;

const label = <T extends { value: string; label: string }>(
  choices: readonly T[],
  value: string | undefined,
) => choices.find((choice) => choice.value === value)?.label;

/** "Maceration (soaking in water) · ≈ 5 months": methods, then the time. */
function cleaningStep<T extends { value: string; label: string }>(
  choices: readonly T[],
  methods: readonly string[] | undefined,
  time: { value: number; unit: string; approximate?: boolean } | undefined,
  extra?: string,
): string | undefined {
  const parts = [
    methods?.map((method) => label(choices, method) ?? method).join(", "),
    extra,
    time
      ? `${time.approximate ? "≈ " : ""}${time.value.toLocaleString("en")} ${time.unit}`
      : undefined,
  ].filter((part) => part !== undefined && part !== "");
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

function FindingLink({ finding }: { finding: Finding }) {
  const { goTo } = useSubmissionForm();
  const step = stepForField(finding.field);
  return (
    <a
      href={finding.field ? `#${fieldDomId(finding.field)}` : "#review-heading"}
      onClick={(event) => {
        event.preventDefault();
        goTo(step, finding.field);
      }}
    >
      {finding.message}
    </a>
  );
}

function Acknowledgement({ finding }: { finding: Finding }) {
  const { setAcknowledged, isAcknowledged, acknowledgementNote, goTo } =
    useSubmissionForm();
  const id = useId();
  const checked = isAcknowledged(finding);
  return (
    <li className="acknowledgement">
      <p className="acknowledgement-message">
        <span className="finding-severity">Check:</span> {finding.message}{" "}
        {finding.field ? (
          <a
            href={`#${fieldDomId(finding.field)}`}
            onClick={(event) => {
              event.preventDefault();
              goTo(stepForField(finding.field), finding.field);
            }}
          >
            Go to the answer
          </a>
        ) : null}
      </p>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => setAcknowledged(finding, event.target.checked)}
        />
        I&apos;ve checked this, and it is right
      </label>
      {checked ? (
        <div className="acknowledgement-note">
          <label htmlFor={`${id}-note`}>Note for the curator (optional)</label>
          <input
            id={`${id}-note`}
            type="text"
            maxLength={600}
            value={acknowledgementNote(finding)}
            onChange={(event) =>
              setAcknowledged(finding, true, event.target.value)
            }
          />
        </div>
      ) : null}
    </li>
  );
}

function SummaryCard({
  step,
  title,
  rows,
}: {
  step: FormStep;
  title: string;
  rows: [string, ReactNode][];
}) {
  const { goTo } = useSubmissionForm();
  return (
    <section className="summary-card" aria-labelledby={`summary-${step}`}>
      <div className="summary-card-heading">
        <h3 id={`summary-${step}`}>
          {step}. {title}
        </h3>
        <button
          type="button"
          className="text-button"
          onClick={() => goTo(step)}
        >
          Edit<span className="visually-hidden"> {title}</span>
        </button>
      </div>
      {rows.length > 0 ? (
        <dl>
          {rows.map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="summary-empty">Nothing answered yet.</p>
      )}
    </section>
  );
}

export function ReviewStep({
  onDownload,
  onNext,
  onNew,
}: {
  onDownload: () => Promise<void>;
  onNext: () => void;
  onNew: () => void;
}) {
  const { draft, evaluation, identification, profile, mode } =
    useSubmissionForm();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const answers = draft.answers;
  const completeness = assessCompleteness({
    answers,
    mode,
    profile,
  });
  const blocking = evaluation.blocking;
  const warnings = evaluation.warnings;
  const tips = evaluation.tips;

  const countries = new Map(
    countryOptions().map((country) => [country.code, country.name]),
  );
  const values = answers.measurements?.values ?? {};
  const measurementRows = (Object.keys(values) as MeasurementField[]).map(
    (field): [string, ReactNode] => {
      const value = values[field]!;
      const definition = measurementDefinitions[measurementFields[field]];
      return [
        definition.label,
        `${value.method === "approximate" ? "≈ " : ""}${value.value.toLocaleString("en")} ${definition.unit}`,
      ];
    },
  );
  const biology = answers.biology ?? {};
  const location = answers.location ?? {};
  const preparation = answers.preparation ?? {};
  const credit = answers.credit ?? {};
  const consentCount = Object.values(answers.consents ?? {}).filter(
    (value) => value === true,
  ).length;

  const cards: { step: FormStep; rows: [string, ReactNode][] }[] = [
    {
      step: 1,
      rows: [
        ...(identification
          ? ([
              [
                "Animal",
                <>
                  {identification.rank === "family" ? (
                    identification.scientificName
                  ) : (
                    <i>{identification.scientificName}</i>
                  )}{" "}
                  ({identification.rank ?? "rank unknown"})
                </>,
              ],
            ] as [string, ReactNode][])
          : []),
        ...(answers.identification?.confidence
          ? ([
              [
                "How sure",
                label(
                  identificationConfidenceCriteria,
                  answers.identification.confidence,
                ),
              ],
            ] as [string, ReactNode][])
          : []),
      ],
    },
    answers.correction
      ? { step: 2, rows: [["Reason", answers.correction.reason]] }
      : {
          step: 2,
          rows: canonicalViews
            .filter((view) => answers.photos?.[view])
            .map((view): [string, ReactNode] => [
              viewCopy[view].label,
              draft.photos[view]?.fileName ?? "Added",
            ])
            .concat(
              answers.photos?.lateral?.orientation
                ? [
                    [
                      "Snout points",
                      answers.photos.lateral.orientation === "left"
                        ? "Left"
                        : "Right",
                    ],
                  ]
                : [],
            ),
        },
    { step: 3, rows: measurementRows },
    {
      step: 4,
      rows: (
        [
          ["Condition", label(conditionCriteria, biology.condition)],
          ["Condition description", biology.condition_description],
          ["Age", label(ageClassCriteria, biology.age_class)],
          ["How age was judged", biology.age_detail],
          ["Sex", label(sexChoices, biology.sex)],
          [
            "Pathology",
            biology.pathology
              ? `${label(observationChoices, biology.pathology.status)}${biology.pathology.description ? `: ${biology.pathology.description}` : ""}`
              : undefined,
          ],
          [
            "Trauma",
            biology.trauma
              ? `${label(observationChoices, biology.trauma.status)}${biology.trauma.description ? `: ${biology.trauma.description}` : ""}`
              : undefined,
          ],
          [
            "Missing teeth",
            biology.missing_teeth_count === undefined
              ? undefined
              : String(biology.missing_teeth_count),
          ],
          ["Rest of the skeleton", label(skeletonChoices, biology.skeleton)],
        ] as [string, ReactNode][]
      ).filter(([, value]) => value !== undefined && value !== ""),
    },
    {
      step: 5,
      rows: (
        [
          [
            "Country",
            location.country === "unknown"
              ? "Unknown"
              : location.country
                ? (countries.get(location.country) ?? location.country)
                : undefined,
          ],
          ["Place", location.place_name],
          [
            "Map point",
            location.point
              ? `${location.point.latitude}, ${location.point.longitude} (${label(pointPrecisionChoices, location.point.precision)?.toLowerCase()})`
              : undefined,
          ],
          ["Date found", location.date_found],
          [
            "How obtained",
            label(acquisitionSourceChoices, location.acquisition_source),
          ],
          ["Collected by", location.found_by],
          ["Story", location.story],
        ] as [string, ReactNode][]
      ).filter(([, value]) => value !== undefined && value !== ""),
    },
    {
      step: 6,
      rows: preparation.already_cleaned
        ? [["Cleaning", "Bought or received already cleaned"]]
        : (
            [
              [
                "Removing the flesh",
                cleaningStep(
                  defleshingChoices,
                  preparation.defleshing,
                  preparation.defleshing_duration,
                ),
              ],
              [
                "Degreasing",
                cleaningStep(
                  degreasingChoices,
                  preparation.degreasing,
                  preparation.degreasing_duration,
                ),
              ],
              [
                "Whitening",
                cleaningStep(
                  whiteningChoices,
                  preparation.whitening,
                  preparation.whitening_duration,
                  preparation.hydrogen_peroxide_percent
                    ? `${preparation.hydrogen_peroxide_percent.approximate ? "≈ " : ""}${preparation.hydrogen_peroxide_percent.value.toLocaleString("en")}% peroxide`
                    : undefined,
                ),
              ],
              ["Notes", preparation.notes],
            ] as [string, ReactNode][]
          ).filter(([, value]) => value !== undefined && value !== ""),
    },
    {
      step: 7,
      rows: (
        [
          ["Credit", credit.name],
          ["Photographer", credit.photographer?.name],
          ["Date photographed", credit.photographed_on],
          ["Your label", credit.own_label],
          ["Confirmations", `${consentCount} of ${answers.correction ? 2 : 5}`],
        ] as [string, ReactNode][]
      ).filter(([, value]) => value !== undefined && value !== ""),
    },
  ];

  return (
    <>
      <div className="completeness" data-level={completeness.level}>
        <p className="completeness-level">
          Record completeness:{" "}
          <strong>{levelCopy[completeness.level][0]}</strong>.{" "}
          {levelCopy[completeness.level][1]}
        </p>
        <p className="completeness-counts">
          {completeness.required.done} of {completeness.required.total} required
          and {completeness.recommended.done} of{" "}
          {completeness.recommended.total} recommended answers. More answers
          make a better record; they are never required.
        </p>
        <meter
          min={0}
          max={completeness.recommended.total || 1}
          value={completeness.recommended.done}
          aria-label="Recommended answers given"
        />
      </div>

      {blocking.length > 0 ? (
        <div
          className="error-summary"
          tabIndex={-1}
          role="region"
          aria-labelledby="error-summary-title"
        >
          <h3 id="error-summary-title">
            {blocking.length === 1
              ? "1 thing needs fixing"
              : `${blocking.length} things need fixing`}
          </h3>
          <ul>
            {blocking.map((finding) => (
              <li key={findingKey(finding) + finding.message}>
                <FindingLink finding={finding} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <section
          className="review-warnings"
          aria-labelledby="review-warnings-title"
        >
          <h3 id="review-warnings-title">Please check</h3>
          <p className="form-field-hint">
            These are unusual, not wrong. Confirm each one, or change the
            answer. Your confirmations are included in the submission.
          </p>
          <ul>
            {warnings.map((finding) => (
              <Acknowledgement key={findingKey(finding)} finding={finding} />
            ))}
          </ul>
        </section>
      ) : null}

      {tips.length > 0 ? (
        <section className="review-tips" aria-labelledby="review-tips-title">
          <h3 id="review-tips-title">Good to know</h3>
          <ul>
            {tips.map((finding) => (
              <li key={findingKey(finding) + finding.message}>
                {finding.message}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="summary-cards">
        {cards.map((card) => (
          <SummaryCard
            key={card.step}
            step={card.step}
            title={
              answers.correction && card.step === 2
                ? "Correction"
                : answers.correction && card.step === 7
                  ? "Contact and terms"
                  : submissionSteps.find((entry) => entry.step === card.step)!
                      .title
            }
            rows={card.rows}
          />
        ))}
      </div>

      {mode === "hosted" ? (
        <SendPanel onDownload={onDownload} onNext={onNext} onNew={onNew} />
      ) : (
        <section className="package-panel" aria-labelledby="package-title">
          <h3 id="package-title">Save the submission</h3>
          <p>
            Online sending is paused. Save a package with your{" "}
            {answers.correction ? "correction" : "answers and photos"} on this
            device for later review.
          </p>
          {!evaluation.canSubmit ? (
            <p className="package-locked" id="package-locked">
              {blocking.length > 0
                ? "Fix the problems listed above first."
                : "Confirm each answer under “Please check” first."}
            </p>
          ) : null}
          <div className="form-actions">
            <button
              type="button"
              className="primary-button"
              disabled={!evaluation.canSubmit || saving}
              aria-describedby={
                !evaluation.canSubmit ? "package-locked" : undefined
              }
              onClick={async () => {
                setSaving(true);
                setProblem(null);
                try {
                  await onDownload();
                  setSaved(true);
                } catch (error) {
                  setProblem(
                    error instanceof Error
                      ? error.message
                      : "The package could not be saved.",
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Saving the package…" : "Save the package"}
            </button>
          </div>
          {problem ? (
            <p className="finding finding-block" role="alert">
              {problem}
            </p>
          ) : null}
          {saved ? (
            <div className="package-saved" role="status">
              <p>
                Saved <code>{draft.id}.zip</code>. The draft stays in this
                browser until you delete it.
              </p>
              <div className="form-actions">
                {!answers.correction ? (
                  <button type="button" onClick={onNext}>
                    Start the next specimen from this one
                  </button>
                ) : null}
                <button type="button" className="text-button" onClick={onNew}>
                  Start an empty submission
                </button>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </>
  );
}
