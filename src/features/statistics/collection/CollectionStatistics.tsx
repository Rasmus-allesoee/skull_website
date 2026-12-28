"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { InfoHint } from "@/components/InfoHint";
import type {
  CollectionStatistics as Data,
  StatisticsSkull,
} from "@/data/collectionStatistics";
import type { TaxonomyNode } from "@/domain/catalog/queries";
import {
  againstChoices,
  isOutstanding,
  measureIds,
  standingMeasures,
} from "@/domain/statistics/collection";
import {
  ResetControlIcon,
  SortDirectionControlIcon,
} from "@/features/catalog/CatalogControlIcons";
import { ClassPresets } from "@/features/catalog/CatalogDisplay";
import { CatalogFilters } from "@/features/catalog/CatalogFilters";
import { CatalogStateChips } from "@/features/catalog/CatalogStateChips";
import {
  buildFacetOptions,
  clearedFeatureFilters,
  featureFilterChips,
  measurementBounds,
  specimenMatchesFilters,
} from "@/features/catalog/catalogFacets";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

import { ChartTips } from "../ChartTips";
import { formatValue, tip } from "../format";
import { sexIcons } from "../SexLabel";
import {
  defaultStatisticsState,
  isShown,
  matchesScope,
  matchesState,
  parseStatisticsState,
  ratioOf,
  serializeStatisticsState,
  sortLabels,
  sortSkulls,
  statisticsViews,
  viewSorts,
  withView,
  type StatisticsSort,
  type StatisticsState,
  type StatisticsView,
} from "./collectionState";
import { MeasureIcon } from "./MeasureIcon";
import { SkullStage } from "./SkullStage";
import { RecordedTable, StandingTable } from "./SkullTable";
import { compareVisitor, visitorId, visitorOnStage } from "./visitorSkull";
import type { VisitorInput } from "./visitorSkull";

const viewLabels: Record<StatisticsView, string> = {
  species: "For its species",
  size: "True size",
  weight: "Weight",
  shape: "Shape",
};

const viewIcons: Record<StatisticsView, ReactNode> = {
  species: (
    <svg viewBox="0 0 24 24" className="view-icon" aria-hidden="true">
      <path d="M2 20h20M2 18c6 0 5.5-13 10-13s4 13 10 13M12 5v13" />
    </svg>
  ),
  size: <ExhibitIcon name="ruler" />,
  weight: <ExhibitIcon name="comparison" />,
  shape: (
    <svg viewBox="0 0 24 24" className="view-icon" aria-hidden="true">
      <path d="M6 3c1.8 0 2.5 4 2.5 9S7.8 21 6 21s-2.5-4-2.5-9S4.2 3 6 3zM16.5 3c3 0 4.8 4 4.8 9s-1.8 9-4.8 9-4.8-4-4.8-9 1.8-9 4.8-9z" />
    </svg>
  ),
};

const viewHints: Record<StatisticsView, ReactNode> = {
  species:
    "The curve is the spread of published skulls of the same species. Each skull stands where its own measurement falls. Where the sex is not known, males and females count equally. Young skulls without references of their own age are compared with adults and shown faded. Skulls beyond the picture stand at its edge.",
  size: "Every photograph is drawn at the same scale, from the shortest skull to the longest.",
  weight:
    "Each line is fitted to this collection’s own skulls of one class, without the young ones. Weight rises with about the cube of length, so a skull twice as long weighs about eight times as much. Birds’ skulls are far lighter, so they have their own line.",
  shape:
    "Every skull is seen from above and drawn equally long, from the most slender to the broadest. The percentage is width divided by length. Width is the greatest skull width, or cranium width for birds.",
};

const typicalLabels = [
  ["male", "Typical males"],
  ["female", "Typical females"],
  ["mixed", "Sexes not separated"],
] as const;

const againstLabels = {
  own: "Its own sex",
  male: "Males",
  female: "Females",
} as const;

/** “36–230 mm”, or null without values. */
function span(values: readonly (number | null)[], unit: string) {
  const known = values.filter((value) => value !== null);
  if (!known.length) return null;
  const low = formatValue(Math.min(...known));
  const high = formatValue(Math.max(...known));
  return low === high ? `${low}${unit}` : `${low}–${high}${unit}`;
}

