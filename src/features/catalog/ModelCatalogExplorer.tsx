"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { ScientificIdentification } from "@/components/ScientificIdentification";
import {
  getTaxonLineage,
  type CatalogTaxonomyBranch,
} from "@/domain/catalog/queries";

import { CatalogTaxonomyDrawer } from "./CatalogTaxonomy";
import {
  CardSizeSlider,
  ClassPresets,
  useCatalogToolbar,
} from "./CatalogDisplay";

import { ModelCatalogCard, type ModelCatalogCardRecord } from "./CatalogCards";
import {
  TaxonomyControlIcon,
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
import {
  catalogGroup,
  sortDirectionText,
  sortDisplayName,
} from "./catalogState";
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
  branches,
}: {
  branches: CatalogTaxonomyBranch[];
  cards: ModelCatalogCardRecord[];
}) {
  const [state, setState] = useState(defaultModelCatalogState);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  const [taxonomyOpen, setTaxonomyOpen] = useState(false);
  const controlsRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setTaxonomyOpen(false);
    opener.current?.focus();
  }, []);
  useCatalogToolbar(controlsRef, workspaceRef);
  const [suggesting, setSuggesting] = useState(false);
  const [active, setActive] = useState(-1);
  const showSuggestions = suggesting && !!state.query.trim();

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
        .filter(
          ({ text, card }) =>
            matchesModelQuery(text, state.query) &&
            (!state.classSlug ||
              card.taxon.hierarchy.classSlug === state.classSlug) &&
            (!state.scope ||
              getTaxonLineage(card.taxon).some(
                (node) =>
                  node.rank === state.scope?.rank &&
                  node.slug === state.scope.slug,
              )),
        )
        .map(({ card }) => card),
    [indexed, state.query, state.classSlug, state.scope],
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
  const group =
    state.scope ??
    (state.classSlug ? { rank: "class", slug: state.classSlug } : null);
  if (group)
    chips.push({
      key: "group",
      label:
        queried
          .flatMap((card) => getTaxonLineage(card.taxon))
          .find((n) => n.rank === group.rank && n.slug === group.slug)?.name ??
        group.slug,
      clear: () => commitState({ ...state, scope: null, classSlug: null }),
    });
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
  const clearAll = () =>
    commitState({ ...defaultModelCatalogState, cardSize: state.cardSize });
  const direction = sortDirectionText(state.sort, state.direction);

  return (
    <>
      <section
        ref={controlsRef}
        className="catalog-control-region model-catalog-controls"
        aria-label="3D catalog controls"
      >
        <div className="catalog-primary-controls">
          <h1>3D models</h1>
          <div className="catalog-search-box">
            <label htmlFor={searchId}>Search names, taxonomy, or ID</label>
            <div className="catalog-search-input-wrap">
              <span aria-hidden="true">
                <svg className="catalog-control-icon" viewBox="0 0 24 24">
                  <circle cx="10" cy="10" r="7" />
                  <path d="m15 15 6 6" />
                </svg>
              </span>
              <input
                id={searchId}
                type="search"
                value={state.query}
                autoComplete="off"
                spellCheck="false"
                placeholder="Search names, taxonomy or ID…"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={showSuggestions}
                aria-controls={
                  showSuggestions ? searchId + "-models" : undefined
                }
                aria-activedescendant={
                  showSuggestions && result[active]
                    ? searchId + "-" + active
                    : undefined
                }
                onFocus={() => setSuggesting(true)}
                onClick={() => setSuggesting(true)}
                onBlur={() => {
                  setSuggesting(false);
                  setActive(-1);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && showSuggestions) {
                    e.preventDefault();
                    setSuggesting(false);
                    setActive(-1);
                  }
                  if (!state.query.trim()) return;
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    setSuggesting(true);
                    const next = Math.max(
                      0,
                      Math.min(
                        result.length - 1,
                        active + (e.key === "ArrowDown" ? 1 : -1),
                      ),
                    );
                    setActive(next);
                    requestAnimationFrame(() =>
                      document
                        .getElementById(searchId + "-" + next)
                        ?.scrollIntoView({ block: "nearest" }),
                    );
                  }
                  if (e.key === "Enter" && showSuggestions && result[active])
                    window.location.assign(result[active].model.href);
                }}
                onChange={(event) => {
                  setActive(-1);
                  setSuggesting(true);
                  commitState(
                    { ...state, query: event.target.value.slice(0, 120) },
                    "replace",
                  );
                }}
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
            {showSuggestions && (
              <div className="catalog-suggestions-surface">
                <ul
                  id={searchId + "-models"}
                  role="listbox"
                  aria-label="Model suggestions"
                >
                  {result.map(({ taxon, model, specimen }, index) => (
                    <li
                      role="option"
                      key={model.modelId}
                      id={searchId + "-" + index}
                      aria-selected={active === index}
                      className={active === index ? "is-active" : ""}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => window.location.assign(model.href)}
                    >
                      <div className="catalog-suggestion-copy">
                        <strong>
                          {taxon.names.english ?? taxon.scientificName}
                        </strong>
                        <small>
                          <ScientificIdentification taxon={taxon} />
                        </small>
                        <small>{taxon.names.danish}</small>
                        <b>{specimen?.specimenId ?? model.modelId} · 3D</b>
                      </div>
                      <span
                        className="catalog-suggestion-image"
                        style={{ backgroundImage: `url("${model.poster}")` }}
                      />
                    </li>
                  ))}
                </ul>
                {!result.length && <p>No matching models</p>}
              </div>
            )}
          </div>
          <span className="model-count" role="status">
            {resultLabel}
          </span>
          <CardSizeSlider
            controlsRef={controlsRef}
            workspaceRef={workspaceRef}
            size={state.cardSize}
            onChange={(cardSize) =>
              commitState({ ...state, cardSize }, "replace")
            }
          />
        </div>
        <div className="catalog-secondary-controls">
          <ClassPresets
            entries={branches}
            selected={state.classSlug}
            change={(classSlug) =>
              commitState({ ...state, classSlug, scope: null })
            }
          />
          <div className="catalog-action-controls model-catalog-actions">
            <button
              type="button"
              className="catalog-icon-button catalog-action-button"
              ref={opener}
              aria-expanded={taxonomyOpen}
              aria-label="Browse taxonomy"
              title="Browse taxonomy"
              onClick={() => setTaxonomyOpen(!taxonomyOpen)}
            >
              <TaxonomyControlIcon />
              <span className="catalog-control-label">Browse taxonomy</span>
            </button>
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
        <div
          className="catalog-active-state"
          data-active={chips.length > 0 || undefined}
        >
          {chips.length > 0 && <CatalogStateChips chips={chips} />}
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
      <div
        ref={workspaceRef}
        className={`catalog-workspace ${taxonomyOpen ? "taxonomy-is-open" : ""}`}
      >
        {taxonomyOpen && (
          <CatalogTaxonomyDrawer
            branches={branches}
            selectedScope={state.scope}
            classSlug={state.classSlug}
            onClose={close}
            onSelect={(node) => {
              commitState({
                ...state,
                ...(group?.rank === node.rank && group.slug === node.slug
                  ? { classSlug: null, scope: null }
                  : catalogGroup(node)),
              });
              if (window.matchMedia("(max-width:64rem)").matches) close();
            }}
          />
        )}
        <section
          data-size={state.cardSize}
          className="catalog-live-results catalog-cards model-catalog-results"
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
      </div>
    </>
  );
}

function linkedSpecimensOf(
  cards: readonly ModelCatalogCardRecord[],
): FilterableSpecimen[] {
  return cards.flatMap(({ specimen }) => (specimen ? [specimen] : []));
}
