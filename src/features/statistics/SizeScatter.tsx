"use client";

import { useRef, useState, type MouseEvent } from "react";

import { measurementDefinitions } from "@/domain/content/types";
import {
  ovalDeviations,
  type ScatterOval,
  type ScatterPlot,
  type ScatterRegion,
} from "@/domain/statistics/compare";
import { groupLabel } from "@/domain/statistics/describe";
import type { ReferenceSex } from "@/domain/statistics/types";
import { iconPaths } from "@/features/exhibit/ExhibitIcon";

import { useHideTip } from "./ChartTips";
import { formatRange, formatSkulls, formatValue, tip } from "./format";
import { sexIcons, sexNames } from "./SexLabel";

const width = 440;
const height = 380;
const plot = { left: 46, right: 428, top: 14, bottom: 334 };
const iconSize = 17;

/** Whole-number ticks at a readable step for the axis span. */
function ticks(low: number, high: number): number[] {
  const step = [1, 2, 5, 10, 20, 50].find((size) => (high - low) / size <= 6)!;
  const first = Math.ceil(low / step) * step;
  return Array.from(
    { length: Math.floor((high - first) / step) + 1 },
    (_, index) => first + index * step,
  );
}

function span(values: number[]) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const margin = (high - low) * 0.05;
  return { low: low - margin, high: high + margin };
}

/** Server and browser must print the same digits, so coordinates are rounded. */
const pixel = (value: number) => Math.round(value * 100) / 100;

const classes = (...names: (string | false)[]) =>
  names.filter(Boolean).join(" ");

const reach = (mean: number, deviation: number) => [
  mean - ovalDeviations * deviation,
  mean + ovalDeviations * deviation,
];

/** Where the sex symbol sits: males above the oval, females below it. */
const symbolSide: Record<ReferenceSex, 1 | -1> = {
  male: 1,
  female: -1,
  mixed: 1,
};

const regionName = ({ region }: ScatterRegion) => region ?? "Single skulls";

/**
 * Outline of a place: solid for the nearest, then one dash pattern each, so
 * that places stay apart without a colour of their own.
 */
const dashes = ["7 4", "2 4", "11 4 2 4", "4 3", "14 5"];
function outlines(regions: readonly ScatterRegion[]) {
  let index = 0;
  return regions.map(({ nearest, region }) =>
    nearest || region === null ? undefined : dashes[index++ % dashes.length],
  );
}

/**
 * Length against width. Every place with data keeps its position, so all
 * specimens of a species share one picture and only the emphasis moves to the
 * nearest place. The legend and the marks themselves switch a place off.
 */
