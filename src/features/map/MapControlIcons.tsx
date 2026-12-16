export function LayersIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="m3 8 9-5 9 5-9 5-9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </svg>
  );
}

export function UncertaintyIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="8" strokeDasharray="2.5 2.5" />
    </svg>
  );
}

export function ResultsIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M8 6h13M8 12h13M8 18h13" />
      <circle cx="3.5" cy="6" r=".8" fill="currentColor" stroke="none" />
      <circle cx="3.5" cy="12" r=".8" fill="currentColor" stroke="none" />
      <circle cx="3.5" cy="18" r=".8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ResetViewIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function PinIcon() {
  return (
    <svg
      className="catalog-control-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0Z" />
      <circle cx="12" cy="10" r="2.7" />
    </svg>
  );
}
