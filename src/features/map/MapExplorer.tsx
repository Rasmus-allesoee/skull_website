"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClassMarker } from "./ClassMarker";
import { PlacePicker } from "./PlacePicker";
import { placeOptions, matchesPlace } from "./places";
import { CatalogStateChips } from "@/features/catalog/CatalogStateChips";
import "./map.css";

import type { CatalogModel } from "@/domain/catalog/queries";
import type { MapProjectionArtifact } from "@/domain/map/types";
import {
  catalogSearchArtifactVersion,
  catalogSearchPublicPath,
  type CatalogSearchArtifact,
  type CatalogSearchDocument,
} from "@/domain/search/documents";
import { CatalogSearchBox } from "@/features/catalog/CatalogSearchBox";
import { CatalogFilters } from "@/features/catalog/CatalogFilters";
import {
  buildFacetOptions,
  featureFilterChips,
  measurementBounds,
} from "@/features/catalog/catalogFacets";
import { filterCatalog } from "@/features/catalog/catalogFiltering";
import type { CatalogSearchEngine } from "@/features/catalog/searchEngine";
import type { CatalogSearchTaxonMeta } from "@/features/catalog/searchSuggestions";

import {
  LayersIcon,
  ResetViewIcon,
  ResultsIcon,
  UncertaintyIcon,
} from "./MapControlIcons";
import { MapCanvasLoader } from "./MapCanvasLoader";
import { filterMapRecords } from "./mapFiltering";
import { MapResultList } from "./MapResultList";
import {
  clearMapCollectionState,
  defaultMapState,
  normalizeMapState,
  parseMapState,
  serializeMapState,
  type MapState,
} from "./mapState";
import { mapStyles, type MapStyleKey } from "./provider";

