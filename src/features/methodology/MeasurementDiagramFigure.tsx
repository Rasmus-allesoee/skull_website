import { getImageProps } from "next/image";

import { standaloneExtensions } from "@/domain/methodology/links";
import type { MeasurementDiagram } from "@/domain/methodology/types";

/**
 * One measurement drawn on its reviewed `/methodology` diagram: the
 * registered viewport of the photograph, with only that measurement's line,
 * arrowheads and dashed landmark extensions, in brass outlined in dark. A
 * landmark line it shares with another measurement is borrowed, so the
 * measurement reads on its own (`standaloneExtensions`). The geometry is the
 * same registered SVG the Measurements page draws, so the two can never
 * disagree. The photograph is requested through the image optimizer at
 * about twice the size the figure is drawn at: `renderWidth` by
 * `renderHeight` CSS pixels, within which the viewport is contained.
 */
export function MeasurementDiagramFigure({
  diagram,
  number,
  renderWidth,
  renderHeight,
  idPrefix,
  label,
  className,
}: {
  diagram: MeasurementDiagram;
  number: number;
  renderWidth: number;
  renderHeight: number;
  /** Unique per figure on the page; it names the arrowhead marker. */
  idPrefix: string;
  /** Accessible name; omit when the figure sits inside a named control. */
  label?: string;
  className?: string;
}) {
  const occurrence = diagram.occurrences.find(
    (entry) => entry.number === number,
  );
  if (!occurrence) return null;
  const [x, y, width, height] = diagram.viewport;
  // The viewport is contained in the box, so a tall diagram is drawn
  // narrower than the box. The whole photograph is drawn at its coordinate
  // size and the viewport crops it, so the file covers its full width.
  const drawnWidth = Math.min(renderWidth, (renderHeight * width) / height);
  const imageWidth = Math.ceil((drawnWidth * diagram.coordinateWidth) / width);
  const { props } = getImageProps({
    src: diagram.publicPath,
    alt: "",
    width: imageWidth,
    height: Math.round(
      (imageWidth * diagram.coordinateHeight) / diagram.coordinateWidth,
    ),
    quality: 70,
  });
  const markerId = `${idPrefix}-arrow`;
  const [x1, y1, x2, y2] = occurrence.line;
  const viewBox = `${x} ${y} ${width} ${height}`;
  // Two layers: the photograph, and the drawing above it, whose CSS drop
  // shadow outlines the brass line in dark so it reads on pale bone. A CSS
  // filter on an inner SVG element is not supported everywhere, so the
  // drawing is its own outer SVG with the same viewBox.
  return (
    <span
      className={["measurement-diagram-figure", className]
        .filter(Boolean)
        .join(" ")}
      style={{ aspectRatio: `${width} / ${height}` }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        className="measurement-diagram-figure-photo"
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        <image
          href={props.src}
          x={0}
          y={0}
          width={diagram.coordinateWidth}
          height={diagram.coordinateHeight}
          preserveAspectRatio="none"
        />
      </svg>
      <svg
        className="measurement-diagram-figure-drawing"
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 12 12"
            refX="11"
            refY="6"
            markerWidth="4"
            markerHeight="4"
            markerUnits="strokeWidth"
            orient="auto-start-reverse"
          >
            <path d="M 11 6 L 1 1 L 1 11 Z" />
          </marker>
        </defs>
        {standaloneExtensions(diagram, number).map((extension, index) => (
          <line
            key={index}
            className="measurement-diagram-figure-extension"
            x1={extension[0]}
            y1={extension[1]}
            x2={extension[2]}
            y2={extension[3]}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line
          className="measurement-diagram-figure-line"
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          markerStart={`url(#${markerId})`}
          markerEnd={`url(#${markerId})`}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}
