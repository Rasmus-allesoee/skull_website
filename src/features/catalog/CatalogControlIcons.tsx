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