export function MapExplorer({
  catalog,
  projection,
}: {
  catalog: CatalogModel;
  projection: MapProjectionArtifact;
}) {
  const [state, setState] = useState(defaultMapState);
  const [searchDocuments, setSearchDocuments] = useState<
    CatalogSearchDocument[] | null
  >(null);
  const [availableSearchDocuments, setAvailableSearchDocuments] = useState<
    CatalogSearchDocument[]
  >([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [mobileResultsOpen, setMobileResultsOpen] = useState(false);
  const [desktopResultsOpen, setDesktopResultsOpen] = useState(true);
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean | null>(
    null,
  );
  const cards = useMemo(
    () =>
      new Map(
        catalog.specimens.map((card) => [card.specimen.specimenId, card]),
      ),
    [catalog],
  );
  const [visible, setVisible] = useState<Set<string> | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [status, setStatus] = useState("Map and specimen list are ready.");
  const searchEngineRef = useRef<Promise<CatalogSearchEngine> | null>(null);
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
      () => setState(parseMapState(window.location.search)),
      0,
    );
    const restore = () => setState(parseMapState(window.location.search));
    window.addEventListener("popstate", restore);
    return () => {
      window.clearTimeout(initialize);
      window.removeEventListener("popstate", restore);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 64rem)");
    const synchronize = () => setIsNarrowViewport(media.matches);
    synchronize();
    media.addEventListener("change", synchronize);
    return () => media.removeEventListener("change", synchronize);
  }, []);

  const loadSearchEngine = useCallback(async () => {
    searchEngineRef.current ??= (async () => {
      const [response, module] = await Promise.all([
        fetch(catalogSearchPublicPath),
        import("@/features/catalog/searchEngine"),
      ]);
      if (!response.ok)
        throw new Error(`Search index returned ${response.status}.`);
      const artifact = (await response.json()) as CatalogSearchArtifact;
      if (
        artifact.schemaVersion !== catalogSearchArtifactVersion ||
        !Array.isArray(artifact.documents)
      ) {
        throw new Error("Search index version does not match the collection.");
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
          const searchModule = await import("@/features/catalog/searchEngine");
          if (!cancelled) {
            setAvailableSearchDocuments(engine.documents);
            const documents = await searchModule.searchCatalogDocuments(
              engine,
              query,
            );
            if (!cancelled) setSearchDocuments(documents);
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
    (next: MapState, history: "push" | "replace" = "push") => {
      const normalized = normalizeMapState(next);
      setState(normalized);
      const url = new URL(window.location.href);
      url.search = serializeMapState(normalized);
      window.history[history === "push" ? "pushState" : "replaceState"](
        null,
        "",
        url,
      );
    },
    [],
  );

  const filtered = useMemo(
    () => filterMapRecords(catalog, projection, state, searchDocuments),
    [catalog, projection, searchDocuments, state],
  );
  const places = useMemo(
    () =>
      placeOptions(filterCatalog(catalog, state, searchDocuments).specimens),
    [catalog, state, searchDocuments],
  );
  const classCounts = useMemo(() => {
    const cards = filterCatalog(
      catalog,
      { ...state, classSlug: null, scope: null },
      searchDocuments,
    ).specimens.filter(({ specimen }) =>
      matchesPlace(specimen.location, state),
    );
    return catalog.classEntries.map(({ node }) => ({
      ...node,
      count: cards.filter(
        ({ taxon }) => taxon.hierarchy.classSlug === node.slug,
      ).length,
    }));
  }, [catalog, state, searchDocuments]);
  const allSpecimens = useMemo(
    () => catalog.specimens.map((card) => card.specimen),
    [catalog],
  );
  const filterBounds = useMemo(
    () => measurementBounds(allSpecimens),
    [allSpecimens],
  );
  // Each value counts the specimens that match every other current choice.
  const filterOptions = useMemo(
    () =>
      buildFacetOptions(allSpecimens, (facet) =>
        filterCatalog(catalog, { ...state, [facet]: [] }, searchDocuments)
          .specimens.filter(({ specimen }) =>
            matchesPlace(specimen.location, state),
          )
          .map((card) => card.specimen),
      ),
    [allSpecimens, catalog, searchDocuments, state],
  );
  const selectedRecord = state.selectedSpecimenId
    ? (projection.records.find(
        (record) => record.specimenId === state.selectedSpecimenId,
      ) ?? null)
    : null;
  const selectionMessage = state.selectedSpecimenId
    ? selectedRecord
      ? selectedRecord.coordinatePrecision === "unknown"
        ? `${selectedRecord.specimenId} has no public coordinates to plot.`
        : null
      : `${state.selectedSpecimenId} is not an available published specimen.`
    : null;

  useEffect(() => {
    if (
      state.selectedSpecimenId &&
      selectedRecord &&
      !filtered.records.some(
        (record) => record.specimenId === state.selectedSpecimenId,
      )
    ) {
      const timeout = window.setTimeout(() => {
        setStatus(
          `${state.selectedSpecimenId} no longer matches the active search or filters.`,
        );
        commitState({ ...state, selectedSpecimenId: null }, "replace");
      }, 0);
      return () => window.clearTimeout(timeout);
    }
  }, [commitState, filtered.records, selectedRecord, state]);

  const selectSpecimen = useCallback(
    (specimenId: string) => {
      const record = projection.records.find(
        (candidate) => candidate.specimenId === specimenId,
      );
      commitState({ ...state, selectedSpecimenId: specimenId });
      setStatus(
        record
          ? `${record.commonName}, ${specimenId}, selected.`
          : `${specimenId} is not available.`,
      );
    },
    [commitState, projection.records, state],
  );

  const chips = featureFilterChips(state, (filters) =>
    commitState({ ...state, ...filters, selectedSpecimenId: null }),
  );
  if (state.scope)
    chips.unshift({
      key: "scope",
      label: state.scope.slug.replaceAll("-", " "),
      clear: () =>
        commitState({ ...state, scope: null, selectedSpecimenId: null }),
    });
  const activeCollectionState = Boolean(
    state.query.trim() ||
    state.classSlug ||
    state.country ||
    state.locality ||
    chips.length,
  );
  const resultsVisible =
    isNarrowViewport === null
      ? undefined
      : isNarrowViewport
        ? mobileResultsOpen
        : desktopResultsOpen;
  const toggleResults = () => {
    if (window.matchMedia("(max-width: 64rem)").matches) {
      setMobileResultsOpen((open) => !open);
    } else {
      setDesktopResultsOpen((open) => !open);
    }
  };
  const closeResults = () => {
    if (window.matchMedia("(max-width: 64rem)").matches) {
      setMobileResultsOpen(false);
    } else {
      setDesktopResultsOpen(false);
    }
  };
  function fit() {
    if (state.selectedSpecimenId)
      commitState({ ...state, selectedSpecimenId: null });
    setResetToken((value) => value + 1);
  }
  const resultsButtonLabel = resultsVisible === false ? "View" : "Hide";

  return (
    <section className="map-explorer" aria-label="Collection map explorer">
      <div className="map-toolbar" aria-label="Map controls">
        <div className="map-toolbar-controls">
          <h1>Collection map</h1>
          <CatalogSearchBox
            query={state.query}
            mode="specimens"
            results={searchDocuments ?? []}
            availableDocuments={availableSearchDocuments}
            taxonMeta={searchTaxonMeta}
            loading={searchLoading}
            error={searchError}
            rankActionLabel="Filter results"
            onQueryChange={(query) =>
              commitState(
                { ...state, query, selectedSpecimenId: null },
                "replace",
              )
            }
            onSelect={(document) => {
              if (document.type === "rank") {
                const rank = document.rank as
                  "class" | "order" | "family" | "genus";
                commitState({
                  ...state,
                  query: "",
                  selectedSpecimenId: null,
                  classSlug: rank === "class" ? document.rankSlug : null,
                  scope:
                    rank === "class" ? null : { rank, slug: document.rankSlug },
                });
              } else if (document.type === "taxon") {
                commitState({
                  ...state,
                  query: document.scientificName || document.label,
                  selectedSpecimenId: null,
                });
              } else {
                commitState({
                  ...state,
                  query: document.specimenId,
                  selectedSpecimenId: document.specimenId,
                });
              }
            }}
          />
          <PlacePicker
            value={state}
            options={places}
            onChange={(place) => {
              commitState({ ...state, ...place, selectedSpecimenId: null });
              setResetToken((value) => value + 1);
            }}
          />
          <CatalogFilters
            filters={state}
            options={filterOptions}
            bounds={filterBounds}
            resultLabel={`${filtered.records.length} ${
              filtered.records.length === 1 ? "specimen" : "specimens"
            }`}
            notes={
              <>
                <p>
                  Each map result is one physical skull. The numbers count
                  skulls that also match your other choices.
                </p>
                <p>
                  Length and mass ranges leave out skulls without a recorded
                  value; a missing value never counts as zero.
                </p>
              </>
            }
            triggerRef={filterTriggerRef}
            onChange={(filters, history) =>
              commitState(
                { ...state, ...filters, selectedSpecimenId: null },
                history,
              )
            }
          />
          <button
            type="button"
            className="catalog-icon-button map-icon-control map-results-trigger"
            aria-expanded={resultsVisible}
            aria-controls="map-results"
            data-tooltip={`${resultsButtonLabel} specimen records`}
            title={`${resultsButtonLabel} specimen records`}
            onClick={toggleResults}
          >
            <ResultsIcon />
            <span className="visually-hidden">
              {resultsButtonLabel} specimen{" "}
            </span>
            <span className="records-label">records</span>{" "}
            <b>{filtered.records.length}</b>
          </button>
        </div>
        <div className="map-tools">
          <div
            className="map-classes"
            role="group"
            aria-label="Filter map by class"
          >
            <button
              type="button"
              aria-pressed={!state.classSlug && !state.scope}
              onClick={() =>
                commitState({
                  ...state,
                  classSlug: null,
                  scope: null,
                  selectedSpecimenId: null,
                })
              }
            >
              All <b>{classCounts.reduce((sum, c) => sum + c.count, 0)}</b>
            </button>
            {classCounts.map(({ slug, name, count }) => (
              <button
                type="button"
                key={slug}
                aria-pressed={state.classSlug === slug}
                onClick={() =>
                  commitState({
                    ...state,
                    classSlug: state.classSlug === slug ? null : slug,
                    scope: null,
                    selectedSpecimenId: null,
                  })
                }
              >
                <ClassMarker slug={slug} />
                <span>
                  {slug === "birds"
                    ? "Birds"
                    : slug === "mammals"
                      ? "Mammals"
                      : name}
                </span>{" "}
                <b>{count}</b>
              </button>
            ))}
          </div>
          {activeCollectionState && (
            <button
              className="map-clear"
              type="button"
              aria-label="Clear search and filters"
              title="Clear search and filters"
              onClick={() => commitState(clearMapCollectionState(state))}
            >
              <span>Clear</span> ×
            </button>
          )}
          <div className="map-toolbar-actions">
            <label
              className="map-style-control catalog-icon-button"
              data-tooltip="Choose base map"
              title="Choose base map"
            >
              <LayersIcon />
              <span>Base map</span>
              <select
                aria-label="Base map style"
                value={state.style}
                onChange={(event) =>
                  commitState({
                    ...state,
                    style: event.target.value as MapStyleKey,
                  })
                }
              >
                {mapStyles.map((style) => (
                  <option key={style.key} value={style.key}>
                    {style.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="catalog-icon-button map-icon-control"
              aria-label="Show uncertainty areas"
              aria-pressed={state.showUncertainty}
              data-tooltip="Show uncertainty areas"
              title="Show uncertainty areas"
              onClick={() =>
                commitState({
                  ...state,
                  showUncertainty: !state.showUncertainty,
                })
              }
            >
              <UncertaintyIcon />
            </button>
            <button
              type="button"
              className="catalog-icon-button map-icon-control"
              aria-label="Fit current mapped results"
              data-tooltip="Fit current mapped results"
              title="Fit current mapped results"
              onClick={fit}
            >
              <ResetViewIcon />
            </button>
            <details
              className="map-key"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") event.currentTarget.open = false;
              }}
            >
              <summary title="Map key">
                <svg
                  className="catalog-control-icon"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 11v5m0-9v.5" />
                </svg>
                <span>Map key</span>
              </summary>
              <div>
                <span>
                  <ClassMarker slug="mammals" /> Mammal
                </span>
                <span>
                  <ClassMarker slug="birds" /> Bird
                </span>
                <span>
                  <b className="map-key-location-marker" /> Approximate location
                </span>
                <span>
                  <b className="map-key-area" /> Uncertainty area
                </span>
                <span>
                  <b className="map-key-cluster">3</b> Cluster by class
                </span>
              </div>
            </details>
          </div>
        </div>
        {(chips.length > 0 || selectionMessage) && (
          <div className="map-active-state">
            {chips.length > 0 && <CatalogStateChips chips={chips} />}
            {selectionMessage && <strong>{selectionMessage}</strong>}
          </div>
        )}
      </div>
      <div
        className={`map-workspace ${desktopResultsOpen ? "" : "is-results-hidden"}`}
      >
        <div
          className="map-region"
          role="region"
          aria-label="Interactive specimen map"
        >
          <MapCanvasLoader
            records={filtered.records}
            cards={cards}
            onVisible={setVisible}
            selectedSpecimenId={state.selectedSpecimenId}
            styleKey={state.style}
            showUncertainty={state.showUncertainty}
            resetToken={resetToken}
            fitOnPopupClose={Boolean(activeCollectionState)}
            onSelect={selectSpecimen}
            onClearSelection={() =>
              commitState({ ...state, selectedSpecimenId: null })
            }
            onStatus={setStatus}
          />
          <noscript>
            <div className="map-no-script-note">
              The interactive map requires JavaScript. The complete published
              specimen list and exact record links remain available.
            </div>
          </noscript>
        </div>
        <MapResultList
          cards={cards}
          visible={visible}
          onFit={fit}
          mapped={filtered.mapped}
          notMapped={filtered.notMapped}
          selectedSpecimenId={state.selectedSpecimenId}
          onSelect={selectSpecimen}
          onClose={closeResults}
          mobileOpen={mobileResultsOpen}
          desktopOpen={desktopResultsOpen}
        />
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        {status}
      </p>
    </section>
  );
}
