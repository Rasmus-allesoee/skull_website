"use client";

import Image from "next/image";
import Link from "next/link";
import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { standaloneExtensions } from "@/domain/methodology/links";
import type {
  MeasurementDefinition,
  MeasurementDiagram,
  MeasurementOccurrence,
  MeasurementReference,
} from "@/domain/methodology/types";

import { ClassIcon } from "../catalog/CatalogControlIcons";
import { MeasurementPreviewDialog } from "./MeasurementPreviewDialog";
import { positionMeasurement } from "./positionMeasurement";
import { MeasurementArrow, MeasurementArrowhead } from "./MeasurementArrow";

type ActiveOccurrence = { diagramId: string; number: number };

const diagramDisplayOrder = [
  "dorsal-skull",
  "ventral-skull",
  "lateral-skull",
  "mandible-lateral",
  "canine-lengths",
] as const;

export function MeasurementReferenceBoard({
  reference,
  profile,
}: {
  profile: "mammal" | "bird";
  reference: MeasurementReference;
}) {
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [hovered, setHovered] = useState<ActiveOccurrence | null>(null);
  const [focused, setFocused] = useState<ActiveOccurrence | null>(null);
  const [touchPreview, setTouchPreview] = useState<ActiveOccurrence | null>(
    null,
  );
  const [previewDefinition, setPreviewDefinition] =
    useState<MeasurementDefinition | null>(null);
  const [detailTarget, setDetailTarget] = useState<SVGGElement | null>(null);
  const [photos, setPhotos] = useState<Set<string>>(new Set());
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const returnFocusRef = useRef<SVGGElement | null>(null);
  const detailCloseRef = useRef<HTMLButtonElement>(null);
  const detailPanelRef = useRef<HTMLElement>(null);

  const pointerStartRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const detailTitleId = useId();
  const detailDescriptionId = useId();
  const definitions = new Map(
    reference.definitions.map((definition) => [definition.number, definition]),
  );
  const detail =
    detailTarget && selectedNumber ? definitions.get(selectedNumber) : null;
  const bird = profile === "bird";
  const diagrams = bird
    ? reference.diagrams
    : [...reference.diagrams].sort(
        (first, second) =>
          diagramDisplayOrder.indexOf(
            first.id as (typeof diagramDisplayOrder)[number],
          ) -
          diagramDisplayOrder.indexOf(
            second.id as (typeof diagramDisplayOrder)[number],
          ),
      );

  function openDetails({
    number,
    trigger,
    preserveTouchPreview = false,
    focusPanel,
  }: {
    number: number;
    trigger: SVGGElement;
    preserveTouchPreview?: boolean;
    focusPanel?: boolean;
  }) {
    setSelectedNumber(number);
    setHovered(null);
    setFocused(null);
    if (!preserveTouchPreview) setTouchPreview(null);
    setDetailTarget(trigger);
    returnFocusRef.current = trigger;
    if (focusPanel)
      requestAnimationFrame(() =>
        detailCloseRef.current?.focus({ preventScroll: true }),
      );
  }

  const clearSelection = useCallback(() => {
    setSelectedNumber(null);
    setTouchPreview(null);
    setHovered(null);
    setFocused(null);
    setDetailTarget(null);
  }, []);

  function closeDetails() {
    setDetailTarget(null);
    returnFocusRef.current?.focus({ preventScroll: true });
  }
  function previewMeasurement(definition: MeasurementDefinition) {
    clearSelection();
    setPreviewDefinition(definition);
  }

  useEffect(() => {
    function handlePointerDown(event: globalThis.PointerEvent) {
      if (selectedNumber === null) return;
      if (!event.isPrimary) {
        pointerStartRef.current = null;
        return;
      }
      pointerStartRef.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
      };
    }

    function handlePointerUp(event: globalThis.PointerEvent) {
      const start = pointerStartRef.current;
      pointerStartRef.current = null;
      if (!start || start.pointerId !== event.pointerId) return;
      if (
        Math.hypot(
          event.clientX - start.clientX,
          event.clientY - start.clientY,
        ) > 10
      )
        return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest(
          ".measurement-annotation, .measurement-table-target, .measurement-detail-panel, .measurement-tooltip--touch",
        )
      )
        return;
      clearSelection();
    }

    function handlePointerCancel(event: globalThis.PointerEvent) {
      if (pointerStartRef.current?.pointerId === event.pointerId)
        pointerStartRef.current = null;
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (detailTarget) {
        event.preventDefault();
        closeDetails();
      } else if (selectedNumber !== null) {
        clearSelection();
        returnFocusRef.current?.focus({ preventScroll: true });
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("pointercancel", handlePointerCancel);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerCancel);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [clearSelection, detailTarget, selectedNumber]);

  useLayoutEffect(() => {
    const panel = detailPanelRef.current;
    if (!panel || !detailTarget) return;
    const viewport = window.visualViewport;
    const update = () => positionMeasurement(panel, detailTarget);
    update();
    window.addEventListener("resize", update);
    document.addEventListener("scroll", update, true);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", update, true);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
    };
  }, [detailTarget]);

  return (
    <>
      <section
        className="measurement-board-section"
        aria-labelledby="measurement-board-title"
      >
        <div className="measurement-board-heading">
          <h1 id="measurement-board-title">Measurement diagrams</h1>
          <nav className="measurement-classes" aria-label="Measurement class">
            <Link href="/methodology" aria-current={bird ? undefined : "page"}>
              <ClassIcon slug="mammals" /> Mammals
            </Link>
            <Link
              href="/methodology/birds"
              aria-current={bird ? "page" : undefined}
            >
              <ClassIcon slug="birds" /> Birds
            </Link>
          </nav>
          <div className="measurement-tools">
            <label>
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 6 6" />
              </svg>
              <select
                aria-label="Find a measurement"
                value=""
                onChange={(event) => {
                  const match = definitions.get(Number(event.target.value));
                  if (match) previewMeasurement(match);
                }}
              >
                <option value="" disabled>
                  Find a measurement
                </option>
                {reference.definitions.map((d) => (
                  <option key={d.number} value={d.number}>
                    {d.number}. {d.name}
                  </option>
                ))}
              </select>
            </label>
            <a href="#measurement-table-title">Definitions ↓</a>
          </div>
        </div>
        <div className="measurement-how-to">
          <nav aria-label="Diagram views">
            {diagrams.map((d) => (
              <a key={d.id} href={"#measurement-figure-" + d.id}>
                {d.title}
              </a>
            ))}
          </nav>
          <p>Choose a number to see where to measure.</p>
          <p>Tap once for the name, twice for the method.</p>
        </div>
        <div className="measurement-board" data-profile={profile}>
          {diagrams.map((diagram, index) => {
            const photoOnly = photos.has(diagram.id);
            const preview =
              !photoOnly &&
              !detailTarget &&
              resolveDiagramPreview({
                diagram,
                definitions,
                hovered,
                focused,
                touchPreview,
              });
            return (
              <figure
                className={`measurement-figure measurement-figure--${diagram.id}`}
                id={`measurement-figure-${diagram.id}`}
                key={diagram.id}
              >
                <figcaption>
                  <span>{diagram.title}</span>
                  <small>
                    {diagram.occurrences.length}{" "}
                    {diagram.occurrences.length === 1
                      ? "measurement"
                      : "measurements"}
                  </small>
                  <button
                    type="button"
                    className="measurement-photo"
                    aria-pressed={photoOnly}
                    aria-label={"Photo only for " + diagram.title}
                    onClick={() => {
                      clearSelection();
                      const next = new Set(photos);
                      if (photoOnly) next.delete(diagram.id);
                      else next.add(diagram.id);
                      setPhotos(next);
                    }}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      aria-hidden="true"
                    >
                      <rect x="3" y="4" width="18" height="16" rx="2" />
                      <circle cx="9" cy="9" r="1.6" />
                      <path d="m4 18 5-5 3 3 5-6 4 5" />
                    </svg>
                    Photo only
                  </button>
                </figcaption>
                <div className="measurement-diagram-scroll" tabIndex={0}>
                  <div
                    className="measurement-diagram-stage"
                    style={
                      {
                        "--measurement-aspect": `${diagram.viewport[2]} / ${diagram.viewport[3]}`,
                        "--measurement-layer-width": `${(diagram.coordinateWidth / diagram.viewport[2]) * 100}%`,
                        "--measurement-layer-height": `${(diagram.coordinateHeight / diagram.viewport[3]) * 100}%`,
                        "--measurement-layer-left": `${(-diagram.viewport[0] / diagram.viewport[2]) * 100}%`,
                        "--measurement-layer-top": `${(-diagram.viewport[1] / diagram.viewport[3]) * 100}%`,
                      } as CSSProperties
                    }
                  >
                    {failedImages.has(diagram.id) ? (
                      <div className="measurement-image-fallback" role="status">
                        <strong>{diagram.title} image unavailable.</strong>
                        <span>
                          The numbered definitions remain available in the table
                          below.
                        </span>
                      </div>
                    ) : (
                      <>
                        <Image
                          src={diagram.publicPath}
                          alt={diagram.alt}
                          width={diagram.coordinateWidth}
                          height={diagram.coordinateHeight}
                          priority={index === 0}
                          unoptimized
                          onError={() => {
                            setFailedImages((current) =>
                              new Set(current).add(diagram.id),
                            );
                          }}
                        />
                        {!photoOnly && (
                          <MeasurementOverlay
                            diagram={diagram}
                            bird={bird}
                            definitions={definitions}
                            selectedNumber={selectedNumber}
                            onPointerUp={(event, occurrence) => {
                              const active = {
                                diagramId: diagram.id,
                                number: occurrence.number,
                              };
                              if (
                                event.pointerType === "touch" ||
                                event.pointerType === "pen"
                              ) {
                                event.preventDefault();
                                if (
                                  touchPreview?.diagramId === diagram.id &&
                                  touchPreview.number === occurrence.number
                                ) {
                                  openDetails({
                                    number: occurrence.number,
                                    trigger: event.currentTarget,
                                    preserveTouchPreview: true,
                                  });
                                } else {
                                  setSelectedNumber(occurrence.number);
                                  setDetailTarget(null);
                                  returnFocusRef.current = event.currentTarget;
                                  setTouchPreview(active);
                                }
                                return;
                              }
                              openDetails({
                                number: occurrence.number,
                                trigger: event.currentTarget,
                              });
                            }}
                            onKeyDown={(event, occurrence) => {
                              if (event.key !== "Enter" && event.key !== " ")
                                return;
                              event.preventDefault();
                              openDetails({
                                number: occurrence.number,
                                trigger: event.currentTarget,
                                focusPanel: true,
                              });
                            }}
                            onHover={(occurrence) =>
                              setHovered(
                                occurrence
                                  ? {
                                      diagramId: diagram.id,
                                      number: occurrence.number,
                                    }
                                  : null,
                              )
                            }
                            onFocus={(occurrence) =>
                              setFocused(
                                occurrence
                                  ? {
                                      diagramId: diagram.id,
                                      number: occurrence.number,
                                    }
                                  : null,
                              )
                            }
                          />
                        )}
                      </>
                    )}
                  </div>
                </div>
                {preview ? (
                  <MeasurementTooltip
                    diagram={diagram}
                    preview={preview}
                    onViewDetails={() =>
                      returnFocusRef.current &&
                      openDetails({
                        number: preview.definition.number,
                        trigger: returnFocusRef.current,
                        preserveTouchPreview: true,
                      })
                    }
                  />
                ) : null}
              </figure>
            );
          })}
        </div>
      </section>

      <section
        className="measurement-table-section"
        aria-labelledby="measurement-table-title"
      >
        <div className="measurement-table-heading">
          <h2 id="measurement-table-title">Measurement definitions</h2>
          <a href="#measurement-board-title">↑ Diagrams</a>
        </div>
        <div className="measurement-table-intro">
          <strong>Choose a number for an illustrated view.</strong>
          <p>
            {bird
              ? reference.sourceNote
              : "These are the collection’s current measurement reference notes. They do not claim one universal protocol for every species."}
          </p>
        </div>
        <div className="measurement-table-wrap">
          <table className="measurement-reference-table">
            <caption className="visually-hidden">
              {bird ? "Bird" : "Mammal"} skull measurements and their anatomical
              landmarks
            </caption>
            <thead>
              <tr>
                <th scope="col">No.</th>
                <th scope="col">Measurement</th>
                <th scope="col">Exact landmarks / method</th>
              </tr>
            </thead>
            <tbody>
              {reference.definitions.map((definition) => (
                <tr
                  key={definition.number}
                  id={`measurement-definition-${definition.number}`}
                  data-measurement-row={definition.number}
                  data-selected={
                    (previewDefinition?.number ?? selectedNumber) ===
                    definition.number
                  }
                >
                  <td data-label="Number">
                    <button
                      type="button"
                      className="measurement-table-target"
                      aria-label={`Show measurement ${String(definition.number).padStart(2, "0")}: ${definition.name} on its reference diagram`}
                      aria-haspopup="dialog"
                      onClick={() => previewMeasurement(definition)}
                    >
                      {String(definition.number).padStart(2, "0")}
                    </button>
                  </td>
                  <th scope="row" data-label="Measurement">
                    {definition.name}
                  </th>
                  <td data-label="Exact landmarks / method">
                    {definition.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {bird && (
          <p className="measurement-sources">
            The collection’s landmarks follow the illustrated specimen. For
            comparable caliper methods, see{" "}
            <a href="https://www.oniris-nantes.fr/fileadmin/Etude/CAC/numero8/Lebe__del_C_C8.pdf#page=24">
              Lebedel, avian osteometry (M1–M8 and M20tot)
            </a>{" "}
            and{" "}
            <a href="https://pdfs.semanticscholar.org/e7c8/a4fd0e934d7afa5b831640c7aa6b966058f0.pdf#page=24">
              Mourer-Chauviré et al., bill length and depth (Table 6)
            </a>
            .
          </p>
        )}
      </section>

      {previewDefinition && (
        <MeasurementPreviewDialog
          reference={reference}
          initial={previewDefinition}
          onClose={() => setPreviewDefinition(null)}
        />
      )}
      {detail ? (
        <aside
          ref={detailPanelRef}
          className="measurement-detail-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby={detailTitleId}
          aria-describedby={detailDescriptionId}
        >
          <header>
            <span className="measurement-detail-number" aria-hidden="true">
              {String(detail.number).padStart(2, "0")}
            </span>
            <h2 id={detailTitleId}>{detail.name}</h2>
            <button
              ref={detailCloseRef}
              type="button"
              aria-label="Close measurement details"
              onClick={() => closeDetails()}
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <p id={detailDescriptionId}>{detail.description}</p>
          <button
            type="button"
            className="measurement-alone"
            onClick={() => {
              closeDetails();
              previewMeasurement(detail);
            }}
          >
            View this measurement alone ↗
          </button>
        </aside>
      ) : null}
    </>
  );
}

function MeasurementOverlay({
  bird,
  diagram,
  definitions,
  selectedNumber,
  onPointerUp,
  onKeyDown,
  onHover,
  onFocus,
}: {
  bird: boolean;
  diagram: MeasurementDiagram;
  definitions: Map<number, MeasurementDefinition>;
  selectedNumber: number | null;
  onPointerUp: (
    event: PointerEvent<SVGGElement>,
    occurrence: MeasurementOccurrence,
  ) => void;
  onKeyDown: (
    event: KeyboardEvent<SVGGElement>,
    occurrence: MeasurementOccurrence,
  ) => void;
  onHover: (occurrence: MeasurementOccurrence | null) => void;
  onFocus: (occurrence: MeasurementOccurrence | null) => void;
}) {
  const markerId = `measurement-arrow-${diagram.id}`;
  const birdLateral = bird && diagram.id === "lateral-skull";
  return (
    <svg
      className="measurement-overlay"
      viewBox={`0 0 ${diagram.coordinateWidth} ${diagram.coordinateHeight}`}
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label={`${diagram.title} interactive measurement annotations`}
    >
      <defs>
        <MeasurementArrowhead id={markerId} size={bird ? 5 : 6.5} />
      </defs>
      {diagram.occurrences.map((occurrence) => {
        const definition = definitions.get(occurrence.number)!;
        const selected = selectedNumber === occurrence.number;
        const subdued = selectedNumber !== null && !selected;
        // Keep reviewed source labels for birds and derive mammal badges from
        // the dimension itself. The original annotation coordinates stay intact.
        const [x1, y1, x2, y2] = occurrence.line;
        const [labelX, labelY] = bird
          ? occurrence.label
          : [(x1 + x2) / 2, (y1 + y2) / 2];
        const compactRing = !bird && diagram.id === "dorsal-skull";
        const extensions = selected
          ? standaloneExtensions(diagram, occurrence.number)
          : occurrence.extensions;
        const guides = occurrence.labelLeader
          ? [...extensions, occurrence.labelLeader]
          : extensions;
        const radius = bird ? (birdLateral ? 78 : 60) : compactRing ? 112 : 135;
        return (
          <g
            key={occurrence.number}
            role="button"
            tabIndex={0}
            aria-label={`Measurement ${occurrence.number}: ${definition.name}. Open details.`}
            aria-pressed={selected}
            className="measurement-annotation"
            data-diagram-id={diagram.id}
            data-measurement-number={occurrence.number}
            data-selected={selected}
            data-subdued={subdued}
            onPointerEnter={() => onHover(occurrence)}
            onPointerLeave={() => onHover(null)}
            onPointerUp={(event) => onPointerUp(event, occurrence)}
            onKeyDown={(event) => onKeyDown(event, occurrence)}
            onFocus={() => onFocus(occurrence)}
            onBlur={(event: FocusEvent<SVGGElement>) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                onFocus(null);
            }}
          >
            {guides.map((extension, index) => (
              <line
                key={index}
                className="measurement-extension"
                x1={extension[0]}
                y1={extension[1]}
                x2={extension[2]}
                y2={extension[3]}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <MeasurementArrow
              className="measurement-line"
              line={occurrence.line}
              markerId={markerId}
            />
            <line
              className="measurement-hit-line"
              x1={occurrence.line[0]}
              y1={occurrence.line[1]}
              x2={occurrence.line[2]}
              y2={occurrence.line[3]}
              vectorEffect="non-scaling-stroke"
            />
            <circle
              className="measurement-number-backdrop"
              cx={labelX}
              cy={labelY}
              r={radius}
            />
            <circle
              className="measurement-focus-ring"
              cx={labelX}
              cy={labelY}
              r={radius + (compactRing ? 18 : 20)}
              vectorEffect="non-scaling-stroke"
            />
            <text
              className="measurement-number"
              x={labelX}
              y={labelY}
              textAnchor="middle"
              dominantBaseline="central"
              aria-hidden="true"
            >
              {occurrence.number}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function resolveDiagramPreview(options: {
  diagram: MeasurementDiagram;
  definitions: Map<number, MeasurementDefinition>;
  hovered: ActiveOccurrence | null;
  focused: ActiveOccurrence | null;
  touchPreview: ActiveOccurrence | null;
}) {
  const { diagram, definitions, hovered, focused, touchPreview } = options;
  const active =
    (touchPreview?.diagramId === diagram.id && touchPreview) ||
    (focused?.diagramId === diagram.id && focused) ||
    (hovered?.diagramId === diagram.id && hovered) ||
    null;
  if (!active) return null;
  const occurrence = diagram.occurrences.find(
    ({ number }) => number === active.number,
  );
  if (!occurrence) return null;
  const definition = definitions.get(active.number);
  if (!definition) return null;
  return {
    definition,
    occurrence,
    touch:
      touchPreview?.diagramId === diagram.id &&
      touchPreview.number === active.number,
  };
}

function MeasurementTooltip({
  diagram,
  preview,
  onViewDetails,
}: {
  diagram: MeasurementDiagram;
  preview: {
    definition: MeasurementDefinition;
    occurrence: MeasurementOccurrence;
    touch: boolean;
  };
  onViewDetails: () => void;
}) {
  const tooltipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    const figure = tooltip?.closest<HTMLElement>(".measurement-figure");
    const diagramScroll = figure?.querySelector<HTMLElement>(
      ".measurement-diagram-scroll",
    );
    const stage = figure?.querySelector<HTMLElement>(
      ".measurement-diagram-stage",
    );
    const anchor = figure?.querySelector<SVGCircleElement>(
      `[data-measurement-number="${preview.occurrence.number}"] .measurement-number-backdrop`,
    );
    if (!tooltip || !figure || !diagramScroll || !stage || !anchor) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const figureRect = figure.getBoundingClientRect();
      const scrollRect = diagramScroll.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const anchorRect = anchor.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const visualViewport = window.visualViewport;
      const viewportLeft = visualViewport?.offsetLeft ?? 0;
      const viewportTop = visualViewport?.offsetTop ?? 0;
      const viewportRight =
        viewportLeft + (visualViewport?.width ?? window.innerWidth);
      const viewportBottom =
        viewportTop + (visualViewport?.height ?? window.innerHeight);
      const safe = preview.touch ? 8 : 10;
      const horizontalSafe = preview.touch ? 1 : safe;
      const area = {
        left: Math.max(
          figureRect.left + horizontalSafe,
          scrollRect.left + horizontalSafe,
          viewportLeft + horizontalSafe,
        ),
        right: Math.min(
          figureRect.right - horizontalSafe,
          scrollRect.right - horizontalSafe,
          viewportRight - horizontalSafe,
        ),
        top: Math.max(scrollRect.top + safe, viewportTop + safe),
        bottom: Math.min(scrollRect.bottom - safe, viewportBottom - safe),
      };
      const width = tooltipRect.width;
      const height = tooltipRect.height;
      const clamp = (value: number, min: number, max: number) =>
        Math.min(Math.max(value, min), Math.max(min, max));
      const fits = (left: number, top: number) =>
        left >= area.left &&
        left + width <= area.right &&
        top >= area.top &&
        top + height <= area.bottom;
      let left = figureRect.left + safe;
      let top = stageRect.bottom + safe;
      let placement = "below";

      const centerX = anchorRect.left + anchorRect.width / 2;
      const centerY = anchorRect.top + anchorRect.height / 2;
      const anchoredCandidates = [
        {
          placement: "top",
          left: centerX - width / 2,
          top: anchorRect.top - height - safe,
        },
        {
          placement: "bottom",
          left: centerX - width / 2,
          top: anchorRect.bottom + safe,
        },
        {
          placement: "left",
          left: anchorRect.left - width - safe,
          top: centerY - height / 2,
        },
        {
          placement: "right",
          left: anchorRect.right + safe,
          top: centerY - height / 2,
        },
      ];

      if (!preview.touch) {
        const candidate = anchoredCandidates.find((item) =>
          fits(item.left, item.top),
        );
        if (candidate) {
          ({ left, top, placement } = candidate);
        } else {
          const preferred = anchoredCandidates[0]!;
          left = clamp(preferred.left, area.left, area.right - width);
          top = clamp(preferred.top, area.top, area.bottom - height);
          placement = "clamped";
        }
      } else {
        const belowLeft = clamp(
          figureRect.left + 1,
          area.left,
          area.right - width,
        );
        const belowTop = stageRect.bottom;
        if (fits(belowLeft, belowTop)) {
          left = belowLeft;
          top = belowTop;
        } else {
          const candidate = anchoredCandidates.find((item) =>
            fits(item.left, item.top),
          );
          if (candidate) {
            ({ left, top, placement } = candidate);
          } else {
            left = clamp(centerX - width / 2, area.left, area.right - width);
            top = clamp(area.bottom - height, area.top, area.bottom - height);
            placement = "viewport-bottom";
          }
        }
      }

      tooltip.style.setProperty(
        "--measurement-tooltip-left",
        `${Math.round(left - figureRect.left)}px`,
      );
      tooltip.style.setProperty(
        "--measurement-tooltip-top",
        `${Math.round(top - figureRect.top)}px`,
      );
      tooltip.dataset.placement = placement;
      tooltip.dataset.positioned = "true";
    };
    const requestUpdate = () => {
      if (frame) return;
      frame = requestAnimationFrame(update);
    };

    update();
    diagramScroll.addEventListener("scroll", requestUpdate, {
      passive: true,
    });
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    window.visualViewport?.addEventListener("scroll", requestUpdate);
    window.visualViewport?.addEventListener("resize", requestUpdate);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      diagramScroll.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
      window.visualViewport?.removeEventListener("scroll", requestUpdate);
      window.visualViewport?.removeEventListener("resize", requestUpdate);
    };
  }, [diagram.id, preview.occurrence.number, preview.touch]);

  return (
    <div
      ref={tooltipRef}
      className={`measurement-tooltip measurement-tooltip--${preview.touch ? "touch" : "hover"}`}
      role="tooltip"
      id={`measurement-tooltip-${diagram.id}-${preview.definition.number}`}
      data-positioned="false"
    >
      {preview.touch ? (
        <button type="button" onClick={onViewDetails}>
          {preview.definition.number}. {preview.definition.name}
        </button>
      ) : (
        <span>
          {preview.definition.number}. {preview.definition.name}
        </span>
      )}
    </div>
  );
}
