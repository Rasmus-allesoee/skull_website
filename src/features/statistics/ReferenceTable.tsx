"use client";

import { useState } from "react";

import type { ReferenceSex } from "@/domain/statistics/types";

import { formatRange, formatValue, position } from "./format";
import { SexLabel, sexNames } from "./SexLabel";

export interface ReferenceTableRow {
  id: string;
  measurement: string;
  unit: string;
  closeMatch: boolean;
  sex: ReferenceSex;
  /** Single skulls whose sex nobody recorded, rather than a mixed sample. */
  sexUnknown: boolean;
  age: string;
  region: string;
  source: string;
  referenceId: string;
  n: number | null;
  mean: number;
  range: { low: number; high: number } | null;
  min: number | null;
  max: number | null;
}

/** The axis and specimen value of one measurement. */
export type MeasurementScales = Record<
  string,
  { low: number; high: number; value: number; unit: string }
>;

const fields = ["measurement", "sex", "age", "region", "source"] as const;
type Field = (typeof fields)[number];
type Column = Field | "n" | "mean";
const fieldLabels: Record<Field, string> = {
  measurement: "Measurement",
  sex: "Sex",
  age: "Age",
  region: "Region",
  source: "Source",
};
const groupings = ["measurement", "region", "source"] as const;
type Grouping = (typeof groupings)[number];
const noFilters: Record<Field, string> = {
  measurement: "",
  sex: "",
  age: "",
  region: "",
  source: "",
};
const show = (field: Field, value: string) =>
  field !== "sex"
    ? value
    : value === "mixed"
      ? "Both or not known"
      : sexNames[value as ReferenceSex];

const inOrder = (rows: readonly ReferenceTableRow[], field: Field) => [
  ...new Set(rows.map((row) => row[field])),
];

