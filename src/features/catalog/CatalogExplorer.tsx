"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { CatalogModel, TaxonomyNode } from "@/domain/catalog/queries";
import type { CanonicalView, MediaAsset } from "@/domain/content/types";
import { humanizeToken } from "@/domain/content/display";
import {
  catalogSearchArtifactVersion,
  catalogSearchPublicPath,
  type CatalogSearchArtifact,
  type CatalogSearchDocument,
} from "@/domain/search/documents";

import { CardSizeSlider, CatalogPhotoSelect } from "./CatalogDisplay";
import { CatalogSearchBox } from "./CatalogSearchBox";
import { CatalogFilters } from "./CatalogFilters";
import {
  buildFacetOptions,
  featureFilterChips,
  measurementBounds,
  type StateChip,
} from "./catalogFacets";
import { CatalogStateChips } from "./CatalogStateChips";
import {
  ClassIcon,
  ModelControlIcon,
  ResetControlIcon,
  SortDirectionControlIcon,
  TaxonomyControlIcon,
} from "./CatalogControlIcons";
import { CatalogTaxonomyDrawer } from "./CatalogTaxonomy";
import { SpecimenCard, TaxonCardGrid } from "./CatalogCards";
import {
  FamilyGroupedSpecimenGallery,
  FamilyGroupedTaxonGallery,
} from "./FamilyGroupedTaxonGallery";
import {
  catalogGroup,
  catalogStateIsActive,
  defaultCatalogState,
  normalizeCatalogState,
  parseCatalogState,
  serializeCatalogState,
  sortDirectionText,
  sortDisplayName,
  type CardSize,
  type CatalogScope,
  type CatalogState,
  type CatalogViewSort,
} from "./catalogState";
import { filterCatalog, hasSpecimenFeatureFilters } from "./catalogFiltering";
import type { CatalogSearchEngine } from "./searchEngine";
import type { CatalogSearchTaxonMeta } from "./searchSuggestions";

const CatalogDocumentLink = "a";

