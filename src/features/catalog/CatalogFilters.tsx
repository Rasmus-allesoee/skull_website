"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { InfoHint } from "@/components/InfoHint";
import { humanizeToken } from "@/domain/content/display";

import {
  FacetIcon,
  FilterControlIcon,
  ResetControlIcon,
  type FacetIconName,
} from "./CatalogControlIcons";
import {
  activeFilterCount,
  clearedFeatureFilters,
  pickFeatureFilters,
  type CatalogFeatureFilters,
  type CatalogFilterBounds,
  type CatalogFilterOption,
  type CatalogFilterOptions,
  type FacetKey,
} from "./catalogFacets";

type History = "push" | "replace";

const facetGroups: Array<{
  facet: FacetKey;
  label: string;
  icon: FacetIconName;
}> = [
  { facet: "source", label: "Source", icon: "source" },
  { facet: "sex", label: "Sex", icon: "sex" },
  { facet: "age", label: "Age", icon: "age" },
  { facet: "condition", label: "Condition", icon: "condition" },
  { facet: "preparation", label: "Defleshing", icon: "preparation" },
];

/** Below this width the panel is a bottom sheet (see globals.css). */
const sheetQuery = "(max-width: 48rem)";

/**
 * The Filters button and its compact panel. Choices apply immediately: the
 * results and the live count update behind the panel, the first change in a
 * session adds one history entry and later changes replace it. On wide
 * screens the panel drops from its button; on narrow ones it is a bottom
 * sheet whose footer returns to the results.
 */
