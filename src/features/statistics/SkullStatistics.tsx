import type { CSSProperties } from "react";

import { InfoHint } from "@/components/InfoHint";
import { getSkullReferences } from "@/data/statistics";
import {
  measurementDefinitions,
  type SpecimenRecord,
  type TaxonRecord,
} from "@/domain/content/types";
import {
  compareSpecimen,
  typicalRange,
  type ComparisonLane,
  type ComparisonRow,
  type SkullStatistics as Statistics,
  type TypicalRange,
} from "@/domain/statistics/compare";
import {
  groupLabel,
  headline,
  laneVerdict,
  standout,
} from "@/domain/statistics/describe";
import type {
  ReferenceGroup,
  ReferenceLicence,
  ReferenceSex,
  ReferenceSource,
} from "@/domain/statistics/types";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

import { SizeScatter } from "./SizeScatter";
import "./statistics.css";

/** Measurements shown before the rest is folded away. */
const openRows = 4;

const sexLabels: Record<ReferenceSex, string> = {
  male: "Male",
  female: "Female",
  mixed: "Both sexes",
};
const licenceLabels: Record<ReferenceLicence, string> = {
  "CC0-1.0": "CC0",
  "CC-BY-4.0": "CC BY 4.0",
  all_rights_reserved: "All rights reserved",
  not_stated: "Licence not stated",
};

const format = (value: number) =>
  new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);
const formatRange = (range: TypicalRange) =>
  `${format(range.low)}–${format(range.high)}`;

function position(value: number, domain: TypicalRange) {
  const share = (value - domain.low) / (domain.high - domain.low);
  return `${(Math.min(Math.max(share, 0), 1) * 100).toFixed(2)}%`;
}

export function SkullStatistics({
  taxon,
  specimen,
}: {
  taxon: TaxonRecord;
  specimen: SpecimenRecord;
}) {
  const result = compareSpecimen(taxon, specimen, getSkullReferences());
  return (
    <section
      className="spec-panel skull-statistics"
      id="statistics"
      aria-labelledby="statistics-title"
    >
      <h2 id="statistics-title">
        <ExhibitIcon name="scaleBar" />
        Skull statistics
        <InfoHint topic="Skull statistics">
          This skull next to published measurements of the same species. A
          typical range is the average plus or minus two standard deviations,
          which covers about 95 in 100 skulls.
        </InfoHint>
      </h2>
      {result.status === "ready" ? (
        <StatisticsBody
          statistics={result.statistics}
          specimenId={specimen.specimenId}
        />
      ) : (
        <p className="statistics-empty">
          {result.status === "identified_above_species"
            ? `This skull is identified only to ${taxon.rank}, so there is no single species to compare it with.`
            : "No suitable reference yet. No published skull measurements that match this collection’s definitions have been found for this species."}
        </p>
      )}
    </section>
  );
}

function StatisticsBody({
  statistics,
  specimenId,
}: {
  statistics: Statistics;
  specimenId: string;
}) {
  const { rows, scatter, sources, groups } = statistics;
  const summary = headline(rows);
  const unusual = standout(rows);
  const notes = [
    unusual,
    ageNote(statistics),
    measuringNote(statistics),
  ].filter((note) => note !== null);
  return (
    <div className="statistics-body">
      <div className="statistics-summary">
        <p className="statistics-headline">
          {summary ??
            "Too few reference skulls for a typical range. Each one found is shown as a dot."}
        </p>
        {notes.length > 0 && (
          <p className="statistics-note">{notes.join(" ")}</p>
        )}
        <Legend rows={rows} specimenId={specimenId} />
      </div>
      <div
        className={
          scatter ? "statistics-charts" : "statistics-charts is-single"
        }
      >
        {scatter && <SizeScatter plot={scatter} specimenId={specimenId} />}
        <div className="statistics-rows">
          {rows.slice(0, openRows).map((row) => (
            <MeasurementRow key={row.key} row={row} />
          ))}
          {rows.length > openRows && (
            <details className="statistics-more">
              <summary>
                {rows.length - openRows === 1
                  ? "Show 1 more measurement"
                  : `Show ${rows.length - openRows} more measurements`}
              </summary>
              {rows.slice(openRows).map((row) => (
                <MeasurementRow key={row.key} row={row} />
              ))}
            </details>
          )}
        </div>
      </div>
      <details className="statistics-data">
        <summary>All reference values and sources</summary>
        <ReferenceTable groups={groups} sources={sources} />
        <SourceList sources={sources} />
      </details>
    </div>
  );
}

