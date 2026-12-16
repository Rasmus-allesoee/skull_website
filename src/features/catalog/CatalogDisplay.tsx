import { useEffect } from "react";
import type { TaxonomyNode } from "@/domain/catalog/queries";
import { ClassIcon } from "./CatalogControlIcons";
import { useLayoutEffect, useRef, type RefObject } from "react";
import {
  canonicalViewLabels,
  canonicalViews,
  type CanonicalView,
} from "@/domain/content/types";
import { humanizeToken } from "@/domain/content/display";
import { cardSizes, type CardSize } from "./catalogState";

export function CardSizeSlider({
  size,
  controlsRef,
  workspaceRef,
  onChange,
}: {
  size: CardSize;
  controlsRef: RefObject<HTMLElement | null>;
  workspaceRef: RefObject<HTMLElement | null>;
  onChange: (size: CardSize) => void;
}) {
  // Keep the first visible skull in view when changing density mid-collection.
  const anchor = useRef<{ element: Element; top: number } | null>(null);
  function resizeCards(cardSize: CardSize) {
    if (cardSize === size) return;
    const edge = controlsRef.current!.getBoundingClientRect().bottom;
    const cards = workspaceRef.current!.querySelectorAll(".collection-card");
    for (const element of cards) {
      const box = element.getBoundingClientRect();
      if (box.bottom > edge + box.height * 0.5) {
        anchor.current = { element, top: box.top };
        break;
      }
    }
    onChange(cardSize);
  }
  useLayoutEffect(() => {
    if (!anchor.current) return;
    const { element, top } = anchor.current;
    anchor.current = null;
    window.scrollBy({
      top: element.getBoundingClientRect().top - top,
      behavior: "instant",
    });
  }, [size]);

  const label = humanizeToken(size);
  return (
    <label className="card-size-slider" title={`Card size · ${label}`}>
      <span className="visually-hidden">Card size</span>
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="M1 1h4v4H1zM7 1h4v4H7zM13 1h4v4h-4zM1 7h4v4H1zM7 7h4v4H7zM13 7h4v4h-4zM1 13h4v4H1zM7 13h4v4H7zM13 13h4v4h-4z" />
      </svg>
      <span className="card-size-track">
        <input
          type="range"
          min="0"
          max={cardSizes.length - 1}
          step="1"
          value={cardSizes.indexOf(size)}
          aria-valuetext={label}
          onChange={(event) =>
            resizeCards(cardSizes[event.target.valueAsNumber]!)
          }
        />
        <span className="card-size-label" aria-hidden="true">
          {label}
        </span>
      </span>
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="M1 1h7v7H1zM10 1h7v7h-7zM1 10h7v7H1zM10 10h7v7h-7z" />
      </svg>
    </label>
  );
}

export function CatalogPhotoSelect({
  view,
  onChange,
}: {
  view: CanonicalView;
  onChange: (view: CanonicalView) => void;
}) {
  return (
    <label
      className="catalog-photo-select"
      title="Change the photograph on every card"
    >
      <svg
        className="catalog-control-icon"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
      <select
        aria-label="Photograph view"
        value={view}
        onChange={(event) => onChange(event.target.value as CanonicalView)}
      >
        {canonicalViews.map((key) => (
          <option key={key} value={key}>
            {key === "mandible-dorsal" ? "Mandible" : canonicalViewLabels[key]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function useCatalogToolbar(
  controlsRef: RefObject<HTMLElement | null>,
  workspaceRef: RefObject<HTMLElement | null>,
) {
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
  }, [controlsRef, workspaceRef]);
}

export function ClassPresets({
  entries,
  selected,
  change,
}: {
  entries: { node: TaxonomyNode }[];
  selected: string | null;
  change: (slug: string | null) => void;
}) {
  return (
    <div className="catalog-class-presets" aria-label="Filter by class">
      <button
        type="button"
        aria-pressed={selected === null}
        onClick={() => change(null)}
      >
        <span>All classes</span>
      </button>
      {entries.map(({ node }) => (
        <button
          type="button"
          key={node.slug}
          aria-pressed={selected === node.slug}
          title={`${node.taxonCount} ${node.taxonCount === 1 ? "taxon" : "taxa"}`}
          onClick={() => change(selected === node.slug ? null : node.slug)}
        >
          <ClassIcon slug={node.slug} />
          <span>{node.name}</span>
        </button>
      ))}
    </div>
  );
}