export function ReferenceTable({
  rows,
  scales,
  specimenId,
}: {
  rows: readonly ReferenceTableRow[];
  scales: MeasurementScales;
  specimenId: string;
}) {
  const [filters, setFilters] = useState(noFilters);
  const [grouping, setGrouping] = useState<Grouping>("measurement");
  const [sort, setSort] = useState<{ column: Column; descending: boolean }>();

  const matches = (row: ReferenceTableRow, except?: Field) =>
    fields.every(
      (field) =>
        field === except || !filters[field] || row[field] === filters[field],
    );
  const visible = rows.filter((row) => matches(row));
  if (sort) {
    const { column, descending } = sort;
    visible.sort((a, b) => {
      const [first, second] = [a[column], b[column]];
      const order =
        typeof first === "string" && typeof second === "string"
          ? first.localeCompare(second, "en", { numeric: true })
          : Number(first ?? -1) - Number(second ?? -1);
      return descending ? -order : order;
    });
  }
  const groups = inOrder(visible, grouping).map((name) => ({
    name,
    rows: visible.filter((row) => row[grouping] === name),
  }));
  const columns = (
    ["measurement", "sex", "age", "region", "n", "mean"] as const
  ).filter((column) => column !== grouping);
  const filtered = fields.some((field) => filters[field]);

  const heading = (column: Column, label: string) => (
    <th
      key={column}
      scope="col"
      aria-sort={
        sort?.column !== column
          ? undefined
          : sort.descending
            ? "descending"
            : "ascending"
      }
    >
      <button
        type="button"
        onClick={() =>
          setSort(
            sort?.column !== column
              ? { column, descending: false }
              : sort.descending
                ? undefined
                : { column, descending: true },
          )
        }
      >
        {label}
        <span aria-hidden="true">
          {sort?.column !== column ? "↕" : sort.descending ? "↓" : "↑"}
        </span>
      </button>
    </th>
  );
  const labels: Record<Column, string> = {
    ...fieldLabels,
    n: "Skulls",
    mean: "Average",
  };

  return (
    <>
      <div className="reference-controls">
        {fields
          .filter((field) => inOrder(rows, field).length > 1)
          .map((field) => (
            <label key={field}>
              {fieldLabels[field]}
              <select
                value={filters[field]}
                onChange={(event) =>
                  setFilters({ ...filters, [field]: event.target.value })
                }
              >
                <option value="">All</option>
                {inOrder(
                  rows.filter((row) => matches(row, field)),
                  field,
                ).map((value) => (
                  <option key={value} value={value}>
                    {show(field, value)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        <label className="reference-grouping">
          Group by
          <select
            value={grouping}
            onChange={(event) => setGrouping(event.target.value as Grouping)}
          >
            {groupings.map((field) => (
              <option key={field} value={field}>
                {fieldLabels[field]}
              </option>
            ))}
          </select>
        </label>
        <p role="status">
          {visible.length === rows.length
            ? `${rows.length} rows`
            : `${visible.length} of ${rows.length} rows`}
        </p>
        {filtered && (
          <button type="button" onClick={() => setFilters(noFilters)}>
            Clear filters
          </button>
        )}
      </div>
      <div
        className="statistics-table"
        tabIndex={0}
        role="region"
        aria-label="All reference values"
      >
        <table>
          <thead>
            <tr>
              {columns.map((column) => heading(column, labels[column]))}
              <th scope="col">Typical range</th>
              <th scope="col">Smallest–largest</th>
              {grouping !== "source" && heading("source", labels.source)}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.name}>
              <tr className="reference-group">
                <th scope="rowgroup" colSpan={9}>
                  {group.name}
                  {grouping === "measurement" && scales[group.name] && (
                    <span className="reference-specimen">
                      <i className="legend-specimen" aria-hidden="true" />
                      {specimenId} {scales[group.name]!.value}{" "}
                      {scales[group.name]!.unit}
                    </span>
                  )}
                </th>
              </tr>
              {group.rows.map((row, index) => {
                const previous = group.rows[index - 1];
                // Sexes of one sample belong together.
                const paired =
                  previous !== undefined &&
                  (["measurement", "age", "region", "source"] as const).every(
                    (field) => previous[field] === row[field],
                  );
                const cells: Record<(typeof columns)[number], React.ReactNode> =
                  {
                    measurement: row.measurement,
                    sex: (
                      <SexLabel sex={row.sex}>
                        {row.sexUnknown ? "Not known" : sexNames[row.sex]}
                      </SexLabel>
                    ),
                    age: row.age,
                    region: row.region,
                    n: row.n ?? "Not stated",
                    mean: `${formatValue(row.mean)} ${row.unit}`,
                  };
                return (
                  <tr key={row.id} data-paired={paired || undefined}>
                    {columns.map((column) => (
                      <td key={column} data-column={column}>
                        {cells[column]}
                      </td>
                    ))}
                    <td data-column="range">
                      {row.range
                        ? formatRange(row.range.low, row.range.high)
                        : "Too few skulls"}
                      <RangeBar row={row} scale={scales[row.measurement]!} />
                    </td>
                    <td>
                      {row.min === null || row.max === null
                        ? "Not stated"
                        : row.min === row.max
                          ? "–"
                          : formatRange(row.min, row.max)}
                    </td>
                    {grouping !== "source" && (
                      <td>
                        <a href={`#${row.referenceId}`}>{row.source}</a>
                        {row.closeMatch && <small> (close match)</small>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
    </>
  );
}

/** The row's range on the measurement's shared axis, with the specimen. */
function RangeBar({
  row,
  scale,
}: {
  row: ReferenceTableRow;
  scale: MeasurementScales[string];
}) {
  return (
    <span className={`range-bar is-${row.sex}`} aria-hidden="true">
      {row.range && (
        <i
          className="lane-range"
          style={{
            left: position(row.range.low, scale),
            right: `calc(100% - ${position(row.range.high, scale)})`,
          }}
        />
      )}
      <i className="lane-mean" style={{ left: position(row.mean, scale) }} />
      <i
        className="range-bar-specimen"
        style={{ left: position(scale.value, scale) }}
      />
    </span>
  );
}
