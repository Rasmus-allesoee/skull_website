const paths: Record<string, string> = {
  "before-you-begin": "M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-5",
  preparation: "M3 15l5 5 12-12a3.5 3.5 0 0 0-5-5L3 15zm8-8 5 5M3 15l-1 7 6-2",
  defleshing: "M3 6h18l-2 15H5z M6 6a6 5 0 0 1 12 0 M4 12q2-2 4 0t4 0 4 0 4 0",
  degreasing:
    "M14 14a6 6 0 1 1-12 0 6 6 0 1 1 12 0M21 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0M22 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  whitening: "M10 3q1 9 8 10-7 1-8 9-1-8-8-9 7-1 8-10zM19 2v6m-3-3h6",
  assembly: "M3 4h18v5H3z M5 9v12h14V9M10 13h4",
  references: "M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 0-5-2-10 0zM12 6v14",
  contents: "M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2",
  good: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6",
  warning: "M12 3 2 21h20zM12 10v4m0 3v.2",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 16v-5h-1m1-4v.5",
  link: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  down: "M6 9l6 6 6-6",
  right: "M4 12h16m-6-6 6 6-6 6",
  left: "M20 12H4m6-6-6 6 6 6",
  maceration:
    "M12 2C10 6 5 10 5 15a7 7 0 1 0 14 0C19 10 14 6 12 2zM9 15q0 3 3 3",
  beetles:
    "M9 7a3 3 0 0 1 6 0M6 13a6 7 0 1 1 12 0v2a6 7 0 1 1-12 0zM12 7v15M6 14H2m16 0h4M7 10 3 6m14 4 4-4M7 18l-4 3m14-3 4 3",
  burial: "M15 5l4 4 3-3-4-4zM17 7 9 15M7 12l5 5-4 4H3v-5z",
  "above-ground": "M21 3C14 7 3 3 4 15a7 7 0 0 0 8 5c8-1 9-10 9-17zM2 22l13-13",
  heat: "M10 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M13 18v-8M5 5h2M5 9h2",
  flask: "M9 3h6m-5 0v7L4 20q0 1 1 1h14q1 0 1-1L14 10V3 M8 14h8",
  teeth: "M12 5C2-1 2 9 5 13c1 2 1 8 3 8s2-7 4-7 2 7 4 7 2-6 3-8c3-4 3-14-7-8z",
};
const aliases: Record<string, string> = {
  "prep-above": "above-ground",
  "maceration-troubleshooting": "info",
  separation: "preparation",
  skinning: "preparation",
  "tissue-removal": "preparation",
  "degreaser-comparison": "degreasing",
  detergent: "degreasing",
  "ammonia-method": "flask",
  "acetone-method": "flask",
  "peroxide-bath": "maceration",
  "cream-developer": "flask",
  "adhesive-choice": "flask",
  "removing-glue": "teeth",
  mandibles: "teeth",
  storage: "assembly",
};
export function GuideIcon({ name }: { name: string }) {
  return (
    <svg
      className="prep-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d={paths[aliases[name] ?? name.replace(/^prep-/, "")] ?? paths.info}
      />
    </svg>
  );
}
