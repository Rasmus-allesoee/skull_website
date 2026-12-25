"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";

import { SubjectImage } from "@/components/SubjectImage";
import type { StagePhoto, StatisticsSkull } from "@/data/collectionStatistics";
import { humanizeToken } from "@/domain/content/display";
import {
  isOutstanding,
  standingMeasures,
} from "@/domain/statistics/collection";

import { isShown, type StatisticsState, type Trends } from "./collectionState";
import { skullTip, valueText } from "./describeSkull";
import { arrange, type StageArrangement, type StageSize } from "./stageLayout";

/** Used for the prerendered page, before the browser reports a size. */
const assumedSize: StageSize = { width: 1200, height: 520 };

const share = (value: number) => Number(value.toFixed(5));

/**
 * Width the browser should load for a photograph. The visible skull is only a
 * part of the photograph, and steps keep small changes from loading it again.
 */
const loadWidth = ({ width, subjectBounds }: StagePhoto, shownWidth: number) =>
  `${Math.max(1, Math.ceil((shownWidth * width) / subjectBounds.width / 120)) * 120}px`;

export function SkullStage({
  skulls,
  visible,
  state,
  trends,
  active,
  dorsal,
  onActivate,
}: {
  /** Every photographed skull, so that filtered ones can leave and return. */
  skulls: readonly StatisticsSkull[];
  visible: ReadonlySet<string>;
  state: StatisticsState;
  trends: Trends;
  active: string | null;
  /** Whether the views from above are wanted, so that others skip them. */
  dorsal: boolean;
  onActivate: (id: string | null) => void;
}) {
  const { view, measure, against } = state;
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(assumedSize);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width && height)
        setSize({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  const shown = useMemo(
    () =>
      skulls.filter(
        (skull) => visible.has(skull.id) && isShown(skull, { view, measure }),
      ),
    [skulls, visible, view, measure],
  );
  const arrangement = useMemo(
    () => arrange(view, shown, size, { measure, against, trends, all: skulls }),
    [view, shown, size, measure, against, trends, skulls],
  );
  const { boxes } = arrangement;

  return (
    <div
      ref={stage}
      className="skull-stage"
      data-view={view}
      data-unnamed={!arrangement.named || undefined}
      data-active={(active !== null && active in boxes) || undefined}
    >
      <StageAxes
        key={view}
        arrangement={arrangement}
        size={size}
        state={state}
      />
      <ul aria-label={`${shown.length} skulls in this picture`}>
        {skulls.map((skull, index) => {
          const box = boxes[skull.id];
          // A skull that leaves sinks below the middle of the floor.
          const { x, y, width, height } = box ?? {
            x: size.width / 2 - 20,
            y: size.height,
            width: 40,
            height: 30,
          };
          const standing =
            view === "species" ? skull.standings[measure] : undefined;
          const text = box ? valueText(skull, state, trends) : "";
          return (
            <li
              key={skull.id}
              data-skull={skull.id}
              data-hidden={!box || undefined}
              data-current={active === skull.id || undefined}
              data-unusual={
                (standing && isOutstanding(standing, against)) || undefined
              }
              data-young={standing?.againstAdults || undefined}
              inert={!box}
              style={
                {
                  "--x": share(x / size.width),
                  "--y": share(y / size.height),
                  "--w": share(width / size.width),
                  "--h": share(height / size.height),
                  "--order": index,
                } as CSSProperties
              }
            >
              <StageLink
                skull={skull}
                view={view}
                label={text}
                note={box ? skullTip(skull, state, trends) : undefined}
                active={active === skull.id}
                onActivate={onActivate}
              >
                <span className="stage-photo">
                  <SubjectImage
                    asset={skull.photos.lateral}
                    loading="eager"
                    sizes={loadWidth(
                      skull.photos.lateral,
                      view === "shape" ? 80 : width,
                    )}
                    className="is-lateral"
                  />
                  {dorsal && skull.photos.dorsal && (
                    <SubjectImage
                      asset={skull.photos.dorsal}
                      loading="eager"
                      sizes={loadWidth(
                        skull.photos.dorsal,
                        view === "shape" ? width : 80,
                      )}
                      className="is-dorsal"
                    />
                  )}
                </span>
                <span className="stage-caption">
                  <b>{skull.name}</b>
                  <span className="visually-hidden">
                    , {skull.id}
                    {view === "species" ? ", larger than " : ", "}
                  </span>
                  <small>{text}</small>
                </span>
              </StageLink>
            </li>
          );
        })}
      </ul>
      <StagePoints
        key={`${view}-points`}
        arrangement={arrangement}
        size={size}
        joined={view === "weight"}
        active={active}
      />
      {!arrangement.named && active === null && (
        <p className="stage-hint">Point at or tap a skull to name it</p>
      )}
      {shown.length === 0 && (
        <p className="stage-empty">No skull matches these filters.</p>
      )}
    </div>
  );
}

function StageLink({
  skull,
  view,
  label,
  note,
  active,
  onActivate,
  children,
}: {
  skull: StatisticsSkull;
  view: StatisticsState["view"];
  label: string;
  note: string | undefined;
  active: boolean;
  onActivate: (id: string | null) => void;
  children: ReactNode;
}) {
  /** Set by a touch that has not opened this skull's note before. */
  const firstTap = useRef(false);
  const shared = {
    className: "stage-link",
    "data-tip": note,
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType === "mouse") onActivate(skull.id);
    },
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType === "mouse") onActivate(null);
    },
  };
  // A visitor's own skull has no page to open.
  if (!skull.href)
    return (
      <span {...shared} role="img" aria-label={`${skull.name}: ${label}`}>
        {children}
      </span>
    );
  return (
    <a
      {...shared}
      href={view === "species" ? `${skull.href}#statistics` : skull.href}
      onPointerDown={(event) => {
        firstTap.current = event.pointerType !== "mouse" && !active;
      }}
      onClick={(event) => {
        // A first tap explains the skull and a second one opens it.
        if (!firstTap.current) return;
        firstTap.current = false;
        event.preventDefault();
        onActivate(skull.id);
      }}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) onActivate(skull.id);
      }}
      onBlur={() => onActivate(null)}
    >
      {children}
    </a>
  );
}