export function SizeScatter({
  plot: data,
  specimenId,
}: {
  plot: ScatterPlot;
  specimenId: string;
}) {
  const { specimen, regions } = data;
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set());
  const [focus, setFocus] = useState<number | null>(null);
  const hideTip = useHideTip();
  /** The place whose tooltip a touch had already opened, if any. */
  const touched = useRef<string | null | undefined>(undefined);

  // Hidden places still count, so nothing moves when one is switched off.
  const ovals = regions.flatMap((region) => region.ovals);
  const points = regions.flatMap((region) =>
    region.samples.flatMap((sample) => sample.skulls),
  );
  const dash = outlines(regions);

  function toggle(index: number) {
    const next = new Set(hidden);
    if (!next.delete(index)) next.add(index);
    setHidden(next);
    setFocus(null);
    hideTip();
  }
  const placeOf = (target: EventTarget) =>
    (target as Element).closest("[data-place]")?.getAttribute("data-place");
  function onMarkClick(event: MouseEvent) {
    const place = placeOf(event.target);
    if (!place) return;
    // A first tap opens the tooltip and only a second one hides the place.
    if (touched.current !== undefined && touched.current !== place) return;
    toggle(Number(place));
  }
  const domainX = span([
    specimen.x,
    ...points.map((skull) => skull.x),
    ...ovals.flatMap((oval) => reach(oval.mean.x, oval.deviation.x)),
  ]);
  const domainY = span([
    specimen.y,
    ...points.map((skull) => skull.y),
    ...ovals.flatMap((oval) => reach(oval.mean.y, oval.deviation.y)),
  ]);
  const scaleX = (plot.right - plot.left) / (domainX.high - domainX.low);
  const scaleY = (plot.bottom - plot.top) / (domainY.high - domainY.low);
  const x = (value: number) =>
    pixel(plot.left + (value - domainX.low) * scaleX);
  const y = (value: number) =>
    pixel(plot.bottom - (value - domainY.low) * scaleY);

  const labelX = measurementDefinitions[data.x].label;
  const labelY = measurementDefinitions[data.y].label;
  const at = { x: x(specimen.x), y: y(specimen.y) };
  // The label goes right of the diamond unless it would hide an average there.
  const hidesMean = (side: 1 | -1) =>
    regions.some(
      (region) =>
        region.nearest &&
        region.ovals.some(({ mean }) => {
          const ahead = (x(mean.x) - at.x) * side;
          return ahead > 6 && ahead < 90 && Math.abs(y(mean.y) - at.y) < 12;
        }),
    );
  const labelLeft =
    at.x > plot.right - 90 ||
    (at.x > plot.left + 90 && hidesMean(1) && !hidesMean(-1));
  const description = `${labelY} against ${labelX.toLowerCase()}. ${specimenId} is ${specimen.x} by ${specimen.y} mm.${
    points.length ? ` ${points.length} reference skulls are shown.` : ""
  } Every value is in the table below.`;

  /** The oval's axes and tilt on screen, from its covariance. */
  const ellipse = ({ mean, deviation, correlation }: ScatterOval) => {
    const a = (deviation.x * scaleX) ** 2;
    const d = (deviation.y * scaleY) ** 2;
    const b = correlation * deviation.x * scaleX * deviation.y * scaleY;
    const middle = (a + d) / 2;
    const offset = Math.hypot((a - d) / 2, b);
    const angle = Math.atan2(2 * b, a - d) / 2;
    const minor = ovalDeviations * Math.sqrt(middle - offset);
    return {
      cx: x(mean.x),
      cy: y(mean.y),
      rx: pixel(ovalDeviations * Math.sqrt(middle + offset)),
      ry: pixel(minor),
      angle,
    };
  };
  // Larger ovals go first so that a smaller one inside stays reachable.
  const shapes = regions
    .flatMap(({ ovals, nearest }, place) =>
      hidden.has(place)
        ? []
        : ovals.map((oval) => ({
            oval,
            place,
            nearest,
            shape: ellipse(oval),
          })),
    )
    .sort((p, q) => q.shape.rx * q.shape.ry - p.shape.rx * p.shape.ry);
  const estimated = ovals.some((oval) => oval.tilt === "estimated");
  const emphasis = (place: number) =>
    focus !== null && (focus === place ? "is-focused" : "is-dimmed");

  return (
    <figure className="statistics-scatter">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={description}
        data-chart
        onPointerDown={(event) => {
          touched.current =
            event.pointerType === "mouse"
              ? undefined
              : (event.currentTarget
                  .querySelector("[data-active]")
                  ?.closest("[data-place]")
                  ?.getAttribute("data-place") ?? null);
        }}
        onClick={onMarkClick}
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
        {shapes.map(({ oval, shape, place, nearest }) => (
          <ellipse
            key={`${place}-${oval.group.sex}-${oval.group.ageLabel}`}
            className={classes(
              "scatter-oval",
              `is-${oval.group.sex}`,
              nearest && "is-nearest",
              emphasis(place),
            )}
            strokeDasharray={dash[place]}
            data-place={place}
            data-sex={oval.group.sex}
            cx={shape.cx}
            cy={shape.cy}
            rx={shape.rx}
            ry={shape.ry}
            transform={`rotate(${((-shape.angle * 180) / Math.PI).toFixed(2)} ${shape.cx} ${shape.cy})`}
            data-tip={tip(groupLabel(oval.group), {
              Length: `${formatRange(...typical(oval.mean.x, oval.deviation.x))} mm`,
              Width: `${formatRange(...typical(oval.mean.y, oval.deviation.y))} mm`,
              Average: `${formatValue(oval.mean.x)} × ${formatValue(oval.mean.y)} mm`,
              Skulls: formatSkulls(oval.group.n).replace(/ skulls?$/, ""),
              Region: oval.group.region,
            })}
          />
        ))}
        {regions.flatMap(({ samples }, place) =>
          hidden.has(place)
            ? []
            : samples.map((sample, index) => (
                <g
                  key={`${place}-${index}`}
                  className={classes(
                    "scatter-dots",
                    `is-${sample.sex}`,
                    emphasis(place),
                  )}
                  data-place={place}
                  data-sex={sample.sex}
                  data-tip-group={`${sample.sex === "mixed" ? "Sex not known" : sexNames[sample.sex]} · ${sample.region}`}
                >
                  {sample.skulls.map((skull, dot) => (
                    <circle
                      key={dot}
                      cx={x(skull.x)}
                      cy={y(skull.y)}
                      r={points.length > 60 ? 2.6 : 3.6}
                      data-tip={`${formatValue(skull.x)} × ${formatValue(skull.y)} mm`}
                    />
                  ))}
                </g>
              )),
        )}
        {shapes.map(({ oval, shape, place, nearest }) => {
          if (!nearest && focus !== place) return null;
          const side = symbolSide[oval.group.sex];
          // The end of the short axis: up and left for males.
          const away = shape.ry + iconSize * 0.75;
          const left = shape.cx - side * Math.sin(shape.angle) * away;
          const top = shape.cy - side * Math.cos(shape.angle) * away;
          return (
            <g
              key={`${place}-${oval.group.sex}-${oval.group.ageLabel}`}
              className={classes(`is-${oval.group.sex}`, emphasis(place))}
            >
              <path
                className="scatter-mean"
                d={`M${shape.cx - 5} ${shape.cy}h10M${shape.cx} ${shape.cy - 5}v10`}
              />
              <path
                className="scatter-symbol"
                d={iconPaths[sexIcons[oval.group.sex]]}
                transform={`translate(${pixel(left - iconSize / 2)} ${pixel(top - iconSize / 2)}) scale(${pixel(iconSize / 24)})`}
              />
            </g>
          );
        })}
        <path
          className="scatter-specimen"
          d={`M${at.x} ${at.y - 9}L${at.x + 9} ${at.y}L${at.x} ${at.y + 9}L${at.x - 9} ${at.y}Z`}
          data-tip={tip(specimenId, {
            Length: `${formatValue(specimen.x)} mm`,
            Width: `${formatValue(specimen.y)} mm`,
          })}
          data-tip-first
        />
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
      {regions.length > 1 && (
        <ul className="scatter-legend" aria-label="Show or hide regions">
          {regions.map((region, place) => (
            <li key={regionName(region)}>
              <button
                type="button"
                aria-pressed={!hidden.has(place)}
                onClick={() => toggle(place)}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse" && !hidden.has(place))
                    setFocus(place);
                }}
                onPointerLeave={() => setFocus(null)}
                onFocus={(event) => {
                  if (
                    event.currentTarget.matches(":focus-visible") &&
                    !hidden.has(place)
                  )
                    setFocus(place);
                }}
                onBlur={() => setFocus(null)}
              >
                <LegendMark region={region} dash={dash[place]} />
                {regionName(region)}
                {region.nearest && <small>nearest</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <figcaption>
        {[
          ovals.length > 0 && "Each oval holds about 95 in 100 skulls.",
          points.length > 0 && "Each dot is one skull.",
          estimated &&
            "The tilt is estimated where a source prints only averages.",
        ]
          .filter(Boolean)
          .join(" ")}
      </figcaption>
    </figure>
  );
}

const typical = (mean: number, deviation: number) =>
  [mean - 2 * deviation, mean + 2 * deviation] as const;

function LegendMark({
  region,
  dash,
}: {
  region: ScatterRegion;
  dash: string | undefined;
}) {
  return (
    <svg viewBox="0 0 26 14" aria-hidden="true">
      {region.region === null ? (
        [5, 13, 21].map((cx) => <circle key={cx} cx={cx} cy="7" r="2.6" />)
      ) : (
        <ellipse
          className={region.nearest ? "is-nearest" : undefined}
          cx="13"
          cy="7"
          rx="11.5"
          ry="5.8"
          strokeDasharray={dash}
        />
      )}
    </svg>
  );
}
