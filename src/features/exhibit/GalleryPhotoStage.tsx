"use client";

import {
  type ReactNode,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { ExhibitIcon } from "./ExhibitIcon";
import { canonicalViewLabels, type MediaAsset } from "@/domain/content/types";
import {
  detailZoom,
  type Frame,
  imagePointAt,
  initialZoom,
  isZoomed,
  keepPointAt,
  maximumZoom,
  minimumZoom,
  panBy,
  type Point,
  viewBoxFor,
  wheelPixels,
  wheelZoomFactor,
  zoomAt,
  zoomStep,
  type ZoomState,
} from "./stageZoom";

export type GalleryNavigation = "previous" | "next" | "first" | "last";

const swipeThreshold = 48;
const tapSlop = 12;
const doubleTapMs = 325;
const doubleTapSlop = 28;
const hintMs = 1400;
/** Share of the frame moved by one arrow key while zoomed. */
const keyPanShare = 0.12;

type Gesture =
  | {
      kind: "single";
      id: number;
      start: Point;
      last: Point;
      startedZoomed: boolean;
      /** A second finger joined; never treat it as a swipe or tap. */
      multi: boolean;
      pageZoomed: boolean;
    }
  | { kind: "pinch"; distance: number; zoom: number; anchor: Point };

/** Safari's non-standard trackpad pinch event. */
interface GestureEventLike extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

function subscribeFullscreen(change: () => void) {
  document.addEventListener("fullscreenchange", change);
  return () => document.removeEventListener("fullscreenchange", change);
}
const noSubscription = () => () => {};
function isApplePlatform() {
  const navigatorData = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  return /mac|iphone|ipad|ipod/i.test(
    navigatorData.userAgentData?.platform ?? navigator.platform ?? "",
  );
}

function distance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
function middle(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
function pageScale() {
  return window.visualViewport?.scale ?? 1;
}

/**
 * The photograph stage with direct zoom: pinch, ⌘/Ctrl-scroll, double-click
 * or double-tap, and the zoom buttons enlarge in place; drag moves the
 * enlarged picture. Plain scrolling keeps scrolling the page at 100%.
 */
export function GalleryPhotoStage({
  asset,
  commonName,
  onNavigate,
  layoutButton,
}: {
  asset: MediaAsset;
  commonName: string;
  layoutButton: ReactNode;
  onNavigate: (to: GalleryNavigation) => void;
}) {
  const fullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => !!document.fullscreenElement?.classList.contains("gallery-main"),
    () => false,
  );
  const available = useSyncExternalStore(
    noSubscription,
    () => !!document.fullscreenEnabled,
    () => false,
  );
  const [denied, setDenied] = useState(false);
  const bounds = asset.subjectBounds;
  const apple = useSyncExternalStore(
    noSubscription,
    isApplePlatform,
    () => false,
  );
  const modifier = apple ? "⌘" : "Ctrl";
  const [view, setView] = useState(() => ({
    path: asset.publicPath,
    zoom: initialZoom(bounds),
  }));
  // A new photograph always starts unzoomed.
  let zoomState = view.zoom;
  if (view.path !== asset.publicPath) {
    zoomState = initialZoom(bounds);
    setView({ path: asset.publicPath, zoom: zoomState });
  }
  const zoomed = isZoomed(zoomState);
  const [dragging, setDragging] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [pageZoomed, setPageZoomed] = useState(false);

  const stage = useRef<HTMLElement>(null);
  const picture = useRef<SVGSVGElement>(null);
  const latest = useRef(zoomState);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  const lastPointerType = useRef("mouse");
  const hintTimer = useRef(0);
  const safariPinch = useRef<{ zoom: number } | null>(null);
  const native = useRef<{
    wheel: (event: WheelEvent) => void;
    gesture: (event: GestureEventLike) => void;
  }>({ wheel: () => {}, gesture: () => {} });

  function commit(next: ZoomState) {
    latest.current = next;
    setView({ path: asset.publicPath, zoom: next });
  }
  function frame(): Frame | null {
    const box = picture.current?.getBoundingClientRect();
    return box && box.width > 0 && box.height > 0
      ? { left: box.left, top: box.top, width: box.width, height: box.height }
      : null;
  }
  function zoomTo(nextZoom: number, screen?: Point) {
    const box = frame();
    if (box) commit(zoomAt(latest.current, bounds, box, nextZoom, screen));
  }
  function reset() {
    commit(initialZoom(bounds));
  }
  function toggleDetail(screen: Point) {
    if (isZoomed(latest.current)) reset();
    else zoomTo(detailZoom, screen);
  }
  function showHint() {
    setHintVisible(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHintVisible(false), hintMs);
  }

  function handleWheel(event: WheelEvent) {
    const box = frame();
    if (!box) return;
    const delta = wheelPixels(event, window.innerHeight);
    if (event.ctrlKey || event.metaKey) {
      // Trackpad pinches arrive as ctrl-wheel; keep them off the page zoom.
      event.preventDefault();
      setHintVisible(false);
      const pinch =
        event.ctrlKey &&
        !event.metaKey &&
        event.deltaMode === 0 &&
        Math.abs(event.deltaY) < 50;
      zoomTo(latest.current.zoom * wheelZoomFactor(delta.y, pinch), {
        x: event.clientX,
        y: event.clientY,
      });
      return;
    }
    if (isZoomed(latest.current)) {
      // While enlarged, scrolling moves the picture until it reaches an edge;
      // from there the page scrolls as usual.
      const next = panBy(latest.current, bounds, box, -delta.x, -delta.y);
      const moved =
        Math.abs(next.center.x - latest.current.center.x) > 1e-3 ||
        Math.abs(next.center.y - latest.current.center.y) > 1e-3;
      if (!moved) return;
      event.preventDefault();
      commit(next);
      return;
    }
    if (Math.abs(delta.y) >= Math.abs(delta.x)) showHint();
  }
  function handleGesture(event: GestureEventLike) {
    // Touch pinches are handled through pointer events instead.
    if (pointers.current.size > 1) return;
    event.preventDefault();
    if (event.type === "gesturestart")
      safariPinch.current = { zoom: latest.current.zoom };
    else if (event.type === "gesturechange" && safariPinch.current)
      zoomTo(safariPinch.current.zoom * event.scale, {
        x: event.clientX,
        y: event.clientY,
      });
    else safariPinch.current = null;
  }

  useLayoutEffect(() => {
    latest.current = view.zoom;
    native.current = { wheel: handleWheel, gesture: handleGesture };
  });

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => native.current.wheel(event);
    const pinch = (event: Event) =>
      native.current.gesture(event as GestureEventLike);
    element.addEventListener("wheel", wheel, { passive: false });
    for (const type of ["gesturestart", "gesturechange", "gestureend"])
      element.addEventListener(type, pinch);
    const viewport = window.visualViewport;
    const followPageZoom = () => setPageZoomed(pageScale() > 1.01);
    followPageZoom();
    viewport?.addEventListener("resize", followPageZoom);
    return () => {
      element.removeEventListener("wheel", wheel);
      for (const type of ["gesturestart", "gesturechange", "gestureend"])
        element.removeEventListener(type, pinch);
      viewport?.removeEventListener("resize", followPageZoom);
      window.clearTimeout(hintTimer.current);
    };
  }, []);

  function capture(element: Element, pointerId: number) {
    try {
      element.setPointerCapture(pointerId);
    } catch {
      // Synthetic test pointers are not registered as active browser pointers.
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    lastPointerType.current = event.pointerType;
    event.currentTarget.focus({ preventScroll: true });
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    const touchLike = event.pointerType !== "mouse";
    if (pointers.current.size === 1) {
      gesture.current = {
        kind: "single",
        id: event.pointerId,
        start: point,
        last: point,
        startedZoomed: isZoomed(latest.current),
        multi: false,
        pageZoomed: pageScale() > 1.01,
      };
      if (touchLike || isZoomed(latest.current))
        capture(event.currentTarget, event.pointerId);
      if (isZoomed(latest.current)) setDragging(true);
    } else if (pointers.current.size === 2 && touchLike) {
      const box = frame();
      const [a, b] = [...pointers.current.values()] as [Point, Point];
      lastTap.current = null;
      capture(event.currentTarget, event.pointerId);
      if (!box) return;
      gesture.current = {
        kind: "pinch",
        distance: Math.max(1, distance(a, b)),
        zoom: latest.current.zoom,
        anchor: imagePointAt(latest.current, bounds, box, middle(a, b)),
      };
      setDragging(true);
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    const current = gesture.current;
    const box = frame();
    if (!current || !box) return;
    if (current.kind === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()] as [Point, Point];
      const zoom = Math.min(
        maximumZoom,
        Math.max(
          minimumZoom,
          current.zoom * (distance(a, b) / current.distance),
        ),
      );
      commit(
        keepPointAt(
          { zoom, center: latest.current.center },
          bounds,
          box,
          current.anchor,
          middle(a, b),
        ),
      );
    } else if (current.kind === "single" && current.id === event.pointerId) {
      const dx = point.x - current.last.x;
      const dy = point.y - current.last.y;
      current.last = point;
      if (isZoomed(latest.current))
        commit(panBy(latest.current, bounds, box, dx, dy));
    }
  }

  function handlePointerEnd(
    event: PointerEvent<HTMLElement>,
    cancelled: boolean,
  ) {
    if (!pointers.current.delete(event.pointerId)) return;
    const current = gesture.current;
    if (
      !cancelled &&
      current?.kind === "single" &&
      current.id === event.pointerId &&
      !current.multi &&
      event.pointerType !== "mouse"
    )
      completeTouch(current, { x: event.clientX, y: event.clientY });
    const remaining = [...pointers.current.entries()];
    if (remaining.length === 1) {
      // Lifting one finger of a pinch continues as a pan with the other.
      const [id, point] = remaining[0]!;
      gesture.current = {
        kind: "single",
        id,
        start: point,
        last: point,
        startedZoomed: true,
        multi: true,
        pageZoomed: false,
      };
    } else if (remaining.length === 0) {
      gesture.current = null;
      setDragging(false);
    }
  }

  function completeTouch(
    current: Extract<Gesture, { kind: "single" }>,
    end: Point,
  ) {
    const dx = end.x - current.start.x;
    const dy = end.y - current.start.y;
    if (
      !current.startedZoomed &&
      !current.pageZoomed &&
      Math.abs(dx) >= swipeThreshold &&
      Math.abs(dx) > Math.abs(dy) * 1.2
    ) {
      lastTap.current = null;
      onNavigate(dx < 0 ? "next" : "previous");
      return;
    }
    if (Math.hypot(dx, dy) > tapSlop || current.pageZoomed) return;
    const previous = lastTap.current;
    const now = performance.now();
    if (
      previous &&
      now - previous.at < doubleTapMs &&
      Math.hypot(end.x - previous.x, end.y - previous.y) < doubleTapSlop
    ) {
      lastTap.current = null;
      toggleDetail(end);
    } else {
      lastTap.current = { at: now, x: end.x, y: end.y };
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const box = frame();
    const enlarged = isZoomed(latest.current);
    const pan = (dx: number, dy: number) => {
      if (box) commit(panBy(latest.current, bounds, box, dx, dy));
    };
    const step = box ? box.width * keyPanShare : 0;
    const actions: Record<string, (() => void) | undefined> = {
      ArrowLeft: () => (enlarged ? pan(step, 0) : onNavigate("previous")),
      ArrowRight: () => (enlarged ? pan(-step, 0) : onNavigate("next")),
      ArrowUp: enlarged ? () => pan(0, step) : undefined,
      ArrowDown: enlarged ? () => pan(0, -step) : undefined,
      Home: () => onNavigate("first"),
      End: () => onNavigate("last"),
      "+": () => zoomTo(latest.current.zoom * zoomStep),
      "=": () => zoomTo(latest.current.zoom * zoomStep),
      "-": () => zoomTo(latest.current.zoom / zoomStep),
      "0": reset,
      Escape: enlarged ? reset : undefined,
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  const label = canonicalViewLabels[asset.view];
  const percent = Math.round(zoomState.zoom * 100);
  const atMaximum = zoomState.zoom >= maximumZoom - 1e-3;

  return (
    <>
      <figure
        ref={stage}
        className="gallery-stage"
        tabIndex={0}
        aria-label={`${commonName} gallery. Use left and right arrow keys to change view; plus and minus zoom, and 0 resets the zoom.`}
        data-zoomed={zoomed || undefined}
        data-dragging={dragging || undefined}
        data-page-zoomed={pageZoomed || undefined}
        onDoubleClick={(event) => {
          // Touch double-taps are recognised from pointer events instead.
          if (lastPointerType.current !== "mouse") return;
          event.preventDefault();
          toggleDetail({ x: event.clientX, y: event.clientY });
        }}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => handlePointerEnd(event, false)}
        onPointerCancel={(event) => handlePointerEnd(event, true)}
      >
        <div className="gallery-light" aria-hidden="true" />
        <svg
          key={asset.publicPath}
          ref={picture}
          className={`gallery-image gallery-image-${asset.view}`}
          viewBox={viewBoxFor(zoomState, bounds)}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={asset.alt}
        >
          <image
            href={asset.publicPath}
            width={asset.width}
            height={asset.height}
          />
        </svg>
        <figcaption>
          <span>{label} view</span>
          <span>Photo: {asset.credit}</span>
        </figcaption>
        <span
          className="gallery-zoom-hint"
          data-visible={hintVisible || undefined}
          aria-hidden="true"
        >
          Hold {modifier} and scroll to zoom
        </span>
      </figure>

      <div
        className="gallery-controls"
        role="group"
        aria-label="Gallery controls"
      >
        <button type="button" onClick={() => onNavigate("previous")}>
          <span aria-hidden="true">←</span>{" "}
          <span className="gallery-step-label">Previous</span>
        </button>
        <div className="gallery-zoom" role="group" aria-label="Zoom">
          <button
            type="button"
            aria-label="Zoom out"
            aria-disabled={!zoomed || undefined}
            onClick={() => zoomTo(latest.current.zoom / zoomStep)}
          >
            −
          </button>
          <output aria-live="polite" aria-label="Zoom level">
            {percent}%
          </output>
          <button
            type="button"
            aria-label="Zoom in"
            aria-disabled={atMaximum || undefined}
            onClick={() => zoomTo(latest.current.zoom * zoomStep)}
          >
            +
          </button>
          <button
            type="button"
            className="gallery-zoom-reset"
            aria-label="Reset zoom"
            aria-disabled={!zoomed || undefined}
            onClick={reset}
          >
            Reset
          </button>
        </div>
        <button type="button" onClick={() => onNavigate("next")}>
          <span className="gallery-step-label">Next</span>{" "}
          <span aria-hidden="true">→</span>
        </button>
        {layoutButton}
        {available && !denied && (
          <button
            className="gallery-fullscreen"
            type="button"
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            onClick={async (event) => {
              const main = event.currentTarget.closest(".gallery-main");
              try {
                if (fullscreen) await document.exitFullscreen();
                else await main?.requestFullscreen();
              } catch {
                setDenied(true);
              }
            }}
          >
            <ExhibitIcon name={fullscreen ? "shrink" : "fullscreen"} />
          </button>
        )}
      </div>

      <p className="gallery-hint">
        <span className="desktop-gallery-hint">
          Double-click or {modifier} + scroll to zoom · Drag to pan · ← → change
          view
        </span>
        <span className="touch-gallery-hint">
          Pinch or double-tap to zoom. Swipe to change view.
        </span>
      </p>
    </>
  );
}