export function CatalogFilters({
  filters,
  options,
  bounds,
  resultLabel,
  notes,
  title = "Filter skulls",
  triggerRef,
  onChange,
}: {
  filters: CatalogFeatureFilters;
  options: CatalogFilterOptions;
  bounds: CatalogFilterBounds;
  /** Current result count, such as "12 taxa". */
  resultLabel: string;
  /** What a match means here; shown behind the panel's ⓘ button. */
  notes: ReactNode;
  title?: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onChange: (filters: CatalogFeatureFilters, history: History) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const changedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const id = useId();
  const active = activeFilterCount(filters);
  const current = pickFeatureFilters(filters);

  // Keep the panel under its button while the page scrolls or resizes.
  useEffect(() => {
    if (!open) return;
    const follow = () => placePanel(triggerRef.current, dialogRef.current);
    addEventListener("resize", follow);
    addEventListener("scroll", follow, { passive: true });
    return () => {
      removeEventListener("resize", follow);
      removeEventListener("scroll", follow);
    };
  }, [open, triggerRef]);

  function change(next: CatalogFeatureFilters) {
    onChange(next, changedRef.current ? "replace" : "push");
    changedRef.current = true;
  }

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="catalog-action-button catalog-icon-button catalog-filter-trigger"
        aria-label={active > 0 ? `Filters, ${active} active` : "Filters"}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-active={active > 0 || undefined}
        data-tooltip={title}
        title={title}
        onClick={() => {
          const dialog = dialogRef.current;
          if (!dialog) return;
          placePanel(triggerRef.current, dialog);
          changedRef.current = false;
          dialog.showModal();
          setOpen(true);
          // Start on the first choice rather than the ⓘ button.
          dialog.querySelector<HTMLInputElement>("input")?.focus();
        }}
      >
        <FilterControlIcon />
        <span className="catalog-control-label">Filters</span>
        {active > 0 && (
          <span className="catalog-filter-badge" aria-hidden="true">
            {active}
          </span>
        )}
      </button>
      <dialog
        ref={dialogRef}
        className="catalog-filter-panel"
        aria-labelledby={`${id}-title`}
        onClose={() => {
          setOpen(false);
          triggerRef.current?.focus();
        }}
        onClick={(event) => {
          // The frame fills the dialog, so only the backdrop targets it.
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="catalog-filter-frame">
          <header className="catalog-filter-header">
            <h2 id={`${id}-title`}>{title}</h2>
            <InfoHint topic="these filters">{notes}</InfoHint>
            <output className="catalog-filter-result">{resultLabel}</output>
            <button
              type="button"
              className="catalog-filter-reset"
              disabled={active === 0}
              onClick={() => change(clearedFeatureFilters)}
            >
              <ResetControlIcon />
              Reset
            </button>
            <button
              type="button"
              className="catalog-filter-close"
              aria-label="Close filters"
              onClick={close}
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <div className="catalog-filter-groups">
            {facetGroups.map(({ facet, label, icon }) => (
              <FacetGroup
                key={facet}
                id={`${id}-${facet}`}
                label={label}
                icon={icon}
                options={options[facet]}
                selected={current[facet]}
                onChange={(values) => change({ ...current, [facet]: values })}
              />
            ))}
            <RangeGroup
              id={`${id}-length`}
              label="Length"
              name="length"
              icon="length"
              unit="mm"
              bounds={bounds.length}
              minimum={current.lengthMin}
              maximum={current.lengthMax}
              onChange={(lengthMin, lengthMax) =>
                change({ ...current, lengthMin, lengthMax })
              }
            />
            <RangeGroup
              id={`${id}-mass`}
              label="Mass"
              name="mass"
              icon="mass"
              unit="g"
              bounds={bounds.mass}
              minimum={current.massMin}
              maximum={current.massMax}
              onChange={(massMin, massMax) =>
                change({ ...current, massMin, massMax })
              }
            />
          </div>
          <footer className="catalog-filter-footer">
            <button type="button" onClick={close}>
              Show {resultLabel}
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}

/** Drop the panel below its button, kept inside the viewport. */
function placePanel(
  trigger: HTMLElement | null,
  dialog: HTMLDialogElement | null,
) {
  if (!trigger || !dialog || matchMedia(sheetQuery).matches) return;
  const anchor = trigger.getBoundingClientRect();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  // Matches the panel's CSS width.
  const width = Math.min(34 * rem, innerWidth - rem);
  const left = Math.min(
    Math.max(rem / 2, anchor.left),
    innerWidth - width - rem / 2,
  );
  dialog.style.setProperty("--filter-left", `${left}px`);
  dialog.style.setProperty("--filter-top", `${anchor.bottom + 0.4 * rem}px`);
}

function GroupReset({
  label,
  visible,
  onClick,
}: {
  label: string;
  visible: boolean;
  onClick: () => void;
}) {
  return visible ? (
    <button
      type="button"
      className="catalog-facet-reset"
      aria-label={`Clear ${label.toLowerCase()}`}
      title={`Clear ${label.toLowerCase()}`}
      onClick={onClick}
    >
      <ResetControlIcon />
    </button>
  ) : null;
}

function FacetGroup({
  id,
  label,
  icon,
  options,
  selected,
  onChange,
}: {
  id: string;
  label: string;
  icon: FacetIconName;
  options: CatalogFilterOption[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  return (
    <div className="catalog-facet" role="group" aria-labelledby={id}>
      <span id={id} className="catalog-facet-label">
        <FacetIcon name={icon} />
        {label}
      </span>
      <div className="catalog-facet-chips">
        {options.map(({ value, count }) => {
          const checked = selected.includes(value);
          const name = humanizeToken(value);
          return (
            <label
              key={value}
              className="catalog-facet-chip"
              data-empty={(count === 0 && !checked) || undefined}
            >
              <input
                type="checkbox"
                // The pill shows "Male 3"; this reads "Male, 3 skulls".
                aria-label={`${name}, ${count} ${count === 1 ? "skull" : "skulls"}`}
                checked={checked}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...selected, value]
                      : selected.filter((item) => item !== value),
                  )
                }
              />
              <span aria-hidden="true">{name}</span>
              <small aria-hidden="true">{count}</small>
            </label>
          );
        })}
      </div>
      <GroupReset
        label={label}
        visible={selected.length > 0}
        onClick={() => onChange([])}
      />
    </div>
  );
}

function RangeGroup({
  id,
  label,
  name,
  icon,
  unit,
  bounds,
  minimum,
  maximum,
  onChange,
}: {
  id: string;
  label: string;
  name: string;
  icon: FacetIconName;
  unit: string;
  bounds: [number, number] | null;
  minimum: number | null;
  maximum: number | null;
  onChange: (minimum: number | null, maximum: number | null) => void;
}) {
  return (
    <div
      className="catalog-facet catalog-facet-range"
      role="group"
      aria-labelledby={id}
    >
      <span id={id} className="catalog-facet-label">
        <FacetIcon name={icon} />
        {label}
      </span>
      <div className="catalog-range-inputs">
        <NumberInput
          label={`Minimum ${name}`}
          placeholder={bounds ? String(bounds[0]) : "Min"}
          value={minimum}
          onChange={(value) => onChange(value, maximum)}
        />
        <span aria-hidden="true">–</span>
        <NumberInput
          label={`Maximum ${name}`}
          placeholder={bounds ? String(bounds[1]) : "Max"}
          value={maximum}
          onChange={(value) => onChange(minimum, value)}
        />
        <span className="catalog-range-unit">{unit}</span>
      </div>
      <GroupReset
        label={label}
        visible={minimum !== null || maximum !== null}
        onClick={() => onChange(null, null)}
      />
    </div>
  );
}

function NumberInput({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <input
      type="number"
      min="0"
      step="any"
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      value={value ?? ""}
      onChange={(event) => {
        const next = event.target.valueAsNumber;
        onChange(Number.isFinite(next) && next >= 0 ? next : null);
      }}
    />
  );
}
