"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { InfoHint } from "@/components/InfoHint";
import { SubjectImage } from "@/components/SubjectImage";
import type {
  StatisticsSkull,
  VisitorSpecies,
} from "@/data/collectionStatistics";
import {
  countedSex,
  isOutstanding,
  measureIds,
  standingMeasures,
  typicalBars,
  type Against,
  type MeasureId,
  type Standing,
} from "@/domain/statistics/collection";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

import { formatShort, formatValue, position, tip } from "../format";
import { sexIcons } from "../SexLabel";
import {
  ratioOf,
  relativeMass,
  sortLabels,
  type StatisticsSort,
  type StatisticsState,
  type Trends,
  usualMass,
} from "./collectionState";
import {
  describeAge,
  formatRelative,
  formatUsualMass,
  standingFacts,
  weightFacts,
} from "./describeSkull";
import { MeasureIcon } from "./MeasureIcon";
import { largestValue, type VisitorSkull } from "./visitorSkull";

const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;

/** Slides rows to their new place when the order changes. */
function useRowMotion(order: string) {
  const body = useRef<HTMLTableSectionElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const rows = body.current!.querySelectorAll<HTMLElement>("tr[data-skull]");
    const before = tops.current;
    const after = new Map<string, number>();
    const animate = before.size > 0 && !reducedMotion();
    for (const row of rows) {
      const id = row.dataset.skull!;
      const top = row.offsetTop;
      after.set(id, top);
      const from = before.get(id);
      if (!animate || !row.animate || from === top) continue;
      row.animate(
        from === undefined
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { transform: `translateY(${from - top}px)` },
              { transform: "none" },
            ],
        { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" },
      );
    }
    tops.current = after;
  }, [order]);
  return body;
}

interface TableProps {
  skulls: readonly StatisticsSkull[];
  state: StatisticsState;
  trends: Trends;
  active: string | null;
  onActivate: (id: string | null) => void;
  onSort: (sort: StatisticsSort) => void;
  onMeasure: (measure: MeasureId) => void;
}

