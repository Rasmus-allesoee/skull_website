"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { ModelCatalogCard, type ModelCatalogCardRecord } from "./CatalogCards";
import {
  ResetControlIcon,
  SortDirectionControlIcon,
} from "./CatalogControlIcons";
import { CatalogFilters } from "./CatalogFilters";
import { CatalogStateChips } from "./CatalogStateChips";
import {
  buildFacetOptions,
  featureFilterChips,
  measurementBounds,
  type FilterableSpecimen,
  type StateChip,
} from "./catalogFacets";
import { sortDirectionText, sortDisplayName } from "./catalogState";
import {
  defaultModelCatalogState,
  matchesModelQuery,
  modelCatalogStateIsActive,
  modelMatchesFilters,
  modelSearchText,
  parseModelCatalogState,
  serializeModelCatalogState,
  sortModelCards,
  type ModelCatalogSort,
  type ModelCatalogState,
} from "./modelCatalogState";

/**
 * Search, filter and sort for `/3d`, laid out like the Species catalog
 * controls. Matching is a simple word search over the few model cards, so no
 * search index is loaded.
 */
export function ModelCatalogExplorer({
  cards,
}: {
  cards: ModelCatalogCardRecord[];
}) {
  const [state, setState] = useState(defaultModelCatalogState);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const searchId = useId();

  useEffect(() => {
    const restore = () =>
      setState(parseModelCatalogState(window.location.search));
    const initialize = window.setTimeout(restore, 0);
    window.addEventListener("popstate", restore);
    return () => {
      window.clearTimeout(initialize);
      window.removeEventListener("popstate", restore);
    };
  }, []);

  const commitState = useCallback(
    (next: ModelCatalogState, history: "push" | "replace" = "push") => {
      setState(next);
      const url = new URL(window.location.href);
      url.search = serializeModelCatalogState(next);
      window.history[history === "push" ? "pushState" : "replaceState"](
        null,
        "",
        url,
      );
    },
    [],
  );

  const indexed = useMemo(
    () => cards.map((card) => ({ card, text: modelSearchText(card) })),
    [cards],
  );
  const queried = useMemo(
    () =>
      indexed
        .filter(({ text }) => matchesModelQuery(text, state.query))
        .map(({ card }) => card),
    [indexed, state.query],
  );
  const result = sortModelCards(
    queried.filter((card) => modelMatchesFilters(card, state)),
    state.sort,
    state.direction,
  );
  const linkedSpecimens = useMemo(() => linkedSpecimensOf(cards), [cards]);
  const filterBounds = useMemo(
    () => measurementBounds(linkedSpecimens),
    [linkedSpecimens],
  );
  const filterOptions = useMemo(
    () =>
      buildFacetOptions(linkedSpecimens, (facet) =>
        linkedSpecimensOf(
          queried.filter((card) =>
            modelMatchesFilters(card, { ...state, [facet]: [] }),
          ),
        ),
      ),
    [linkedSpecimens, queried, state],
  );
  const resultLabel = `${result.length} ${result.length === 1 ? "model" : "models"}`;

  const chips: StateChip[] = [];
  if (state.query.trim()) {
    chips.push({
      key: "query",
      label: `Search: ${state.query.trim()}`,
      clear: () => commitState({ ...state, query: "" }),
    });
  }
  chips.push(
    ...featureFilterChips(state, (filters) =>
      commitState({ ...state, ...filters }),
    ),
  );
  if (state.sort !== "common-name") {
    chips.push({
      key: "sort",
      label: `Sorted: ${sortDisplayName(state.sort)}`,
      clear: () => commitState({ ...state, sort: "common-name" }),
    });
  }
  if (state.direction !== "ascending") {
    chips.push({
      key: "direction",
      label: "Direction: descending",
      clear: () => commitState({ ...state, direction: "ascending" }),
    });
  }
  const clearAll = () => commitState(defaultModelCatalogState);
  const direction = sortDirectionText(state.sort, state.direction);

  return (
    <>
      <section
        className="catalog-control-region model-catalog-controls"
        aria-label="3D catalog controls"
      >
        <div className="model-catalog-primary">
          <div className="catalog-search-box">
            <label htmlFor={searchId}>Search names, taxonomy, or ID</label>
            <div className="catalog-search-input-wrap">
              <span aria-hidden="true">⌕</span>
              <input
                id={searchId}
                type="search"
                value={state.query}
                autoComplete="off"
                spellCheck="false"
                placeholder="Badger, Vulpes, Mårhund, MODEL-0002…"
                onChange={(event) =>
                  commitState(
                    { ...state, query: event.target.value.slice(0, 120) },
                    "replace",
                  )
                }
              />
              {state.query ? (
                <button
                  type="button"
                  className="catalog-search-clear"
                  onClick={() =>
                    commitState({ ...state, query: "" }, "replace")
                  }
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <div className="catalog-action-controls model-catalog-actions">
            <CatalogFilters
              filters={state}
              options={filterOptions}
              bounds={filterBounds}
              resultLabel={resultLabel}
              title="Filter 3D models"
              notes={
                <>
                  <p>
                    Filters read the physical skull record linked to each scan.
                    The numbers count models that also match your other choices.
                  </p>
                  <p>
                    A scan whose record is still pending has no recorded facts,
                    so it is hidden while any filter is active.
                  </p>
                </>
              }
              triggerRef={filterTriggerRef}
              onChange={(filters, history) =>
                commitState({ ...state, ...filters }, history)
              }
            />
            <div className="catalog-sort-controls">
              <label className="catalog-sort-control">
                <span>Sort</span>
                <select
                  title="Sort results"
                  value={state.sort}
                  onChange={(event) =>
                    commitState({
                      ...state,
                      sort: event.target.value as ModelCatalogSort,
                    })
                  }
                >
                  <option value="common-name">Common name</option>
                  <option value="scientific-name">Scientific name</option>
                  <option value="skull-length">Skull length</option>
                  <option value="skull-mass">Skull mass</option>
                </select>
              </label>
              <button
                type="button"
                className="catalog-sort-direction catalog-icon-button"
                aria-label={`Reverse result order. Current direction: ${direction}.`}
                data-tooltip={`Sort ${direction.toLowerCase()}`}
                title={`Current direction: ${direction}`}
                onClick={() =>
                  commitState({
                    ...state,
                    direction:
                      state.direction === "ascending"
                        ? "descending"
                        : "ascending",
                  })
                }
              >
                <SortDirectionControlIcon direction={state.direction} />
                <span className="catalog-control-label">{direction}</span>
              </button>
            </div>
          </div>
        </div>
        <noscript>
          <p>Enable JavaScript to search, filter and sort the models.</p>
        </noscript>
        <div className="catalog-active-state">
          <p role="status" aria-live="polite">
            <strong>{result.length}</strong>{" "}
            {result.length === 1 ? "model" : "models"}
          </p>
          <CatalogStateChips chips={chips} empty="All 3D models" />
          {modelCatalogStateIsActive(state) ? (
            <button
              type="button"
              className="catalog-clear-all catalog-icon-button"
              aria-label="Clear all"
              data-tooltip="Clear search, filters and sort"
              title="Clear search, filters and sort"
              onClick={clearAll}
            >
              <ResetControlIcon />
              <span className="catalog-control-label">Clear all</span>
            </button>
          ) : null}
        </div>
      </section>
      <section
        className="catalog-live-results model-catalog-results"
        aria-labelledby="model-catalog-results-heading"
      >
        <h2 id="model-catalog-results-heading" className="sr-only">
          Available 3D models
        </h2>
        {result.length > 0 ? (
          <div className="catalog-grid">
            {result.map((card) => (
              <ModelCatalogCard key={card.model.modelId} {...card} />
            ))}
          </div>
        ) : (
          <div className="catalog-empty-state">
            <h3>No 3D models match these controls.</h3>
            <button type="button" onClick={clearAll}>
              Clear search and filters
            </button>
          </div>
        )}
      </section>
    </>
  );
}

function linkedSpecimensOf(
  cards: readonly ModelCatalogCardRecord[],
): FilterableSpecimen[] {
  return cards.flatMap(({ specimen }) => (specimen ? [specimen] : []));
}
