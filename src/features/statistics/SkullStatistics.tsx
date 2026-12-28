import Link from "next/link";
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
import { groupLabel, rankLabel } from "@/domain/statistics/describe";
import type {
  ReferenceLicence,
  ReferenceSource,
} from "@/domain/statistics/types";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

import { ChartTips } from "./ChartTips";
import {
  formatRange,
  formatShort,
  formatSkulls,
  formatValue,
  position,
  tip,
} from "./format";
import {
  ReferenceTable,
  type MeasurementScales,
  type ReferenceTableRow,
} from "./ReferenceTable";
import { SexLabel, sexNames } from "./SexLabel";
import { SizeScatter } from "./SizeScatter";
import "./statistics.css";

/** Measurements shown before the rest is folded away. */
const openRows = 4;
/** A bar narrower than this share of the axis moves its numbers outwards. */
const narrowBar = 0.28;

const licenceLabels: Record<ReferenceLicence, string> = {
  "CC0-1.0": "CC0",
  "CC-BY-4.0": "CC BY 4.0",
  "CC-BY-NC": "CC BY-NC",
  all_rights_reserved: "All rights reserved",
  not_stated: "Licence not stated",
};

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
          This skull next to published measurements of its species. A bar or
          oval holds about 95 in 100 reference skulls. A percentage marked ≈ is
          estimated from an average, not counted skull by skull.
        </InfoHint>
        <Link
          className="statistics-collection-link"
          href={`/statistics?skull=${specimen.specimenId}`}
        >
          Compare with the collection <span aria-hidden="true">→</span>
        </Link>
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
  const { rows, scatter, sources } = statistics;
  const note = comparisonNote(statistics);
  return (
    <div className="statistics-body">
      <Legend rows={rows} specimenId={specimenId} />
      {note && <p className="statistics-note">{note}</p>}
      <ChartTips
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
      </ChartTips>
      <details className="statistics-data">
        <summary>All reference values and sources</summary>
        <ReferenceTable {...tableData(statistics)} specimenId={specimenId} />
        <SourceList sources={sources} />
      </details>
    </div>
  );
}

/** What a visitor must know before reading the charts, or null. */
function comparisonNote({ ageComparison, ageClass, rows, groups }: Statistics) {
  if (!rows.some((row) => row.lanes.length))
    return groups.every((group) => group.fit === "close")
      ? "Too few reference skulls for a typical range. They may have been measured with the horny bill sheath on, which adds a few millimetres."
      : "Too few reference skulls for a typical range.";
  const adults = rows.some((row) =>
    row.lanes.some((lane) => lane.group.ageGroup === "adult"),
  );
  if (ageComparison === "young_against_adults")
    return `No measurements of young skulls were found, so this ${ageClass} skull is compared with ${adults ? "adults" : "skulls of unstated age"}.`;
  if (ageComparison === "age_unknown" && adults)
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
            <SexLabel sex={sex}>
              {sex === "mixed" ? "Both sexes, or sex not known" : sexNames[sex]}
            </SexLabel>
          </li>
        ))}
    </ul>
  );
}