export function CatalogExplorer({
  catalog,
  alternatives,
  modelCatalogAvailable = false,
}: {
  catalog: CatalogModel;
  alternatives: Partial<Record<CanonicalView, Record<string, MediaAsset>>>;
  modelCatalogAvailable?: boolean;
}) {
  const [state, setState] = useState(defaultCatalogState);
  const [searchDocuments, setSearchDocuments] = useState<
    CatalogSearchDocument[] | null
  >(null);
  const [availableSearchDocuments, setAvailableSearchDocuments] = useState<
    CatalogSearchDocument[]
  >([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [taxonomyOpen, setTaxonomyOpen] = useState(false);
  const searchEngineRef = useRef<Promise<CatalogSearchEngine> | null>(null);
  const taxonomyTriggerRef = useRef<HTMLButtonElement>(null);
  const controlsRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const searchTaxonMeta = useMemo<CatalogSearchTaxonMeta[]>(
    () =>
      catalog.taxa.map(({ taxon, defaultSpecimen }) => ({
        taxonId: taxon.taxonId,
        slug: taxon.slug,
        defaultSpecimenId: defaultSpecimen.specimenId,
      })),
    [catalog.taxa],
  );

  useEffect(() => {
    const initialize = window.setTimeout(
      () => setState(parseCatalogState(window.location.search)),
      0,
    );
    const restore = () => setState(parseCatalogState(window.location.search));
    window.addEventListener("popstate", restore);
    return () => {
      window.clearTimeout(initialize);
      window.removeEventListener("popstate", restore);
    };
  }, []);

  useEffect(() => {
    const controls = controlsRef.current!;
    const observer = new ResizeObserver(() => {
      workspaceRef.current?.style.setProperty(
        "--controls-height",
        `${controls.offsetHeight}px`,
      );
    });
    observer.observe(controls);
    return () => observer.disconnect();
  }, []);

  const loadSearchEngine = useCallback(async () => {
    searchEngineRef.current ??= (async () => {
      const [response, module] = await Promise.all([
        fetch(catalogSearchPublicPath),
        import("./searchEngine"),
      ]);
      if (!response.ok) {
        throw new Error(`Search index returned ${response.status}.`);
      }
      const artifact = (await response.json()) as CatalogSearchArtifact;
      if (
        artifact.schemaVersion !== catalogSearchArtifactVersion ||
        !Array.isArray(artifact.documents)
      ) {
        throw new Error("Search index version does not match the catalog.");
      }
      return module.createCatalogSearchEngine(artifact);
    })();
    return searchEngineRef.current;
  }, []);

  useEffect(() => {
    const query = state.query.trim();
    if (!query) {
      const clear = window.setTimeout(() => {
        setSearchDocuments(null);
        setSearchLoading(false);
        setSearchError(null);
      }, 0);
      return () => window.clearTimeout(clear);
    }
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      setSearchLoading(true);
      setSearchError(null);
      void loadSearchEngine()
        .then(async (engine) => {
          const searchModule = await import("./searchEngine");
          if (!cancelled) {
            setAvailableSearchDocuments(engine.documents);
            setSearchDocuments(
              await searchModule.searchCatalogDocuments(engine, query),
            );
          }
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setSearchDocuments([]);
            setSearchError(
              error instanceof Error
                ? `Collection search is unavailable: ${error.message}`
                : "Collection search is unavailable.",
            );
          }
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [loadSearchEngine, state.query]);

  const commitState = useCallback(
    (next: CatalogState, history: "push" | "replace" = "push") => {
      const normalized = normalizeCatalogState(next);
      setState(normalized);
      const url = new URL(window.location.href);
      url.search = serializeCatalogState(normalized);
      window.history[history === "push" ? "pushState" : "replaceState"](
        null,
        "",
        url,
      );
    },
    [],
  );

  // Keep the first visible skull in view when changing density mid-collection.
  const anchor = useRef<{ element: Element; top: number } | null>(null);
  function resizeCards(cardSize: CardSize) {
    if (cardSize === state.cardSize) return;
    const edge = controlsRef.current!.getBoundingClientRect().bottom;
    const cards = workspaceRef.current!.querySelectorAll(".collection-card");
    for (const element of cards) {
      const box = element.getBoundingClientRect();
      if (box.bottom > edge + box.height * 0.5) {
        anchor.current = { element, top: box.top };
        break;
      }
    }
    commitState({ ...state, cardSize }, "replace");
  }
  useLayoutEffect(() => {
    if (!anchor.current) return;
    const { element, top } = anchor.current;
    anchor.current = null;
    window.scrollBy({
      top: element.getBoundingClientRect().top - top,
      behavior: "instant",
    });
  }, [state.cardSize]);

  const photography = {
    view: state.photoView,
    photos: alternatives[state.photoView],
    sizes: {
      small: "(max-width: 38rem) 48vw, (max-width: 64rem) 32vw, 18vw",
      medium: "(max-width: 40rem) 92vw, (max-width: 64rem) 46vw, 31vw",
      large: "(max-width: 54rem) 92vw, (max-width: 90rem) 46vw, 34vw",
    }[state.cardSize],
  };
  const clearFilters = () =>
    commitState({
      ...defaultCatalogState,
      mode: state.mode,
      cardSize: state.cardSize,
      photoView: state.photoView,
    });

  const filtered = useMemo(
    () => filterCatalog(catalog, state, searchDocuments),
    [catalog, searchDocuments, state],
  );
  const resultCount =
    state.mode === "species" ? filtered.taxa.length : filtered.specimens.length;
  const suggestedDocuments = (documents: CatalogSearchDocument[]) =>
    state.modelsOnly
      ? documents.filter((document) =>
          document.type === "specimen"
            ? filtered.specimens.some(
                (card) => card.specimen.specimenId === document.specimenId,
              )
            : document.type === "taxon"
              ? Boolean(filtered.taxonModelSpecimens[document.taxonId])
              : filtered.taxa.some(({ taxon }) =>
                  document.taxonIds.includes(taxon.taxonId),
                ),
        )
      : documents;
  const featureFiltersActive = hasSpecimenFeatureFilters(state);
  const resultNoun =
    state.mode === "species"
      ? resultCount === 1
        ? "taxon"
        : "taxa"
      : resultCount === 1
        ? "specimen"
        : "specimens";
  const filtersActive = catalogStateIsActive(state);
  const resultLabel = `${resultCount} ${resultNoun}`;
  const allSpecimens = useMemo(
    () => catalog.specimens.map((card) => card.specimen),
    [catalog],
  );
  const filterBounds = useMemo(
    () => measurementBounds(allSpecimens),
    [allSpecimens],
  );
  // Each value counts the skulls that match every other current choice.
  const filterOptions = useMemo(
    () =>
      buildFacetOptions(allSpecimens, (facet) =>
        filterCatalog(
          catalog,
          { ...state, [facet]: [] },
          searchDocuments,
        ).specimens.map((card) => card.specimen),
      ),
    [allSpecimens, catalog, searchDocuments, state],
  );
  const selectedScopeNode = state.scope
    ? (catalog.taxonomyNodes.find(
        (node) =>
          node.rank === state.scope?.rank && node.slug === state.scope.slug,
      ) ?? null)
    : null;
  const groupByFamily = state.sort === "browse";
  const measurementSort =
    state.sort === "skull-length" || state.sort === "skull-mass"
      ? state.sort
      : undefined;

  const taxonGrid = {
    cards: filtered.taxa,
    matchSummaries: filtered.summaries,
    showMatchSummary: featureFiltersActive,
    representatives: filtered.taxonRepresentatives,
    modelSpecimens: filtered.taxonModelSpecimens,
    photography,
    modelsOnly: state.modelsOnly,
    metricSpecimens: filtered.taxonMetricSpecimens,
    measurementSort,
  } as const;

  const closeTaxonomy = useCallback(() => {
    setTaxonomyOpen(false);
    taxonomyTriggerRef.current?.focus({ preventScroll: true });
  }, []);

  const selectTaxonomyNode = (node: CatalogScope) => {
    const active =
      node.rank === "class"
        ? state.classSlug === node.slug
        : state.scope?.rank === node.rank && state.scope.slug === node.slug;
    commitState({
      ...state,
      ...(active ? { classSlug: null, scope: null } : catalogGroup(node)),
    });
    if (taxonomyOpen && window.matchMedia("(max-width: 64rem)").matches)
      closeTaxonomy();
  };

  return (
    <>
      <section
        ref={controlsRef}
        id="catalog-search"
        className="catalog-control-region"
        aria-label="Catalog controls"
      >
        <div className="catalog-primary-controls">
          <h1>Species catalog</h1>
          <CatalogSearchBox
            query={state.query}
            mode={state.mode}
            results={suggestedDocuments(searchDocuments ?? [])}
            availableDocuments={suggestedDocuments(availableSearchDocuments)}
            taxonMeta={searchTaxonMeta}
            loading={searchLoading}
            error={searchError}
            onQueryChange={(query) =>
              commitState({ ...state, query }, "replace")
            }
            onSelect={(document) => {
              if (document.type === "rank") {
                const scope = {
                  rank: document.rank as CatalogScope["rank"],
                  slug: document.rankSlug,
                };
                commitState({
                  ...state,
                  query: "",
                  ...catalogGroup(scope),
                });
              } else {
                const model = state.modelsOnly
                  ? document.type === "specimen"
                    ? filtered.specimens.find(
                        ({ specimen }) =>
                          specimen.specimenId === document.specimenId,
                      )?.model
                    : filtered.taxonModelSpecimens[document.taxonId]?.model
                  : null;
                if (model || !state.modelsOnly)
                  window.location.assign(model?.href ?? document.url);
              }
            }}
          />
          <fieldset className="catalog-mode-control">
            <legend>Result mode</legend>
            <label>
              <input
                type="radio"
                name="catalog-mode"
                value="species"
                checked={state.mode === "species"}
                onChange={() => commitState({ ...state, mode: "species" })}
              />
              <span>
                Species <b aria-hidden="true">{filtered.taxa.length}</b>
              </span>
            </label>
            <label>
              <input
                type="radio"
                name="catalog-mode"
                value="specimens"
                checked={state.mode === "specimens"}
                onChange={() => commitState({ ...state, mode: "specimens" })}
              />
              <span>
                Specimens <b aria-hidden="true">{filtered.specimens.length}</b>
              </span>
            </label>
          </fieldset>
          <CardSizeSlider size={state.cardSize} onChange={resizeCards} />
        </div>

        <div className="catalog-secondary-controls">
          <div className="catalog-mobile-context-controls">
            <label className="catalog-compact-select">
              <span>Result mode</span>
              <select
                aria-label="Result mode"
                title="Result mode"
                value={state.mode}
                onChange={(event) =>
                  commitState({
                    ...state,
                    mode: event.target.value as CatalogState["mode"],
                  })
                }
              >
                <option value="species">Species {filtered.taxa.length}</option>
                <option value="specimens">
                  Specimens {filtered.specimens.length}
                </option>
              </select>
            </label>
            <label className="catalog-compact-select">
              <span>Class</span>
              <select
                aria-label="Class"
                title="Filter by class"
                value={state.classSlug ?? ""}
                onChange={(event) =>
                  commitState({
                    ...state,
                    classSlug: event.target.value || null,
                    scope: null,
                  })
                }
              >
                <option value="">All classes</option>
                {catalog.classEntries.map((entry) => (
                  <option key={entry.node.slug} value={entry.node.slug}>
                    {entry.node.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="catalog-class-presets" aria-label="Filter by class">
            <button
              type="button"
              aria-pressed={state.classSlug === null}
              onClick={() =>
                commitState({ ...state, classSlug: null, scope: null })
              }
            >
              <span>All classes</span>
            </button>
            {catalog.classEntries.map((entry) => (
              <button
                key={entry.node.slug}
                title={`${entry.node.taxonCount} taxa · ${entry.node.specimenCount} skulls`}
                type="button"
                aria-pressed={state.classSlug === entry.node.slug}
                onClick={() =>
                  commitState({
                    ...state,
                    classSlug:
                      state.classSlug === entry.node.slug
                        ? null
                        : entry.node.slug,
                    scope: null,
                  })
                }
              >
                <ClassIcon slug={entry.node.slug} />
                <span>{entry.node.name}</span>
              </button>
            ))}
          </div>
          <div className="catalog-action-controls">
            <button
              ref={taxonomyTriggerRef}
              type="button"
              className="catalog-action-button catalog-icon-button"
              aria-label="Browse taxonomy"
              data-tooltip="Browse taxonomy"
              title="Browse taxonomy"
              aria-expanded={taxonomyOpen}
              onClick={() => setTaxonomyOpen((open) => !open)}
            >
              <TaxonomyControlIcon />
              <span className="catalog-control-label">Browse taxonomy</span>
            </button>
            <CatalogFilters
              filters={state}
              options={filterOptions}
              bounds={filterBounds}
              resultLabel={resultLabel}
              notes={
                <>
                  <p>
                    {state.mode === "species"
                      ? "Species view keeps a taxon when at least one of its skulls matches."
                      : "Each result is one physical skull."}{" "}
                    The numbers count skulls that also match your other choices.
                  </p>
                  <p>
                    Length and mass ranges leave out skulls without a recorded
                    value; a missing value never counts as zero.
                  </p>
                </>
              }
              triggerRef={filterTriggerRef}
              onChange={(filters, history) =>
                commitState({ ...state, ...filters }, history)
              }
            />
            <button
              type="button"
              className="catalog-icon-button catalog-model-toggle"
              aria-label="Only show 3D models"
              title="Only show 3D models"
              aria-pressed={state.modelsOnly}
              onClick={() =>
                commitState({ ...state, modelsOnly: !state.modelsOnly })
              }
            >
              <ModelControlIcon compact />
              3D
            </button>
            {state.modelsOnly ? (
              modelCatalogAvailable && (
                <CatalogDocumentLink className="all-models-link" href="/3d">
                  Browse all 3D models
                </CatalogDocumentLink>
              )
            ) : (
              <CatalogPhotoSelect
                view={state.photoView}
                onChange={(photoView) => commitState({ ...state, photoView })}
              />
            )}
            <div className="catalog-sort-controls">
              <label className="catalog-sort-control">
                <span>Sort</span>
                <select
                  title="Sort results"
                  value={state.sort}
                  onChange={(event) =>
                    commitState({
                      ...state,
                      sort: event.target.value as CatalogViewSort,
                    })
                  }
                >
                  <option value="common-name">Common name</option>
                  <option value="browse">Family groups</option>
                  <option value="scientific-name">Scientific name</option>
                  <option value="skull-length">Skull length</option>
                  <option value="skull-mass">Skull mass</option>
                </select>
              </label>
              <button
                type="button"
                className="catalog-sort-direction catalog-icon-button"
                aria-label={`Reverse result order. Current direction: ${sortDirectionText(state.sort, state.direction)}.`}
                data-tooltip={`Sort ${sortDirectionText(state.sort, state.direction).toLowerCase()}`}
                title={`Current direction: ${sortDirectionText(state.sort, state.direction)}`}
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
                <span className="catalog-control-label">
                  {sortDirectionText(state.sort, state.direction)}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div
          className="catalog-active-state"
          data-active={filtersActive || undefined}
        >
          <p role="status" aria-live="polite">
            <strong>{resultCount}</strong> {resultNoun}
            {searchLoading ? " · Searching…" : ""}
          </p>
          <ActiveStateChips
            state={state}
            selectedScopeNode={selectedScopeNode}
            onChange={commitState}
          />
          {filtersActive ? (
            <button
              type="button"
              className="catalog-clear-all catalog-icon-button"
              aria-label="Clear all"
              data-tooltip="Clear filters, search and sort"
              title="Clear filters, search and sort"
              onClick={clearFilters}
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
            branches={catalog.taxonomyBrowserTree}
            selectedScope={state.scope}
            classSlug={state.classSlug}
            onClose={closeTaxonomy}
            onSelect={selectTaxonomyNode}
          />
        )}

        <section
          id="catalog-results"
          data-size={state.cardSize}
          className="catalog-live-results"
          aria-labelledby="catalog-results-title"
          aria-busy={searchLoading}
        >
          <h2 className="visually-hidden" id="catalog-results-title">
            {resultHeading(state)}
          </h2>
          {resultCount === 0 && !searchLoading ? (
            <div className="catalog-empty-state">
              <h3>
                {state.modelsOnly
                  ? "No specimen-linked 3D models match this search."
                  : "No skulls match your search and filters."}
              </h3>
              <p>
                Try a different name or remove a filter.
                {[
                  state.lengthMin,
                  state.lengthMax,
                  state.massMin,
                  state.massMax,
                ].some((value) => value !== null) &&
                  " A range excludes skulls missing that measurement."}
              </p>
              <div>
                <button type="button" onClick={clearFilters}>
                  Clear filters and search
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitState({
                      ...state,
                      mode: state.mode === "species" ? "specimens" : "species",
                    })
                  }
                >
                  Show {state.mode === "species" ? "specimens" : "species"}
                </button>
              </div>
            </div>
          ) : state.mode === "species" ? (
            groupByFamily ? (
              <FamilyGroupedTaxonGallery
                {...taxonGrid}
                direction={state.direction}
                onSelectFamily={selectTaxonomyNode}
              />
            ) : (
              <TaxonCardGrid {...taxonGrid} />
            )
          ) : groupByFamily ? (
            <FamilyGroupedSpecimenGallery
              cards={filtered.specimens}
              direction={state.direction}
              onSelectFamily={selectTaxonomyNode}
              photography={photography}
              modelsOnly={state.modelsOnly}
            />
          ) : (
            <div className="catalog-grid">
              {filtered.specimens.map((card) => (
                <SpecimenCard
                  key={card.specimen.specimenId}
                  card={card}
                  photography={photography}
                  modelsOnly={state.modelsOnly}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function ActiveStateChips({
  state,
  selectedScopeNode,
  onChange,
}: {
  state: CatalogState;
  selectedScopeNode: TaxonomyNode | null;
  onChange: (state: CatalogState) => void;
}) {
  const chips: StateChip[] = [];
  if (state.modelsOnly)
    chips.push({
      key: "models",
      label: "3D models",
      clear: () => onChange({ ...state, modelsOnly: false }),
    });
  if (state.query.trim()) {
    chips.push({
      key: "query",
      label: `Search: ${state.query.trim()}`,
      clear: () => onChange({ ...state, query: "" }),
    });
  }
  if (state.classSlug) {
    chips.push({
      key: "class",
      label: `Class: ${humanizeToken(state.classSlug)}`,
      clear: () => onChange({ ...state, classSlug: null }),
    });
  }
  if (selectedScopeNode) {
    chips.push({
      key: "scope",
      label: `${humanizeToken(selectedScopeNode.rank)}: ${selectedScopeNode.name}`,
      clear: () => onChange({ ...state, scope: null }),
    });
  }
  chips.push(
    ...featureFilterChips(state, (filters) =>
      onChange({ ...state, ...filters }),
    ),
  );
  if (state.sort !== defaultCatalogState.sort) {
    chips.push({
      key: "sort",
      label: `Sorted: ${sortDisplayName(state.sort)}`,
      clear: () => onChange({ ...state, sort: defaultCatalogState.sort }),
    });
  }
  if (state.direction !== "ascending") {
    chips.push({
      key: "direction",
      label: "Direction: descending",
      clear: () => onChange({ ...state, direction: "ascending" }),
    });
  }

  return chips.length ? <CatalogStateChips chips={chips} /> : null;
}

function resultHeading(state: CatalogState): string {
  if (state.query.trim()) return `Results for “${state.query.trim()}”`;
  if (state.modelsOnly)
    return state.mode === "species"
      ? "3D models by species"
      : "Specimen 3D models";
  return state.mode === "species" ? "Collection taxa" : "Physical specimens";
}
