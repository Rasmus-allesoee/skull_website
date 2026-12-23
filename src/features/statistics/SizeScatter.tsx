import { measurementDefinitions } from "@/domain/content/types";
import type { ScatterPlot } from "@/domain/statistics/compare";

const width = 440;
const height = 330;
const plot = { left: 46, right: 428, top: 14, bottom: 284 };

/** Whole-number ticks at a readable step for the axis span. */
function ticks(low: number, high: number): number[] {
  const step = [1, 2, 5, 10, 20, 50].find((size) => (high - low) / size <= 6)!;
  const first = Math.ceil(low / step) * step;
  return Array.from(
    { length: Math.floor((high - first) / step) + 1 },
    (_, index) => first + index * step,
  );
}

const sexNames = { male: "Male", female: "Female", mixed: "Sex not known" };
const boxNames = { male: "Males", female: "Females", mixed: "Both sexes" };

export function SizeScatter({
  plot: data,
  specimenId,
}: {
  plot: ScatterPlot;
  specimenId: string;
}) {
  const valuesX = [
    data.specimen.x,
    ...data.skulls.map((skull) => skull.x),
    ...data.boxes.flatMap((box) => [box.x.low, box.x.high]),
  ];
  const valuesY = [
    data.specimen.y,
    ...data.skulls.map((skull) => skull.y),
    ...data.boxes.flatMap((box) => [box.y.low, box.y.high]),
  ];
  const span = (values: number[]) => {
    const low = Math.min(...values);
    const high = Math.max(...values);
    const margin = (high - low) * 0.07;
    return { low: low - margin, high: high + margin };
  };
  const domainX = span(valuesX);
  const domainY = span(valuesY);
  const x = (value: number) =>
    plot.left +
    ((value - domainX.low) / (domainX.high - domainX.low)) *
      (plot.right - plot.left);
  const y = (value: number) =>
    plot.bottom -
    ((value - domainY.low) / (domainY.high - domainY.low)) *
      (plot.bottom - plot.top);
  const labelX = measurementDefinitions[data.x].label;
  const labelY = measurementDefinitions[data.y].label;
  const at = { x: x(data.specimen.x), y: y(data.specimen.y) };
  const labelLeft = at.x > plot.right - 90;
  const description = `${labelY} against ${labelX.toLowerCase()}. ${specimenId} is ${data.specimen.x} by ${data.specimen.y} mm.${
    data.skulls.length
      ? ` ${data.skulls.length} reference skulls are shown.`
      : ""
  } Every value is in the table below.`;
  return (
    <figure className="statistics-scatter">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={description}
      >
        {ticks(domainX.low, domainX.high).map((tick) => (
          <g key={tick}>
            <line
              className="scatter-grid"
              x1={x(tick)}
              x2={x(tick)}
              y1={plot.top}
              y2={plot.bottom}
            />
            <text x={x(tick)} y={plot.bottom + 17} textAnchor="middle">
              {tick}
            </text>
          </g>
        ))}
        {ticks(domainY.low, domainY.high).map((tick) => (
          <g key={tick}>
            <line
              className="scatter-grid"
              x1={plot.left}
              x2={plot.right}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text x={plot.left - 8} y={y(tick) + 4} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {data.boxes.map((box, index) => (
          <g key={index} className={`scatter-box is-${box.sex}`}>
            <rect
              x={x(box.x.low)}
              y={y(box.y.high)}
              width={x(box.x.high) - x(box.x.low)}
              height={y(box.y.low) - y(box.y.high)}
              rx="10"
            >
              <title>
                {`${boxNames[box.sex]}, ${box.region}: typical ${box.x.low.toFixed(1)}–${box.x.high.toFixed(1)} by ${box.y.low.toFixed(1)}–${box.y.high.toFixed(1)} mm`}
              </title>
            </rect>
            {/* Opposite corners keep the two names apart where boxes overlap. */}
            <text
              x={box.sex === "female" ? x(box.x.high) - 9 : x(box.x.low) + 9}
              y={box.sex === "female" ? y(box.y.low) - 9 : y(box.y.high) + 18}
              textAnchor={box.sex === "female" ? "end" : "start"}
            >
              {boxNames[box.sex]}
            </text>
          </g>
        ))}
        {data.skulls.map((skull, index) => (
          <circle
            key={index}
            className={`scatter-dot is-${skull.sex}`}
            cx={x(skull.x)}
            cy={y(skull.y)}
            r={data.skulls.length > 60 ? 3 : 4.5}
          >
            <title>
              {`${skull.x} by ${skull.y} mm · ${sexNames[skull.sex]} · ${skull.region}`}
            </title>
          </circle>
        ))}
        <path
          className="scatter-specimen"
          d={`M${at.x} ${at.y - 9}L${at.x + 9} ${at.y}L${at.x} ${at.y + 9}L${at.x - 9} ${at.y}Z`}
        >
          <title>{`${specimenId}: ${data.specimen.x} by ${data.specimen.y} mm`}</title>
        </path>
        <text
          className="scatter-specimen-label"
          x={at.x + (labelLeft ? -14 : 14)}
          y={at.y + 4}
          textAnchor={labelLeft ? "end" : "start"}
        >
          {specimenId}
        </text>
        <text
          className="scatter-axis"
          x={(plot.left + plot.right) / 2}
          y={height - 8}
          textAnchor="middle"
        >
          {labelX} (mm)
        </text>
        <text
          className="scatter-axis"
          transform={`translate(13 ${(plot.top + plot.bottom) / 2}) rotate(-90)`}
          textAnchor="middle"
        >
          {labelY} (mm)
        </text>
      </svg>
      <figcaption>
        {data.boxes.length > 0 && data.skulls.length > 0
          ? "Boxes show the typical size of each sex. Each dot is one skull."
          : data.boxes.length > 0
            ? "Boxes show the typical size of each group."
            : "Each dot is one reference skull."}
      </figcaption>
    </figure>
  );
}