/** The bell curve, shelves, grid and trend lines behind the photographs. */
function StageAxes({
  arrangement,
  size: { width, height },
  state: { view, measure, against },
}: {
  arrangement: StageArrangement;
  size: StageSize;
  state: StatisticsState;
}) {
  const { floor, xTicks, yTicks, shelves, lines } = arrangement;
  const narrow = width < 640;
  const ruler = arrangement.pixelsPerMillimetre;
  const unit = narrow ? 50 : 100;
  return (
    <svg
      className="stage-axes"
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {view === "species" && (
        <BellCurve
          centre={xTicks[2]!.at}
          deviation={xTicks[3]!.at - xTicks[2]!.at}
          floor={floor}
          width={width}
          label={narrow ? "Typical range" : "Typical range · 95 in 100 skulls"}
        />
      )}
      {shelves.map((y) => (
        <line key={y} className="stage-shelf" x1={0} x2={width} y1={y} y2={y} />
      ))}
      {ruler && (
        <g
          className="stage-ruler"
          transform={`translate(${width - unit * ruler - 40} ${narrow ? 18 : 20})`}
        >
          <path d={`M0 -6v6h${unit * ruler}v-6`} />
          <text x={(unit * ruler) / 2} y={-9} textAnchor="middle">
            {unit / 10} cm
          </text>
        </g>
      )}
      {yTicks.map(({ at, label }) => (
        <g key={label}>
          <line className="stage-grid" x1={36} x2={width} y1={at} y2={at} />
          <text x={narrow ? 28 : 36} y={at + 4} textAnchor="end">
            {label}
          </text>
        </g>
      ))}
      {view === "weight" &&
        xTicks.map(({ at, label }) => (
          <line
            key={label}
            className="stage-grid"
            x1={at}
            x2={at}
            y1={0}
            y2={floor}
          />
        ))}
      {lines.map(({ slug, from, to }) => (
        <g key={slug} className="stage-trend">
          <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
          <text
            transform={`translate(${from[0] + (to[0] - from[0]) * 0.17} ${from[1] + (to[1] - from[1]) * 0.17}) rotate(${(
              (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) /
              Math.PI
            ).toFixed(2)})`}
            y={slug === "birds" ? 16 : -8}
          >
            {humanizeToken(slug)}
          </text>
        </g>
      ))}
      {xTicks.length > 0 && (
        <>
          <line
            className="stage-floor"
            x1={yTicks.length ? 36 : 0}
            x2={width}
            y1={floor}
            y2={floor}
          />
          {xTicks.map(({ at, label }) => (
            <text key={label} x={at} y={floor + 18} textAnchor="middle">
              {label}
            </text>
          ))}
          <text className="stage-axis" x={width / 2} y={floor + 38}>
            {axisTitle(view, against, standingMeasures[measure].label, narrow)}
          </text>
          {view === "species" && !narrow && (
            <>
              <text className="stage-end" x={4} y={floor + 38}>
                ← Smaller
              </text>
              <text
                className="stage-end"
                x={width - 4}
                y={floor + 38}
                textAnchor="end"
              >
                Larger →
              </text>
            </>
          )}
        </>
      )}
    </svg>
  );
}

