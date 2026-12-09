import type { RulesConfig } from "../config";
import { applicableFields } from "../fields";
import { resolveIdentification } from "../identification";
import { identificationRules } from "./identification";
import { measurementRules } from "./measurements";
import { photoRules } from "./photos";
import { recordRules } from "./record";
import type {
  Finding,
  RuleContext,
  RuleDefinition,
  RuleInput,
  RuleSubject,
  Severity,
} from "./types";
import type { Acknowledgement } from "../schema";

/**
 * The one rule registry (submission plan section 5.1). The browser, the
 * intake server and processing all call {@link evaluateSubmission}; the
 * server ignores whatever the browser reported and re-runs every rule.
 */
export const ruleRegistry: readonly RuleDefinition[] = [
  ...recordRules.filter((rule) => rule.id === "REQ-FIELD"),
  ...identificationRules,
  ...photoRules,
  ...measurementRules,
  ...recordRules.filter((rule) => rule.id !== "REQ-FIELD"),
];

const duplicates = ruleRegistry
  .map((rule) => rule.id)
  .filter((id, index, ids) => ids.indexOf(id) !== index);
if (duplicates.length > 0) {
  throw new Error(`Duplicate submission rule IDs: ${duplicates.join(", ")}`);
}

/**
 * Identifies the rules and thresholds a submission was checked with: a
 * 32-bit FNV-1a hash of every rule's ID, revision and severity plus the
 * thresholds file. Any change to either gives a new identifier, so no one
 * has to remember to bump a version (plan section 5.1, "Versioning").
 */
export function rulesetIdentifier(config: RulesConfig): string {
  const material = JSON.stringify({
    rules: ruleRegistry.map((rule) => [rule.id, rule.revision, rule.severity]),
    config: sortKeys(config),
  });
  let hash = 0x811c9dc5;
  for (let index = 0; index < material.length; index += 1) {
    hash ^= material.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `rules-${hash.toString(16).padStart(8, "0")}`;
}

export interface Evaluation {
  ruleset: string;
  findings: Finding[];
  blocking: Finding[];
  warnings: Finding[];
  tips: Finding[];
  /** Warnings without a matching acknowledgement. */
  unacknowledged: Finding[];
  /** Acknowledgements whose warning no longer fires; the form drops them. */
  staleAcknowledgements: Acknowledgement[];
  /** No blocking finding and every warning acknowledged. */
  canSubmit: boolean;
}

const severityOrder: Record<Severity, number> = { block: 0, warn: 1, tip: 2 };

export function findingKey(finding: { rule: string; field?: string }) {
  return `${finding.rule}|${finding.field ?? ""}`;
}

export function evaluateSubmission(
  input: RuleInput,
  context: RuleContext,
  acknowledgements: readonly Acknowledgement[] = [],
): Evaluation {
  const subject: RuleSubject = {
    ...input,
    context,
    identification: resolveIdentification(
      input.answers.identification?.taxon,
      context.taxa,
    ),
  };
  const fieldOrder = new Map(
    applicableFields({
      answers: input.answers,
      mode: input.mode,
      profile: subject.identification?.profile ?? null,
      contactEmail: input.contactEmail,
    }).map((field, index) => [field.id, index]),
  );
  const position = (field: string | undefined) => {
    if (field === undefined) return -1;
    for (const [id, index] of fieldOrder) {
      if (field === id || field.startsWith(`${id}.`)) return index;
    }
    return fieldOrder.size;
  };

  const findings = ruleRegistry
    .flatMap((rule) =>
      rule.check(subject).map((draft): Finding => ({
        rule: rule.id,
        severity: rule.severity,
        ...(draft.field === undefined ? {} : { field: draft.field }),
        message: draft.message,
        ...((draft.guide ?? rule.guide)
          ? { guide: draft.guide ?? rule.guide }
          : {}),
        ...(draft.fix ? { fix: draft.fix } : {}),
      })),
    )
    .map((finding, index) => ({ finding, index }))
    .sort(
      (left, right) =>
        severityOrder[left.finding.severity] -
          severityOrder[right.finding.severity] ||
        position(left.finding.field) - position(right.finding.field) ||
        left.index - right.index,
    )
    .map(({ finding }) => finding);

  const acknowledged = new Set(acknowledgements.map(findingKey));
  const warnings = findings.filter((finding) => finding.severity === "warn");
  const blocking = findings.filter((finding) => finding.severity === "block");
  const unacknowledged = warnings.filter(
    (finding) => !acknowledged.has(findingKey(finding)),
  );
  const firing = new Set(warnings.map(findingKey));

  return {
    ruleset: rulesetIdentifier(context.config),
    findings,
    blocking,
    warnings,
    tips: findings.filter((finding) => finding.severity === "tip"),
    unacknowledged,
    staleAcknowledgements: acknowledgements.filter(
      (acknowledgement) => !firing.has(findingKey(acknowledgement)),
    ),
    canSubmit: blocking.length === 0 && unacknowledged.length === 0,
  };
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}
