import type { TypicalRange } from "@/domain/statistics/compare";

const exact = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

export const formatValue = (value: number) => exact.format(value);

/** A calculated limit beside a mark, in whole millimetres for large skulls. */
export const formatShort = (value: number, whole = value >= 100) =>
  value.toFixed(whole ? 0 : 1);

export const formatRange = (low: number, high: number) =>
  `${formatValue(low)}–${formatValue(high)}`;

/** Horizontal position of a value within an axis, as a CSS percentage. */
export function position(value: number, domain: TypicalRange) {
  const share = (value - domain.low) / (domain.high - domain.low);
  return `${(Math.min(Math.max(share, 0), 1) * 100).toFixed(2)}%`;
}

/**
 * Tooltip text for `ChartTips`: the title, then one “label, tab, value” line
 * per fact.
 */
export function tip(title: string, facts: Record<string, string | null> = {}) {
  return [
    title,
    ...Object.entries(facts).flatMap(([label, value]) =>
      value === null ? [] : `${label}\t${value}`,
    ),
  ].join("\n");
}

export const formatSkulls = (n: number | null) =>
  n === null ? "Number not stated" : `${n} skull${n === 1 ? "" : "s"}`;
