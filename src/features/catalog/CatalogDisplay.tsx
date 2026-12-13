import {
  canonicalViewLabels,
  canonicalViews,
  type CanonicalView,
} from "@/domain/content/types";
import { humanizeToken } from "@/domain/content/display";
import { cardSizes, type CardSize } from "./catalogState";

export function CardSizeSlider({
  size,
  onChange,
}: {
  size: CardSize;
  onChange: (size: CardSize) => void;
}) {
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
          onChange={(event) => onChange(cardSizes[event.target.valueAsNumber]!)}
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
