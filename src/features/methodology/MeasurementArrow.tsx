import type { MeasurementSegment } from "@/domain/methodology/types";

export function MeasurementArrowhead({
  id,
  size,
}: {
  id: string;
  size: number;
}) {
  return (
    <marker
      id={id}
      viewBox="0 0 12 12"
      refX="11"
      refY="6"
      markerWidth={size}
      markerHeight={size}
      markerUnits="strokeWidth"
      orient="auto-start-reverse"
    >
      <path d="M 11 6 L 1 1 L 1 11 Z" />
    </marker>
  );
}

export function MeasurementArrow({
  line: [x1, y1, x2, y2],
  markerId,
  className,
}: {
  line: MeasurementSegment;
  markerId: string;
  className: string;
}) {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  // Keep the markers at the registered landmarks. The shaft starts inside
  // each head, where the head is wide enough to cover the end of the stroke.
  return (
    <g className={className}>
      {(
        [
          [x1, y1],
          [x2, y2],
        ] as const
      ).map(([x, y]) => (
        <line
          key={`${x},${y}`}
          className="measurement-arrow-shaft"
          x1={x}
          y1={y}
          x2={midX}
          y2={midY}
          markerStart={`url(#${markerId})`}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}
