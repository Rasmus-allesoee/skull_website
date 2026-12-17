export function FilterControlIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 5h16l-6.25 7.1v5.15L10.25 19v-6.9L4 5Z" />
    </svg>
  );
}

export function ModelControlIcon({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      className={
        compact
          ? "catalog-control-icon catalog-control-label"
          : "catalog-control-icon"
      }
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" />
    </svg>
  );
}

export function TaxonomyControlIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="5" cy="12" r="2" />
      <circle cx="19" cy="5" r="2" />
      <circle cx="19" cy="12" r="2" />
      <circle cx="19" cy="19" r="2" />
      <path d="M7 12h4M11 5v14M11 5h6M11 12h6M11 19h6" />
    </svg>
  );
}

export function SortDirectionControlIcon({
  direction,
}: {
  direction: "ascending" | "descending";
}) {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {direction === "ascending" ? (
        <>
          <path d="M7 19V5M7 5 4 8M7 5l3 3" />
          <path d="M14 7h6M14 12h4M14 17h2" />
        </>
      ) : (
        <>
          <path d="M7 5v14M7 19l-3-3M7 19l3-3" />
          <path d="M14 7h2M14 12h4M14 17h6" />
        </>
      )}
    </svg>
  );
}

export function ResetControlIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 9V4m0 5h5M5.7 8a8 8 0 1 1-1.1 7.8" />
    </svg>
  );
}

const facetIconPaths = {
  source: (
    <>
      <circle cx="9" cy="8" r="3.6" />
      <path d="M2 20v-1a7 6 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 6.7M18 14q4 1 4 6" />
    </>
  ),
  date: <path d="M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2" />,
  sex: (
    <>
      <circle cx="11" cy="10" r="4.5" />
      <path d="M14.2 6.8 18.5 2.5M15 2.5h3.5V6M11 14.5V21M8 18h6" />
    </>
  ),
  age: (
    <path d="M7 3h10M7 21h10M8 3c0 4.5 4 5.5 4 9s-4 4.5-4 9M16 3c0 4.5-4 5.5-4 9s4 4.5 4 9" />
  ),
  condition: <path d="M4 17a8 8 0 1 1 16 0M12 17l3.5-4.5M4 20h16" />,
  preparation: (
    <path d="M9 3h6M10 3v6l-5.2 8.9A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-3.1L14 9V3M7.2 15h9.6" />
  ),
  length: (
    <>
      <rect x="2.5" y="8" width="19" height="8" rx="1" />
      <path d="M6.5 8v3M10.5 8v4M14.5 8v3M18.5 8v4" />
    </>
  ),
  mass: (
    <>
      <path d="M9.5 7.5a2.5 2.5 0 1 1 5 0" />
      <path d="M6.3 8h11.4l2.3 12H4L6.3 8Z" />
    </>
  ),
} as const;

export type FacetIconName = keyof typeof facetIconPaths;

/** Small line icon beside a filter group's name. */
export function FacetIcon({ name }: { name: FacetIconName }) {
  return (
    <svg
      className="catalog-facet-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {facetIconPaths[name]}
    </svg>
  );
}

/** Side profiles keep the two class shortcuts recognizable at small sizes. */
export function ClassIcon({ slug }: { slug: string }) {
  if (slug !== "mammals" && slug !== "birds") return null;
  return (
    <svg viewBox="0 0 28 24" className="catalog-class-icon" aria-hidden="true">
      {slug === "birds" ? (
        <>
          <path d="M2 19c4-3 5-6 7-11 1-3 3-5 7-5s6 2 7 5l4 2-5 1c-1 4-6 5-8 10M6 17c4-3 6-4 9-4-1 4-4 6-8 6" />
          <circle cx="18" cy="8" r="1" fill="currentColor" />
        </>
      ) : (
        <>
          <path d="M2 20c1-5 3-9 7-12L8 2l6 4 5-3-1 5 3 4 5 2-2 4-7 1-2 3M8 16l2-3M20 15l4 1" />
          <path d="m15 11 2 1" strokeWidth="2.4" />
        </>
      )}
    </svg>
  );
}