/** All measurements of every skull against its species, one track per cell. */
export function StandingTable({
  visitor,
  species,
  onVisitor,
  ...props
}: TableProps & {
  visitor: VisitorSkull | null;
  species: readonly VisitorSpecies[];
  onVisitor: (visitor: VisitorSkull | null) => void;
}) {
  const { skulls, state, onMeasure } = props;
  const { measure, against } = state;
  const body = useRowMotion(skulls.map(({ id }) => id).join());
  return (
    <table className="skull-table is-standing">
      <caption className="visually-hidden">
        Each skull against published measurements of its species
      </caption>
      <thead>
        <tr>
          <th scope="col">Skull</th>
          {measureIds.map((id) => (
            <th
              key={id}
              scope="col"
              data-column={id}
              data-active={id === measure || undefined}
            >
              <button
                type="button"
                aria-pressed={id === measure}
                data-tip={tip(
                  `${standingMeasures[id].label}\n${standingMeasures[id].span}`,
                )}
                onClick={() => onMeasure(id)}
              >
                <MeasureIcon measure={id} />
                {standingMeasures[id].label}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody ref={body}>
        {visitor && (
          <VisitorRow
            visitor={visitor}
            species={species}
            measure={measure}
            against={against}
            onVisitor={onVisitor}
          />
        )}
        {skulls.map((skull) => (
          <SkullRow key={skull.id} skull={skull} {...props}>
            {measureIds.map((id) => (
              <td
                key={id}
                data-column={id}
                data-active={id === measure || undefined}
              >
                <StandingCell
                  standing={skull.standings[id]}
                  measure={id}
                  against={against}
                  title={`${skull.name} · ${skull.id}`}
                />
              </td>
            ))}
          </SkullRow>
        ))}
      </tbody>
    </table>
  );
}

function VisitorRow({
  visitor,
  species,
  measure,
  against,
  onVisitor,
}: {
  visitor: VisitorSkull;
  species: readonly VisitorSpecies[];
  measure: MeasureId;
  against: Against;
  onVisitor: (visitor: VisitorSkull | null) => void;
}) {
  const chosen = species.find(({ taxonId }) => taxonId === visitor.taxonId)!;
  return (
    <tr className="visitor-row">
      <th scope="row">
        <span className="visitor-heading">
          Your own skull
          <button
            type="button"
            aria-label="Remove your own skull"
            title="Remove"
            onClick={() => onVisitor(null)}
          >
            ×
          </button>
        </span>
        <select
          aria-label="Species of your skull"
          value={visitor.taxonId}
          onChange={(event) =>
            onVisitor({ ...visitor, taxonId: event.target.value })
          }
        >
          {species.map(({ taxonId, name }) => (
            <option key={taxonId} value={taxonId}>
              {name}
            </option>
          ))}
        </select>
      </th>
      {measureIds.map((id) => {
        const reference = chosen.measures[id];
        const label = standingMeasures[id].label;
        return (
          <td
            key={id}
            data-column={id}
            data-active={id === measure || undefined}
          >
            {reference ? (
              <>
                <label className="visitor-input">
                  <input
                    aria-label={`${label} of your skull in millimetres`}
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max={largestValue}
                    step="any"
                    placeholder={formatShort(
                      reference.groups.reduce(
                        (sum, { mean }) => sum + mean,
                        0,
                      ) / reference.groups.length,
                    )}
                    value={visitor.values[id] ?? ""}
                    onChange={(event) =>
                      onVisitor({
                        ...visitor,
                        values: {
                          ...visitor.values,
                          [id]: event.target.value,
                        },
                      })
                    }
                  />
                  mm
                </label>
                <StandingCell
                  standing={visitor.standings[id]}
                  measure={id}
                  against={against}
                  title={`Your ${chosen.name.toLowerCase()}`}
                  rankOnly
                />
              </>
            ) : (
              <Missing reason="No reference skulls" />
            )}
          </td>
        );
      })}
    </tr>
  );
}

function SkullRow({
  skull,
  active,
  onActivate,
  state,
  children,
}: Pick<TableProps, "active" | "onActivate" | "state"> & {
  skull: StatisticsSkull;
  children: ReactNode;
}) {
  const sex = skull.sex === "male" || skull.sex === "female" ? skull.sex : null;
  return (
    <tr
      data-skull={skull.id}
      data-current={active === skull.id || undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") onActivate(skull.id);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") onActivate(null);
      }}
    >
      <th scope="row">
        <a
          href={
            state.view === "species" ? `${skull.href}#statistics` : skull.href
          }
        >
          <span className="row-photo">
            <SubjectImage asset={skull.photos.lateral} sizes="80px" />
          </span>
          <span>
            <b>{skull.name}</b>
            <small>
              {skull.id}
              {sex && (
                <span className={`row-sex is-${sex}`}>
                  <ExhibitIcon name={sexIcons[sex]} />
                </span>
              )}
              <span className="visually-hidden">, {describeAge(skull)}</span>
              {skull.young && <span aria-hidden="true">Young</span>}
            </small>
          </span>
        </a>
      </th>
      {children}
    </tr>
  );
}

function Missing({ reason }: { reason: string }) {
  return (
    <span className="cell-missing" data-tip={reason}>
      <span aria-hidden="true">–</span>
      <span className="visually-hidden">{reason}</span>
    </span>
  );
}

const countedWords = {
  male: "males",
  female: "females",
  mixed: "both sexes",
} as const;

/** The specimen page's bars in small: one per sex, with this skull across. */
function StandingCell({
  standing,
  measure,
  against,
  title,
  rankOnly = false,
}: {
  standing: Standing | undefined;
  measure: MeasureId;
  against: Against;
  title: string;
  rankOnly?: boolean;
}) {
  if (!standing) return rankOnly ? null : <Missing reason="Not compared" />;
  const { value } = standing;
  const bars = typicalBars(standing);
  const sex = countedSex(standing, against);
  const low = Math.min(value, ...bars.map((bar) => bar.low));
  const high = Math.max(value, ...bars.map((bar) => bar.high));
  // Room for the diamond at both ends.
  const margin = (high - low) * 0.06;
  const domain = { low: low - margin, high: high + margin };
  return (
    <span
      className="cell-standing"
      data-unusual={isOutstanding(standing, against) || undefined}
      data-tip={tip(title, standingFacts(standing, measure))}
    >
      <span className="cell-numbers">
        {!rankOnly && <span>{formatValue(value)} mm</span>}
        <b>
          <span className={`cell-sex is-${sex}`}>
            <ExhibitIcon name={sexIcons[sex]} />
          </span>
          <span className="visually-hidden">larger than </span>
          {standing.positions[against].rank}
          <span className="visually-hidden">
            , compared with {countedWords[sex]}
          </span>
        </b>
      </span>
      <span className="cell-track" aria-hidden="true">
        {bars.map((bar) => (
          <i
            key={bar.sex}
            className={`cell-range is-${bar.sex}`}
            style={{
              marginLeft: position(bar.low, domain),
              marginRight: `calc(100% - ${position(bar.high, domain)})`,
            }}
          />
        ))}
        <i className="cell-skull" style={{ left: position(value, domain) }} />
      </span>
    </span>
  );
}

const recordedColumns = ["length", "width", "mass", "trend", "ratio"] as const;

/** Columns whose name alone does not say what they show. */
const columnHints: Partial<Record<StatisticsSort, ReactNode>> = {
  width: (
    <p>
      The widest point across the cheekbones. Birds have no wide cheekbones, so
      theirs is the widest point of the braincase.
    </p>
  ),
  trend: (
    <>
      <p>
        How much heavier or lighter a skull is than usual for its length. Birds
        are compared only with birds, and mammals only with mammals.
      </p>
      <p>
        The usual weight comes from this collection’s own skulls. It is the
        dashed line in the Weight picture.
      </p>
    </>
  ),
  ratio: (
    <p>How broad the skull is: 50% means it is half as wide as it is long.</p>
  ),
};

/** The collection's own records behind the other three pictures. */
export function RecordedTable(props: TableProps) {
  const { skulls, state, trends, onSort } = props;
  const body = useRowMotion(skulls.map(({ id }) => id).join());
  const largest = (values: (number | null)[]) =>
    Math.max(1, ...values.map((value) => value ?? 0));
  const longest = largest(skulls.map(({ length }) => length));
  const heaviest = largest(skulls.map(({ mass }) => mass));
  const bar = (value: number | null, whole: number, unit: string) =>
    value === null ? (
      <Missing reason="Not recorded" />
    ) : (
      <span className="cell-bar">
        <span>
          {formatValue(value)} {unit}
        </span>
        <i style={{ width: `${Math.max(0.8, (value / whole) * 100)}%` }} />
      </span>
    );
  return (
    <table className="skull-table is-recorded">
      <caption className="visually-hidden">
        Recorded size and weight of each skull
      </caption>
      <thead>
        <tr>
          <th scope="col">Skull</th>
          {recordedColumns.map((id) => (
            <th
              key={id}
              scope="col"
              data-column={id}
              data-active={state.sort === id || undefined}
              aria-sort={
                state.sort === id
                  ? state.reversed
                    ? "ascending"
                    : "descending"
                  : undefined
              }
            >
              <span className="column-head">
                <button type="button" onClick={() => onSort(id)}>
                  {sortLabels[id]}
                  <span aria-hidden="true">
                    {state.sort === id ? (state.reversed ? "↑" : "↓") : "↕"}
                  </span>
                </button>
                {columnHints[id] && (
                  <InfoHint topic={sortLabels[id].toLowerCase()}>
                    {columnHints[id]}
                  </InfoHint>
                )}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody ref={body}>
        {skulls.map((skull) => {
          const relative = relativeMass(skull, trends);
          const usual = usualMass(skull, trends);
          const ratio = ratioOf(skull);
          const cells: Record<(typeof recordedColumns)[number], ReactNode> = {
            length: bar(skull.length, longest, "mm"),
            width: bar(skull.width, longest, "mm"),
            mass: bar(skull.mass, heaviest, "g"),
            trend:
              relative === null || usual === null ? (
                <Missing reason="Not recorded" />
              ) : (
                <span
                  className="cell-relative"
                  data-tip={tip(`${skull.name} · ${skull.id}`, {
                    Weight: `${formatValue(skull.mass!)} g`,
                    ...weightFacts(skull, trends),
                  })}
                >
                  <span className="cell-numbers">
                    <b>{formatRelative(relative)}</b>
                    <span>
                      {skull.classSlug} usually {formatUsualMass(usual)}
                    </span>
                  </span>
                  <span aria-hidden="true">
                    <i
                      style={
                        relative >= 1
                          ? {
                              left: "50%",
                              width: `${Math.min(50, (relative - 1) * 80)}%`,
                            }
                          : {
                              right: "50%",
                              width: `${Math.min(50, (1 - relative) * 80)}%`,
                            }
                      }
                    />
                  </span>
                </span>
              ),
            ratio:
              ratio === null ? (
                <Missing reason="Not recorded" />
              ) : (
                bar(Math.round(ratio * 100), 100, "%")
              ),
          };
          return (
            <SkullRow key={skull.id} skull={skull} {...props}>
              {recordedColumns.map((id) => (
                <td
                  key={id}
                  data-column={id}
                  data-active={state.sort === id || undefined}
                >
                  {cells[id]}
                </td>
              ))}
            </SkullRow>
          );
        })}
      </tbody>
    </table>
  );
}