/** The exact position of each skull, above the photographs. */
function StagePoints({
  arrangement: { boxes, points, floor },
  size: { width, height },
  joined,
  active,
}: {
  arrangement: StageArrangement;
  size: StageSize;
  /** Whether a line joins each point to its photograph. */
  joined: boolean;
  active: string | null;
}) {
  return (
    <svg
      className="stage-axes stage-points"
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {Object.entries(points).map(([id, { x, y }]) => {
        const box = boxes[id]!;
        const current = active === id || undefined;
        if (!joined)
          return (
            <line
              key={id}
              className="stage-tick"
              data-current={current}
              x1={x}
              x2={x}
              y1={floor - 6}
              y2={floor + 4}
            />
          );
        // The leader ends at the nearest edge of the photograph.
        const endX = Math.min(Math.max(x, box.x), box.x + box.width);
        const endY = Math.min(Math.max(y, box.y), box.y + box.height + 18);
        return (
          <g key={id} className="stage-point" data-current={current}>
            <line x1={x} y1={y} x2={endX} y2={endY} />
            <circle cx={x} cy={y} r={3.5} />
          </g>
        );
      })}
    </svg>
  );
}

function axisTitle(
  view: StatisticsState["view"],
  against: StatisticsState["against"],
  measure: string,
  narrow: boolean,
) {
  if (view === "weight")
    return narrow
      ? "Length (mm) and weight (g)"
      : "Skull length (mm) against skull weight (g)";
  const whom = { own: "its species", male: "males", female: "females" }[
    against
  ];
  return `${measure}: larger than this share of ${whom}`;
}

function BellCurve({
  centre,
  deviation,
  floor,
  width,
  label,
}: {
  centre: number;
  deviation: number;
  floor: number;
  width: number;
  label: string;
}) {
  const height = floor - 26;
  const curve = (from: number, to: number) => {
    const steps = 60;
    const points = Array.from({ length: steps + 1 }, (_, index) => {
      const at = from + ((to - from) * index) / steps;
      return `${(centre + at * deviation).toFixed(1)} ${(
        floor -
        height * Math.exp(-(at ** 2) / 2)
      ).toFixed(1)}`;
    });
    return `M${(centre + from * deviation).toFixed(1)} ${floor}L${points.join("L")}V${floor}Z`;
  };
  const edge = width / 2 / deviation;
  return (
    <g className="stage-bell">
      <path className="is-tail" d={curve(-edge, edge)} />
      <path className="is-typical" d={curve(-2, 2)} />
      {[-2, 2].map((at) => (
        <line
          key={at}
          x1={centre + at * deviation}
          x2={centre + at * deviation}
          y1={34}
          y2={floor}
        />
      ))}
      <text x={centre} y={15} textAnchor="middle">
        {label}
      </text>
      <path
        className="is-bracket"
        d={`M${centre - 2 * deviation} 34v-10H${centre + 2 * deviation}v10`}
      />
    </g>
  );
}