function MeasurementRow({ row }: { row: ComparisonRow }) {
  const { singles, value, unit, domain } = row;
  const count = singles.length;
  const smaller = singles.filter((single) => single.value < value).length;
  return (
    <section className="statistics-row" aria-label={row.label}>
      <header>
        <h3>{row.label}</h3>
        <strong>
          <i className="legend-specimen" aria-hidden="true" />
          {row.approximate && "≈ "}
          {value} {unit}
        </strong>
        <span className="lane-rank" aria-hidden="true">
          Larger than
        </span>
      </header>
      <div
        className="statistics-lanes"
        style={{ "--at": position(value, domain) } as CSSProperties}
      >
        {row.lanes.map((lane) => (
          <Lane key={lane.group.groupId} lane={lane} domain={domain} />
        ))}
        {count > 0 && (
          <div className="statistics-lane">
            <span className="lane-label">
              {count === 1 ? "Single skull" : "Single skulls"}
              <small>
                {count > 1
                  ? `${count} from small collections`
                  : singles[0]!.region === "Not stated"
                    ? "Region not stated"
                    : singles[0]!.region}
              </small>
            </span>
            <span className="lane-track">
              {singles.map((single, index) => (
                <i
                  key={index}
                  className={`lane-dot is-${single.sex}`}
                  style={{ left: position(single.value, domain) }}
                  data-sex={single.sex}
                  data-tip={`${formatValue(single.value)} ${unit}\n${single.sex === "mixed" ? "Sex not known" : sexNames[single.sex]} · ${single.region === "Not stated" ? "Region not stated" : single.region}`}
                  aria-hidden="true"
                />
              ))}
              {count === 1 && (
                <span
                  className="lane-number is-low"
                  style={{ left: position(singles[0]!.value, domain) }}
                >
                  {formatShort(singles[0]!.value)}
                </span>
              )}
            </span>
            <span className="lane-rank">
              <span className="visually-hidden">Larger than </span>
              {smaller} of {count}
            </span>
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
  const from = position(range.low, domain);
  const to = position(range.high, domain);
  const rank = rankLabel(lane.rank, group.n);
  const whole = range.high >= 100;
  const narrow =
    (range.high - range.low) / (domain.high - domain.low) < narrowBar;
  return (
    <div className="statistics-lane">
      <span className="lane-label">
        <SexLabel sex={group.sex}>{groupLabel(group)}</SexLabel>
        <small>
          {group.region} · {formatSkulls(group.n)}
          {lane.smallSample && " (small sample)"}
        </small>
      </span>
      <span
        className="lane-track"
        data-narrow={narrow || undefined}
        data-sex={group.sex}
        data-tip={tip(groupLabel(group), {
          "Typical range": `${formatRange(range.low, range.high)} ${group.unit}`,
          Average: `${formatValue(group.mean)} ${group.unit}`,
          "Smallest–largest":
            group.min === null || group.max === null
              ? null
              : `${formatRange(group.min, group.max)} ${group.unit}`,
          Skulls: group.n === null ? "Not stated" : String(group.n),
          Age: group.ageLabel,
          Region: group.region,
        })}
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
        <span
          className="lane-number is-mean"
          style={{ left: position(group.mean, domain) }}
        >
          <span className="visually-hidden">Average </span>
          {whole ? Math.round(group.mean) : formatValue(group.mean)}
        </span>
        <span className="lane-number is-low" style={{ left: from }}>
          <span className="visually-hidden">, typical range </span>
          {formatShort(range.low, whole)}
        </span>
        <span className="lane-number is-high" style={{ left: to }}>
          <span className="visually-hidden"> to </span>
          {formatShort(range.high, whole)}
          <span className="visually-hidden"> {group.unit}</span>
        </span>
      </span>
      <span className="lane-rank">
        <span className="visually-hidden">Larger than </span>
        {rank}
      </span>
    </div>
  );
}

/** “Kahle et al. 2019”, “Lüps & Roper 1988” or a collection's own name. */
function sourceName({ authors, year }: ReferenceSource) {
  const surnames = [
    ...authors.matchAll(/(?:^|, | & )([^,&]+)(?=, \p{Lu}[.-])/gu),
  ].map((match) => match[1]);
  const name =
    surnames.length > 2
      ? `${surnames[0]} et al.`
      : surnames.length
        ? surnames.join(" & ")
        : authors.split(",")[0];
  return `${name}${year ? ` ${year}` : ""}`;
}

const ageOrder = { adult: 0, unspecified: 1, juvenile: 2 };
const sexOrder = { male: 0, female: 1, mixed: 2 };

/** Plain rows for the table, with the sexes of one sample side by side. */
function tableData({ rows, groups, sources }: Statistics): {
  rows: ReferenceTableRow[];
  scales: MeasurementScales;
} {
  const names = new Map(
    sources.map((source) => [source.referenceId, sourceName(source)]),
  );
  const order = rows.map((row) => row.key);
  const sorted = [...groups].sort(
    (a, b) =>
      order.indexOf(a.key) - order.indexOf(b.key) ||
      ageOrder[a.ageGroup] - ageOrder[b.ageGroup] ||
      a.referenceId.localeCompare(b.referenceId) ||
      a.region.localeCompare(b.region) ||
      a.ageLabel.localeCompare(b.ageLabel, "en", { numeric: true }) ||
      sexOrder[a.sex] - sexOrder[b.sex],
  );
  const tableRows = sorted.map((group): ReferenceTableRow => ({
    id: group.groupId,
    measurement: measurementDefinitions[group.key].label,
    unit: group.unit,
    closeMatch: group.fit === "close",
    sex: group.sex,
    sexUnknown:
      group.sex === "mixed" && group.basis === "skulls" && !typicalRange(group),
    age: group.ageLabel,
    region: group.region,
    source: names.get(group.referenceId)!,
    referenceId: group.referenceId,
    n: group.n,
    mean: group.mean,
    range: typicalRange(group),
    min: group.min,
    max: group.max,
  }));
  const scales = Object.fromEntries(
    rows.map((row) => {
      const drawn = tableRows
        .filter((entry) => entry.measurement === row.label)
        .flatMap(({ range, mean }) => [range?.low ?? mean, range?.high ?? mean])
        .concat(row.value);
      return [
        row.label,
        {
          low: Math.min(...drawn),
          high: Math.max(...drawn),
          value: row.value,
          unit: row.unit,
        },
      ];
    }),
  );
  return { rows: tableRows, scales };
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
