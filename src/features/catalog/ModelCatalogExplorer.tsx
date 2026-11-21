"use client";

import { useMemo, useSyncExternalStore } from "react";

import { normalizeSearchText } from "@/domain/search/documents";

import { ModelCatalogCard, type ModelCatalogCardRecord } from "./CatalogCards";

const stateEvent = "modelcatalogchange";
function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(stateEvent, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(stateEvent, onChange);
  };
}

const readSearch = () => window.location.search;
const initialSearch = () => null;
const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function ModelCatalogExplorer({
  cards,
}: {
  cards: ModelCatalogCardRecord[];
}) {
  const search = useSyncExternalStore(subscribe, readSearch, initialSearch);
  const parameters = new URLSearchParams(search ?? "");
  const query = parameters.get("q") ?? "";
  const record = parameters.get("record") ?? "";
  const order =
    parameters.get("sort") === "scientific" ? "scientific" : "common";
  const indexedCards = useMemo(
    () =>
      cards.map((card) => {
        const { model, taxon, specimen } = card;
        return {
          card,
          text: normalizeSearchText(
            [
              taxon.names.english,
              taxon.names.danish,
              taxon.scientificName,
              taxon.hierarchy.familyName,
              ...taxon.names.aliases,
              model.modelId,
              specimen?.specimenId,
            ].join(" "),
          ),
        };
      }),
    [cards],
  );
  const sortedCards = useMemo(() => {
    const name = ({ taxon }: ModelCatalogCardRecord) =>
      order === "scientific"
        ? taxon.scientificName
        : (taxon.names.english ?? taxon.scientificName);
    return indexedCards.toSorted(
      ({ card: a }, { card: b }) =>
        names.compare(name(a), name(b)) ||
        names.compare(a.model.modelId, b.model.modelId),
    );
  }, [indexedCards, order]);
  const tokens = normalizeSearchText(query).split(" ").filter(Boolean);
  const result = sortedCards.filter(({ card, text }) => {
    if (record === "linked" && !card.specimen) return false;
    if (record === "pending" && card.specimen) return false;
    return tokens.every((token) => text.includes(token));
  });

  const change = (key: string, value: string) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history[key === "q" ? "replaceState" : "pushState"](null, "", url);
    window.dispatchEvent(new Event(stateEvent));
  };
  const clear = () => {
    window.history.pushState(null, "", window.location.pathname);
    window.dispatchEvent(new Event(stateEvent));
  };

  return (
    <>
      <section
        className="catalog-control-region model-catalog-controls"
        aria-label="3D catalog controls"
      >
        <fieldset className="model-catalog-fields" disabled={search === null}>
          <legend className="sr-only">Find a 3D model</legend>
          <label className="model-catalog-search">
            <span>Search 3D models</span>
            <input
              type="search"
              value={query}
              onChange={(event) => change("q", event.target.value)}
              placeholder="Name, family or ID"
            />
          </label>
          <label>
            <span>Specimen record</span>
            <select
              value={record === "linked" || record === "pending" ? record : ""}
              onChange={(event) => change("record", event.target.value)}
            >
              <option value="">All models</option>
              <option value="linked">Linked record</option>
              <option value="pending">Record pending</option>
            </select>
          </label>
          <label>
            <span>Sort</span>
            <select
              value={order}
              onChange={(event) =>
                change(
                  "sort",
                  event.target.value === "common" ? "" : event.target.value,
                )
              }
            >
              <option value="common">Common name</option>
              <option value="scientific">Scientific name</option>
            </select>
          </label>
        </fieldset>
        <noscript>
          <p>Enable JavaScript to search and filter the models.</p>
        </noscript>
        <div className="catalog-active-state">
          <p role="status">
            <strong>{result.length}</strong>{" "}
            {result.length === 1 ? "model" : "models"}
          </p>
          {search && (
            <button
              type="button"
              className="catalog-clear-all catalog-icon-button"
              onClick={clear}
            >
              Clear all
            </button>
          )}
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
            {result.map(({ card }) => (
              <ModelCatalogCard key={card.model.modelId} {...card} />
            ))}
          </div>
        ) : (
          <div className="catalog-empty-state">
            <h3>No 3D models match these controls.</h3>
            <button type="button" onClick={clear}>
              Clear search and filters
            </button>
          </div>
        )}
      </section>
    </>
  );
}
