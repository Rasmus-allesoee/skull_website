import type { ReactNode } from "react";

import type { StateChip } from "./catalogFacets";

/** Removable chips for the active search, filters and sort. */
export function CatalogStateChips({
  chips,
  empty = "All published records",
  children,
}: {
  chips: StateChip[];
  empty?: string;
  /** Extra links after the chips, such as the open-rank link. */
  children?: ReactNode;
}) {
  if (chips.length === 0 && !children) {
    return <span className="catalog-default-state">{empty}</span>;
  }
  return (
    <div className="catalog-filter-chips" aria-label="Active catalog state">
      {chips.map((chip) => (
        <button key={chip.key} type="button" onClick={chip.clear}>
          {chip.label} <span aria-hidden="true">×</span>
          <span className="visually-hidden">Remove {chip.label}</span>
        </button>
      ))}
      {children}
    </div>
  );
}