/** Without a typical range, a different way of measuring decides the result. */
function measuringNote({ rows, groups }: Statistics) {
  if (rows.some((row) => row.lanes.length)) return null;
  return groups.every((group) => group.fit === "close")
    ? "These skulls may have been measured slightly differently, for example with the horny bill sheath in place, so a gap of a few millimetres means little."
    : null;
}

function ageNote({ ageComparison, ageClass, rows }: Statistics) {
  if (ageComparison === "young_against_adults")
    return `This is a ${ageClass} skull. No measurements of young skulls were found, so it is compared with older ones.`;
  if (ageComparison === "age_unknown" && rows.some((row) => row.lanes.length))
    return "Its age is not known, so it is compared with adults.";
  return null;
}

function Legend({
  rows,
  specimenId,
}: {
  rows: readonly ComparisonRow[];
  specimenId: string;
}) {
  const used = new Set(
    rows.flatMap((row) => [
      ...row.lanes.map((lane) => lane.group.sex),
      ...row.singles.map((single) => single.sex),
    ]),
  );
  return (
    <ul className="statistics-legend" aria-label="Legend">
      <li>
        <i className="legend-specimen" aria-hidden="true" />
        {specimenId}
      </li>
      {(["male", "female", "mixed"] as const)
        .filter((sex) => used.has(sex))
        .map((sex) => (
          <li key={sex}>
            <i className={`legend-dot is-${sex}`} aria-hidden="true" />
            {sex === "mixed" ? "Both sexes, or sex not known" : sexLabels[sex]}
          </li>
        ))}
    </ul>
  );
}

function singlesVerdict({ singles, value, unit }: ComparisonRow) {
  const count = singles.length;
  if (count === 1) return `${format(singles[0]!.value)} ${unit}`;
  const smaller = singles.filter((single) => single.value < value).length;
  const larger = singles.filter((single) => single.value > value).length;
  if (smaller === count) return `Larger than all ${count}`;
  if (larger === count) return `Smaller than all ${count}`;
  return `Larger than ${smaller} of ${count}`;
}

function MeasurementRow({ row }: { row: ComparisonRow }) {
  const count = row.singles.length;
  const [first] = row.singles;
  return (
    <section className="statistics-row" aria-label={row.label}>
      <h3>
        {row.label}
        <strong>
          {row.approximate && "≈ "}
          {row.value} {row.unit}
        </strong>
      </h3>
      <div
        className="statistics-lanes"
        style={{ "--at": position(row.value, row.domain) } as CSSProperties}
      >
        {row.lanes.map((lane) => (
          <Lane key={lane.group.groupId} lane={lane} domain={row.domain} />
        ))}
        {count > 0 && (
          <div className="statistics-lane">
            <span className="lane-label">
              {count === 1 ? "Single skull" : "Single skulls"}
              <small>
                {count > 1
                  ? `${count} from small collections`
                  : first?.region === "Not stated"
                    ? "Region not stated"
                    : first?.region}
              </small>
            </span>
            <span className="lane-track" aria-hidden="true">
              {row.singles.map((single, index) => (
                <i
                  key={index}
                  className={`lane-dot is-${single.sex}`}
                  style={{ left: position(single.value, row.domain) }}
                  title={`${format(single.value)} ${row.unit} · ${sexLabels[single.sex]} · ${single.region}`}
                />
              ))}
            </span>
            <span className="lane-verdict">{singlesVerdict(row)}</span>
          </div>
        )}
      </div>
    </section>
  );
}