export function CollectionStatistics({
  data,
  classNodes,
}: {
  data: Data;
  classNodes: TaxonomyNode[];
}) {
  const { skulls, classes, species } = data;
  const [state, setState] = useState(defaultStatisticsState);
  const [hovered, setHovered] = useState<string | null>(null);
  const [visitorInput, setVisitorInput] = useState<VisitorInput | null>(null);
  /** The views from above load when the shape picture is about to open. */
  const [dorsal, setDorsal] = useState(false);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const table = useRef<HTMLElement>(null);
  const searchId = useId();
  const { view, measure, against } = state;

  useEffect(() => {
    const restore = () =>
      setState(parseStatisticsState(window.location.search));
    const start = window.setTimeout(restore, 0);
    window.addEventListener("popstate", restore);
    return () => {
      window.clearTimeout(start);
      window.removeEventListener("popstate", restore);
    };
  }, []);

  const commit = useCallback(
    (next: StatisticsState, history: "push" | "replace" = "replace") => {
      setState(next);
      const url = new URL(window.location.href);
      url.search = serializeStatisticsState(next);
      window.history[history === "push" ? "pushState" : "replaceState"](
        null,
        "",
        url,
      );
    },
    [],
  );

  const trends = useMemo(
    () => Object.fromEntries(classes.map(({ slug, trend }) => [slug, trend])),
    [classes],
  );
  const inScope = useMemo(
    () => skulls.filter((skull) => matchesScope(skull, state)),
    [skulls, state],
  );
  const matching = useMemo(
    () => skulls.filter((skull) => matchesState(skull, state)),
    [skulls, state],
  );
  const options = useMemo(
    () =>
      buildFacetOptions(skulls, (facet) =>
        inScope.filter((skull) =>
          specimenMatchesFilters(skull, { ...state, [facet]: [] }),
        ),
      ),
    [skulls, inScope, state],
  );
  const bounds = useMemo(() => measurementBounds(skulls), [skulls]);

  const visitor = useMemo(
    () => visitorInput && compareVisitor(visitorInput, species),
    [visitorInput, species],
  );
  const onStage = useMemo(() => {
    const own = visitor && visitorOnStage(visitor, species, skulls);
    return own ? [...skulls, own] : skulls;
  }, [visitor, species, skulls]);
  const visible = useMemo(
    () => new Set([visitorId, ...matching.map(({ id }) => id)]),
    [matching],
  );
  const active = hovered ?? state.skull;

  const compared = matching.filter((skull) => !skull.uncompared);
  const uncompared = matching.filter((skull) => skull.uncompared);
  const rows = sortSkulls(
    view === "species" ? compared : matching,
    state,
    trends,
  );
  const placed = matching.filter((skull) => isShown(skull, { view, measure }));
  const count = `${matching.length} ${matching.length === 1 ? "skull" : "skulls"}`;

  const measured = matching.flatMap((skull) => {
    const standing = skull.standings[measure];
    return standing && !standing.againstAdults ? [standing] : [];
  });
  const unusual = measured.filter((standing) =>
    isOutstanding(standing, against),
  ).length;
  const facts: Record<StatisticsView, string | null> = {
    species: `${unusual} of ${measured.length} unusual`,
    size: span(
      matching.map(({ length }) => length),
      " mm",
    ),
    weight: span(
      matching.map(({ mass }) => mass),
      " g",
    ),
    shape: span(
      matching.map((skull) => {
        const ratio = ratioOf(skull);
        return ratio && Math.round(ratio * 100);
      }),
      "% as wide as long",
    ),
  };

  const chips = featureFilterChips(state, (filters) =>
    commit({ ...state, ...filters }),
  );
  const pinned = skulls.find(({ id }) => id === state.skull);
  if (pinned)
    chips.unshift({
      key: "skull",
      label: `${pinned.name} ${pinned.id}`,
      clear: () => commit({ ...state, skull: null }),
    });
  const sortBy = (sort: StatisticsSort) =>
    commit({
      ...state,
      sort,
      reversed: state.sort === sort ? !state.reversed : false,
    });
  const tableProps = {
    skulls: rows,
    state,
    trends,
    active,
    onActivate: setHovered,
    onSort: sortBy,
    onMeasure: (id: typeof measure) => commit({ ...state, measure: id }),
  };

  return (
    <>
      <header className="statistics-header">
        <h1>Skull statistics</h1>
        <label className="statistics-search" htmlFor={searchId}>
          <span className="visually-hidden">Find a skull by name or ID</span>
          <ExhibitIcon name="search" />
          <input
            id={searchId}
            type="search"
            value={state.query}
            autoComplete="off"
            spellCheck="false"
            placeholder="Find a skull…"
            onChange={(event) =>
              commit({ ...state, query: event.target.value.slice(0, 120) })
            }
          />
        </label>
        <ClassPresets
          entries={classNodes.map((node) => ({ node }))}
          selected={state.classSlug}
          change={(classSlug) => commit({ ...state, classSlug })}
        />
        <CatalogFilters
          filters={state}
          options={options}
          bounds={bounds}
          resultLabel={count}
          notes={
            <p>
              Filters read each physical skull’s own record and apply to the
              picture and the table. The numbers count skulls that also match
              your other choices.
            </p>
          }
          triggerRef={filterTrigger}
          onChange={(filters, history) =>
            commit({ ...state, ...filters }, history)
          }
        />
        <span className="visually-hidden" role="status">
          {count}
        </span>
        {chips.length > 0 && (
          <div className="statistics-chips">
            <CatalogStateChips chips={chips} />
            <button
              type="button"
              className="catalog-clear-all catalog-icon-button"
              onClick={() =>
                commit({ ...state, ...clearedFeatureFilters, skull: null })
              }
            >
              <ResetControlIcon />
              Clear all
            </button>
          </div>
        )}
      </header>

      <ChartTips className="statistics-exhibit">
        <section className="stage-panel" aria-label="Skulls in a picture">
          <div className="view-tabs" role="group" aria-label="Question">
            {statisticsViews.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onPointerEnter={() => {
                  if (id === "shape") setDorsal(true);
                }}
                onClick={() => {
                  if (id === "shape") setDorsal(true);
                  setHovered(null);
                  commit(withView(state, id), "push");
                }}
              >
                {viewIcons[id]}
                <span>
                  <b>{viewLabels[id]}</b>
                  <small>{facts[id]}</small>
                </span>
              </button>
            ))}
          </div>
          <div className="stage-body">
            <div className="stage-controls" data-view={view}>
              {view === "species" && (
                <>
                  <div
                    className="measure-choices"
                    role="group"
                    aria-label="Measurement"
                  >
                    {measureIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={measure === id}
                        data-tip={tip(
                          `${standingMeasures[id].label}\n${standingMeasures[id].span}`,
                        )}
                        onClick={() => commit({ ...state, measure: id })}
                      >
                        <MeasureIcon measure={id} />
                        {standingMeasures[id].label}
                      </button>
                    ))}
                  </div>
                  <div
                    className="against-choices"
                    role="group"
                    aria-label="Compare with"
                  >
                    {againstChoices.map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={id === "own" ? undefined : `is-${id}`}
                        aria-pressed={against === id}
                        aria-label={`Compare with ${againstLabels[id].toLowerCase()}`}
                        title={`Compare with ${againstLabels[id].toLowerCase()}`}
                        onClick={() => commit({ ...state, against: id })}
                      >
                        <ExhibitIcon name={id === "own" ? "sex" : id} />
                      </button>
                    ))}
                  </div>
                </>
              )}
              <InfoHint topic={`the picture “${viewLabels[view]}”`}>
                {viewHints[view]}
              </InfoHint>
            </div>
            <SkullStage
              skulls={onStage}
              visible={visible}
              state={state}
              trends={trends}
              active={active}
              dorsal={dorsal || view === "shape"}
              onActivate={setHovered}
            />
          </div>
        </section>

        <section
          ref={table}
          className="skull-list"
          aria-labelledby={`${searchId}-list`}
        >
          <header>
            <h2 id={`${searchId}-list`}>
              {view === "species"
                ? "All measurements at once"
                : "Size and weight"}
            </h2>
            {view === "species" && (
              <ul className="list-legend" aria-label="Legend">
                <li>
                  <i className="legend-specimen" aria-hidden="true" />
                  This skull
                </li>
                {typicalLabels.map(([sex, label]) => (
                  <li key={sex} className={`is-${sex}`}>
                    <i className="legend-bar" aria-hidden="true" />
                    <span className="cell-sex">
                      <ExhibitIcon name={sexIcons[sex]} />
                    </span>
                    {label}
                  </li>
                ))}
                <li className="is-male">
                  <span className="cell-sex">
                    <ExhibitIcon name="male" />
                  </span>
                  <b>90%</b> Larger than 90% of males
                  <InfoHint topic="the bars and percentages">
                    <p>
                      Each bar holds about 95 in 100 published skulls. Some
                      papers do not separate the sexes, so those skulls share
                      one grey bar.
                    </p>
                    <p>
                      The percentage counts the skull’s own sex. Where that is
                      not known, both sexes count equally. The buttons above the
                      picture switch it to males or females. The sign ≈ marks an
                      estimate from a printed average and spread.
                    </p>
                  </InfoHint>
                </li>
              </ul>
            )}
            <div className="list-actions">
              {view === "species" && !visitor && species.length > 0 && (
                <button
                  type="button"
                  className="add-own-skull"
                  onClick={() => {
                    setVisitorInput({
                      taxonId: (
                        species.find(({ name }) => name === "Red fox") ??
                        species[0]!
                      ).taxonId,
                      values: {},
                    });
                    requestAnimationFrame(() =>
                      table.current
                        ?.querySelector<HTMLElement>(".visitor-row select")
                        ?.focus(),
                    );
                  }}
                >
                  <span aria-hidden="true">+</span> Add your own skull
                </button>
              )}
              <label className="list-sort">
                <span className="visually-hidden">Sort by</span>
                <select
                  value={state.sort}
                  onChange={(event) =>
                    commit({
                      ...state,
                      sort: event.target.value as StatisticsSort,
                      reversed: false,
                    })
                  }
                >
                  {viewSorts[view].map((sort) => (
                    <option key={sort} value={sort}>
                      {sortLabels[sort]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="list-direction"
                aria-label="Reverse the order"
                aria-pressed={state.reversed}
                title="Reverse the order"
                onClick={() => commit({ ...state, reversed: !state.reversed })}
              >
                <SortDirectionControlIcon
                  direction={
                    (state.sort === "name") === state.reversed
                      ? "descending"
                      : "ascending"
                  }
                />
              </button>
            </div>
          </header>
          {rows.length === 0 && !visitor ? (
            <p className="list-empty">
              {uncompared.length
                ? "None of these skulls has reference measurements."
                : "No skull matches these filters."}{" "}
              <button
                type="button"
                onClick={() =>
                  commit({
                    ...state,
                    ...clearedFeatureFilters,
                    query: "",
                    classSlug: null,
                  })
                }
              >
                Show all skulls
              </button>
            </p>
          ) : view === "species" ? (
            <StandingTable
              {...tableProps}
              visitor={visitor}
              species={species}
              onVisitor={setVisitorInput}
            />
          ) : (
            <RecordedTable {...tableProps} />
          )}
          {view === "species" && uncompared.length > 0 && (
            <Uncompared skulls={uncompared} />
          )}
          <p className="list-sources">
            {view === "species"
              ? `Compared with about ${formatValue(Math.round(data.referenceSkulls / 100) * 100)} skulls from ${data.sources} published sources, listed on each specimen page.`
              : `${placed.length} of ${matching.length} skulls are in the picture.`}
          </p>
        </section>
      </ChartTips>
    </>
  );
}

const uncomparedReasons = {
  few_references: "Too few reference skulls",
  identified_above_species: "Identified only to genus or family",
} as const;

/** Skulls without a typical range, so that none goes missing unnoticed. */
function Uncompared({ skulls }: { skulls: readonly StatisticsSkull[] }) {
  return (
    <dl className="list-uncompared">
      {(["few_references", "identified_above_species"] as const).map(
        (reason) => {
          const own = skulls.filter((skull) => skull.uncompared === reason);
          return own.length ? (
            <div key={reason}>
              <dt>{uncomparedReasons[reason]}</dt>
              <dd>
                {own.map((skull) => (
                  <a key={skull.id} href={skull.href}>
                    {skull.name}
                  </a>
                ))}
              </dd>
            </div>
          ) : null;
        },
      )}
    </dl>
  );
}
