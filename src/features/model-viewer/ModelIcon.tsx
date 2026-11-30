const paths = {
  camera: "M3 7h4l2-3h6l2 3h4v14H3V7Zm13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  settings:
    "M9.5 3h5l.7 2.6 2.3 1.3 2.6-.7 2.5 4.3-1.9 1.9v2.6l1.9 1.9-2.5 4.3-2.6-.7-2.3 1.3-.7 2.6h-5l-.7-2.6-2.3-1.3-2.6.7-2.5-4.3 1.9-1.9v-2.6L.9 10.5l2.5-4.3 2.6.7 2.3-1.3L9 3Z",
  expand: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",
  collapse: "M3 8h5V3m13 5h-5V3M8 21v-5H3m13 5v-5h5",
  appearance: "M12 3 3 8v9l9 5 9-5V8l-9-5Zm0 10L3 8m9 5 9-5m-9 5v9",
  lighting:
    "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  effects:
    "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3ZM20 2v4m-2-2h4",
  display: "M3 4h18v13H3V4Zm9 13v4m-4 0h8",
  texture: "M3 4h18v16H3V4Zm0 12 5-5 4 4 3-3 6 6m-5-9h.01",
  reset: "M3 10a9 9 0 1 1 1 7M3 4v6h6",
  target:
    "M12 2v6m0 8v6M2 12h6m8 0h6m-3 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM12 12h.01",
  help: "M9 9a3 3 0 1 1 4.5 2.6c-1 .5-1.5 1-1.5 2.4m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  info: "M12 11v6m0-10h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  close: "m6 6 12 12M6 18 18 6",
  anatomy: "M3 9c2-4 7-5 11-4l7 3-3 3H8M8 11l-3 2 2 4 13-2m-9-4h.01",
} as const;

export function ModelIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      className="model-icon"
      viewBox="0 0 24 26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
      {name === "settings" && <circle cx="12" cy="13" r="3" />}
    </svg>
  );
}