function Lane({
  lane,
  domain,
}: {
  lane: ComparisonLane;
  domain: TypicalRange;
}) {
  const { group, range } = lane;
  const size =
    group.n === null
      ? "Number not stated"
      : `${group.n} skull${group.n === 1 ? "" : "s"}`;
  const from = position(range.low, domain);
  const to = position(range.high, domain);
  return (
    <div className="statistics-lane" data-matches={lane.matches}>
      <span className="lane-label">
        {groupLabel(group)}
        <small>
          {group.region} · {size}
          {group.ageGroup === "juvenile" && ` · ${group.ageLabel}`}
          {lane.smallSample && " (small sample)"}
        </small>
      </span>
      <span
        className="lane-track"
        title={`Typical ${formatRange(range)} ${group.unit}, average ${format(group.mean)} ${group.unit}`}
      >
        {group.min !== null && group.max !== null && (
          <i
            className="lane-extent"
            style={{
              left: position(group.min, domain),
              right: `calc(100% - ${position(group.max, domain)})`,
            }}
            aria-hidden="true"
          />
        )}
        <i
          className={`lane-range is-${group.sex}`}
          style={{ left: from, right: `calc(100% - ${to})` }}
          aria-hidden="true"
        />
        <i
          className="lane-mean"
          style={{ left: position(group.mean, domain) }}
          aria-hidden="true"
        />
        <span className="visually-hidden">
          Typical {formatRange(range)} {group.unit}, average{" "}
          {format(group.mean)} {group.unit}.
        </span>
      </span>
      <span className="lane-verdict">{laneVerdict(lane)}</span>
    </div>
  );
}

function sourceName(source: ReferenceSource) {
  const [first = source.authors] = source.authors.split(",");
  const several =
    source.kind !== "collection_page" && /[&]/.test(source.authors);
  return `${first}${several ? " et al." : ""}${source.year ? ` ${source.year}` : ""}`;
}

function ReferenceTable({
  groups,
  sources,
}: {
  groups: readonly ReferenceGroup[];
  sources: readonly ReferenceSource[];
}) {
  const names = new Map(
    sources.map((source) => [source.referenceId, sourceName(source)]),
  );
  return (
    <div
      className="statistics-table"
      tabIndex={0}
      role="region"
      aria-label="All reference values"
    >
      <table>
        <thead>
          <tr>
            <th scope="col">Measurement</th>
            <th scope="col">Sex</th>
            <th scope="col">Age</th>
            <th scope="col">Region</th>
            <th scope="col">Skulls</th>
            <th scope="col">Average</th>
            <th scope="col">Typical range</th>
            <th scope="col">Smallest–largest</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => {
            const range = typicalRange(group);
            return (
              <tr key={group.groupId}>
                <th scope="row">
                  {measurementDefinitions[group.key].label}
                  {group.fit === "close" && <small> (close match)</small>}
                </th>
                <td>{sexLabels[group.sex]}</td>
                <td>{group.ageLabel}</td>
                <td>{group.region}</td>
                <td>{group.n ?? "Not stated"}</td>
                <td>
                  {format(group.mean)} {group.unit}
                </td>
                <td>{range ? formatRange(range) : "Too few"}</td>
                <td>
                  {group.min === null || group.max === null
                    ? "Not stated"
                    : `${format(group.min)}–${format(group.max)}`}
                </td>
                <td>
                  <a href={`#${group.referenceId}`}>
                    {names.get(group.referenceId)}
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SourceList({ sources }: { sources: readonly ReferenceSource[] }) {
  return (
    <ol className="statistics-sources" aria-label="Sources">
      {sources.map((source) => (
        <li key={source.referenceId} id={source.referenceId}>
          {source.authors.replace(/\.$/, "")}
          {source.authors.endsWith(".") && "."}
          {source.year && ` (${source.year})`}{" "}
          <a href={source.url} rel="noreferrer">
            {source.title}
          </a>
          . {source.container}.
          <small>
            {licenceLabels[source.licence]} · Read from {source.readFrom}
            {source.readingNotes && `. ${source.readingNotes}`}
          </small>
        </li>
      ))}
    </ol>
  );
}
