// One drawing for the class filter, key and MapLibre sprite. The dark
// silhouette and pale rim keep each marker legible on light and dark tiles.
const bird = {
  color: "#96caba",
  outline:
    "M2 19 8 13C10 11 11 11 12 7.5A5.3 5.3 0 0 1 22 7L27 9 22 10.5C21 17 17 21 9 19L3 22 5 19Z",
  detail: "M18 7a1 1 0 1 0 2 0 1 1 0 1 0-2 0M8 16Q12 11 17 12Q15 16 8 16Z",
};
const mammal = {
  color: "#e5bf7d",
  outline: "M2 21Q3 15 8 10L7 2 14 6 19 3 19 8 21 12 27 14 25 19 18 19 15 23Z",
  detail: "M16 10 20 11 18 12.5 16 12ZM10 7 9 5 13 7ZM21 16 26 15 25 17Z",
};
const other = {
  color: "#e5dfcf",
  outline: "M14 2 24 12 14 22 4 12Z",
  detail: "",
};
function shape(slug: string) {
  return slug === "birds" ? bird : slug === "mammals" ? mammal : other;
}

export function ClassMarker({ slug }: { slug: string }) {
  const { color, outline, detail } = shape(slug);
  return (
    <svg viewBox="0 0 36 36" className="map-key-marker" aria-hidden="true">
      <circle
        cx="18"
        cy="18"
        r="17"
        fill={color}
        stroke="#131a17"
        strokeWidth="2"
      />
      <g transform="translate(4 6)">
        <path d={outline} fill="#131a17" />
        <path d={detail} fill={color} />
      </g>
    </svg>
  );
}

export function markerImage(slug: string) {
  const { color, outline, detail } = shape(slug);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 72;
  const context = canvas.getContext("2d")!;
  context.scale(2, 2);
  context.arc(18, 18, 17, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = "#131a17";
  context.stroke();
  context.translate(4, 6);
  context.fillStyle = "#131a17";
  context.fill(new Path2D(outline));
  context.fillStyle = color;
  context.fill(new Path2D(detail));
  return context.getImageData(0, 0, 72, 72);
}
