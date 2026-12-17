"use client";

import { ExhibitIcon } from "../exhibit/ExhibitIcon";
import Image from "next/image";
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useId,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";

import { getCalibratedCanvasSize } from "@/domain/comparison/calibration";
import type {
  ComparisonView,
  SkullComparisonRecord,
  SkullComparisonView,
} from "@/domain/comparison/types";

import {
  rotatedBounds,
  arrangeComparisonLayers,
  clamp,
  comparisonWorldHeight,
  comparisonWorldPixelsPerMillimetre,
  comparisonWorldWidth,
  getFittedComparisonCamera,
  getNextLayerZ,
  maximumFieldZoom,
  minimumFieldZoom,
  type ComparisonCamera,
  type ComparisonLayerGeometry,
  type ComparisonLayerPlacement,
} from "./workbenchLayout";
import {
  arrangementValues,
  type ComparisonArrangement,
} from "./workbenchState";
import type { FieldPngBackground, FieldPngSnapshot } from "./fieldPngExport";

import { LayerTools } from "./LayerTools";
import {
  changed,
  colorMatrix,
  encodeScene,
  original,
  type Scene,
  type Edits,
} from "./fieldEdits";
const subjectMarkers = ["●", "■", "▲", "◆", "⬟"] as const;

export interface SelectedComparisonSubject {
  subject: { id: string; views: ComparisonView[] };
  record: SkullComparisonRecord;
}

export interface ComparisonFieldHandle {
  scene: () => string;
  select: (key: string) => void;
  exportPng: (background: FieldPngBackground) => Promise<Blob>;
}

interface FieldLayer extends ComparisonLayerGeometry {
  record: SkullComparisonRecord;
  media: SkullComparisonView;
}

type ActiveGesture =
  | {
      mode: "layer";
      pointerId: number;
      key: string;
      startClientX: number;
      startClientY: number;
      origin: ComparisonLayerPlacement;
      latest: ComparisonLayerPlacement;
    }
  | {
      mode: "camera";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origin: ComparisonCamera;
    }
  | {
      mode: "scale-bar";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origin: { x: number; y: number };
      latest: { x: number; y: number };
    };

export function ComparisonField({
  ref,
  selected,
  arrangement,
  difference,
  initialScene,
  onArrangementChange,
  onRemoveView,

  onClear,
}: {
  ref?: React.Ref<ComparisonFieldHandle>;
  selected: SelectedComparisonSubject[];
  arrangement: ComparisonArrangement;
  difference: [string, string] | null;
  initialScene: Scene;
  onArrangementChange: (arrangement: ComparisonArrangement) => void;
  onRemoveView: (subjectId: string, view: ComparisonView) => void;

  onClear: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef(new Map<string, HTMLElement>());
  const activeGesture = useRef<ActiveGesture | null>(null);
  const touchPointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchGesture = useRef<{
    distance: number;
    midpoint: { x: number; y: number };
    camera: ComparisonCamera;
  } | null>(null);
  const animationFrame = useRef<number | null>(null);
  const prePrintCamera = useRef<ComparisonCamera | null>(null);
  const pendingTouchLayer = useRef<{
    pointerId: number;
    key: string;
    startClientX: number;
    startClientY: number;
    origin: ComparisonLayerPlacement;
  } | null>(null);
  const [selectedLayerKey, setSelectedLayerKey] = useState<string | null>(null);
  const [showLayerLabels, setShowLayerLabels] = useState(true);
  const [showScaleBar, setShowScaleBar] = useState(false);
  const [scaleBarPosition, setScaleBarPosition] = useState({ x: 24, y: 24 });
  const [camera, setCamera] = useState<ComparisonCamera>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [edits, setEdits] = useState(initialScene.edits);
  const rawLayers = useMemo(() => buildFieldLayers(selected), [selected]);
  const layers = useMemo(
    () => rawLayers.map((l) => rotatedBounds(l, edits[l.key]?.rotation ?? 0)),
    [rawLayers, edits],
  );
  const layerSignature = layers.map(({ key }) => key).join("|");
  const [placements, setPlacements] = useState<
    Record<string, ComparisonLayerPlacement>
  >(() =>
    Object.keys(initialScene.positions).length
      ? initialScene.positions
      : arrangeComparisonLayers(
          layers,
          arrangement === "custom" ? "by-specimen" : arrangement,
          difference,
        ),
  );
  const snapshot = useMemo(
    () => encodeScene({ positions: placements, edits }),
    [placements, edits],
  );
  // Keep a saved field current on reload and Forward without a history entry per slider tick.
  useEffect(() => {
    if (
      arrangement !== "custom" &&
      !Object.keys(edits).length &&
      !window.location.search.includes("field=")
    )
      return;
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      if (snapshot) url.searchParams.set("field", snapshot);
      else url.searchParams.delete("field");
      if (url.href !== window.location.href)
        window.history.replaceState(null, "", url);
    }, 160);
    return () => clearTimeout(timer);
  }, [arrangement, edits, snapshot]);
  const [status, setStatus] = useState("");
  const printState = useRef({ camera, layers, placements, viewportSize });

  useImperativeHandle(ref, () => ({
    scene: () => snapshot,
    select: (key) => {
      setSelectedLayerKey(key);
      viewportRef.current?.scrollIntoView({ block: "nearest" });
    },
    exportPng: async (background) => {
      const snapshot: FieldPngSnapshot = {
        viewport: { ...viewportSize },
        camera: { ...camera },
        layers: layers.flatMap((layer) => {
          const placement = placements[layer.key];
          return placement
            ? [
                {
                  src: layer.media.publicPath,
                  width: layer.width,
                  height: layer.height,
                  subjectX: layer.subjectX,
                  subjectY: layer.subjectY,
                  subjectWidth: layer.subjectWidth,
                  subjectHeight: layer.subjectHeight,
                  placement: { ...placement },
                  edit: edits[layer.key] ?? original,
                  flipped: layer.media.orientation === "left",
                  subjectIndex: layer.subjectIndex,
                  label: fieldLabel(layer),
                },
              ]
            : [];
        }),
        showLabels: showLayerLabels,
        scaleBar: showScaleBar ? { ...scaleBarPosition } : null,
        background,
      };
      const { renderFieldPng } = await import("./fieldPngExport");
      return renderFieldPng(snapshot);
    },
  }));

  useEffect(() => {
    const fieldViewport = viewportRef.current;
    if (!fieldViewport) return;
    const update = () => {
      const bounds = fieldViewport.getBoundingClientRect();
      setViewportSize({ width: bounds.width, height: bounds.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(fieldViewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const fieldViewport = viewportRef.current;
    if (!fieldViewport) return;

    function handleModifiedWheel(event: globalThis.WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return;

      // React's delegated wheel handling may be passive in some browser
      // combinations. Register this listener directly so modified wheel
      // gestures reliably suppress document scroll and browser page zoom.
      event.preventDefault();
      event.stopPropagation();
      const bounds = fieldViewport!.getBoundingClientRect();
      const focalPoint = {
        x: event.clientX - bounds.left - bounds.width / 2,
        y: event.clientY - bounds.top - bounds.height / 2,
      };
      setCamera((current) => {
        const zoom = clamp(
          current.zoom * Math.exp(-event.deltaY * 0.003),
          minimumFieldZoom,
          maximumFieldZoom,
        );
        if (current.zoom === zoom) return current;
        const ratio = zoom / current.zoom;
        return {
          x: focalPoint.x - (focalPoint.x - current.x) * ratio,
          y: focalPoint.y - (focalPoint.y - current.y) * ratio,
          zoom,
        };
      });
    }

    fieldViewport.addEventListener("wheel", handleModifiedWheel, {
      passive: false,
    });
    return () =>
      fieldViewport.removeEventListener("wheel", handleModifiedWheel);
  }, []);

  // Reconcile before paint so new views never flash at stale positions.
  const [layout, setLayout] = useState({
    layerSignature,
    arrangement,
    viewportSize,
  });
  const changedViews = layout.layerSignature !== layerSignature;
  const changedPreset = layout.arrangement !== arrangement;
  if (changedViews || changedPreset || layout.viewportSize !== viewportSize) {
    setLayout({ layerSignature, arrangement, viewportSize });
    let next = placements;
    if (changedViews || changedPreset) {
      const custom = arrangement === "custom";
      const arranged = arrangeComparisonLayers(layers, arrangement, difference);
      next = custom
        ? mergeCustomPlacements(layers, placements, arranged)
        : arranged;
      setPlacements(next);
      if (changedViews)
        setEdits(
          Object.fromEntries(
            Object.entries(edits).filter(([key]) =>
              layers.some((layer) => layer.key === key),
            ),
          ),
        );
      if (changedViews || !custom) setSelectedLayerKey(null);
      setStatus(
        changedViews
          ? custom
            ? "Existing positions preserved."
            : "Fitted all active views."
          : `${formatArrangement(arrangement)} arrangement applied.`,
      );
    }
    if (
      changedViews ||
      arrangement !== "custom" ||
      layout.viewportSize !== viewportSize
    ) {
      setCamera(getFittedComparisonCamera(layers, next, viewportSize));
    }
  }
  useEffect(() => {
    function clearSelection(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented)
        setSelectedLayerKey(null);
    }
    window.addEventListener("keydown", clearSelection);
    return () => window.removeEventListener("keydown", clearSelection);
  }, []);

  useEffect(
    () => () => {
      if (animationFrame.current !== null) {
        cancelAnimationFrame(animationFrame.current);
      }
    },
    [],
  );

  useEffect(() => {
    printState.current = { camera, layers, placements, viewportSize };
  }, [camera, layers, placements, viewportSize]);

  useEffect(() => {
    function fitForPrint() {
      const current = printState.current;
      prePrintCamera.current = current.camera;
      setCamera(
        getFittedComparisonCamera(
          current.layers,
          current.placements,
          current.viewportSize,
        ),
      );
    }

    function restoreAfterPrint() {
      if (prePrintCamera.current) {
        setCamera(prePrintCamera.current);
      }
      prePrintCamera.current = null;
    }

    window.addEventListener("beforeprint", fitForPrint);
    window.addEventListener("afterprint", restoreAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", fitForPrint);
      window.removeEventListener("afterprint", restoreAfterPrint);
    };
  }, []);

  function fitAll(message = "All active views fitted in the field.") {
    setCamera(getFittedComparisonCamera(layers, placements, viewportSize));
    setStatus(message);
  }

  function resetLayout() {
    const preset = arrangement === "custom" ? "by-specimen" : arrangement;
    if (arrangement !== preset) onArrangementChange(preset);
    const arranged = arrangeComparisonLayers(rawLayers, preset, difference);
    setPlacements(arranged);
    setSelectedLayerKey(null);
    setEdits({});
    setCamera(getFittedComparisonCamera(rawLayers, arranged, viewportSize));
    setStatus("Layout and image edits reset.");
  }

  function setZoom(nextZoom: number, focalPoint?: { x: number; y: number }) {
    setCamera((current) => {
      const zoom = clamp(nextZoom, minimumFieldZoom, maximumFieldZoom);
      if (!focalPoint || current.zoom === zoom) return { ...current, zoom };
      const ratio = zoom / current.zoom;
      return {
        x: focalPoint.x - (focalPoint.x - current.x) * ratio,
        y: focalPoint.y - (focalPoint.y - current.y) * ratio,
        zoom,
      };
    });
  }

  function beginScaleBarDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const position = scaleBarPosition;
    event.currentTarget.setPointerCapture(event.pointerId);
    activeGesture.current = {
      mode: "scale-bar",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origin: position,
      latest: position,
    };
    event.currentTarget.dataset.dragging = "true";
  }

  function beginCameraPan(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target;
    const layerHit =
      target instanceof Element && target.closest(".comparison-layer-hit");
    if (
      target instanceof Element &&
      (target.closest(".comparison-layer-toolbar") ||
        target.closest("[data-comparison-scale-bar]"))
    ) {
      return;
    }
    if (event.pointerType === "touch") {
      touchPointers.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
      if (touchPointers.current.size === 2) {
        pendingTouchLayer.current = null;
        const [first, second] = [...touchPointers.current.values()];
        if (first && second) {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          pinchGesture.current = {
            distance: pointDistance(first, second),
            midpoint: pointMidpoint(first, second),
            camera,
          };
          event.currentTarget.dataset.panning = "true";
        }
      }
      return;
    }
    if (layerHit) return;
    setSelectedLayerKey(null);
    if (!event.ctrlKey && !event.metaKey) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    activeGesture.current = {
      mode: "camera",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origin: camera,
    };
    event.currentTarget.dataset.panning = "true";
  }

  function beginLayerDrag(
    event: PointerEvent<HTMLButtonElement>,
    layer: FieldLayer,
  ) {
    if (event.button !== 0) return;
    const placement = placements[layer.key];
    if (!placement) return;
    if (event.pointerType === "touch") {
      setSelectedLayerKey(layer.key);
      pendingTouchLayer.current = {
        pointerId: event.pointerId,
        key: layer.key,
        startClientX: event.clientX,
        startClientY: event.clientY,
        origin: placement,
      };
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const raised = {
      ...placement,
      z: getNextLayerZ(placements),
    };
    setPlacements((current) => ({ ...current, [layer.key]: raised }));
    setSelectedLayerKey(layer.key);
    activeGesture.current = {
      mode: "layer",
      pointerId: event.pointerId,
      key: layer.key,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origin: raised,
      latest: raised,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = activeGesture.current;
    if (
      gesture?.mode === "scale-bar" &&
      gesture.pointerId === event.pointerId
    ) {
      event.preventDefault();
      const latest = clampScaleBarPosition(
        {
          x: gesture.origin.x + event.clientX - gesture.startClientX,
          y: gesture.origin.y + event.clientY - gesture.startClientY,
        },
        viewportSize,
        camera.zoom,
      );
      gesture.latest = latest;
      setScaleBarPosition(latest);
      return;
    }
    if (
      event.pointerType === "touch" &&
      touchPointers.current.has(event.pointerId)
    ) {
      touchPointers.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
      const pinch = pinchGesture.current;
      const [first, second] = [...touchPointers.current.values()];
      if (pinch && first && second) {
        event.preventDefault();
        const bounds = event.currentTarget.getBoundingClientRect();
        const midpoint = pointMidpoint(first, second);
        const distance = Math.max(1, pointDistance(first, second));
        const zoom = clamp(
          pinch.camera.zoom * (distance / Math.max(1, pinch.distance)),
          minimumFieldZoom,
          maximumFieldZoom,
        );
        const ratio = zoom / pinch.camera.zoom;
        const initialFocal = {
          x: pinch.midpoint.x - bounds.left - bounds.width / 2,
          y: pinch.midpoint.y - bounds.top - bounds.height / 2,
        };
        const currentFocal = {
          x: midpoint.x - bounds.left - bounds.width / 2,
          y: midpoint.y - bounds.top - bounds.height / 2,
        };
        setCamera({
          x: currentFocal.x - (initialFocal.x - pinch.camera.x) * ratio,
          y: currentFocal.y - (initialFocal.y - pinch.camera.y) * ratio,
          zoom,
        });
        return;
      }
      const pending = pendingTouchLayer.current;
      if (
        pending &&
        touchPointers.current.size === 1 &&
        pending.pointerId === event.pointerId
      ) {
        const deltaX = event.clientX - pending.startClientX;
        const deltaY = event.clientY - pending.startClientY;
        if (Math.hypot(deltaX, deltaY) > 8) {
          const raised = {
            ...pending.origin,
            z: getNextLayerZ(placements),
          };
          activeGesture.current = {
            mode: "layer",
            pointerId: event.pointerId,
            key: pending.key,
            startClientX: pending.startClientX,
            startClientY: pending.startClientY,
            origin: raised,
            latest: raised,
          };
          pendingTouchLayer.current = null;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          setPlacements((current) => ({
            ...current,
            [pending.key]: raised,
          }));
        }
      }
      const active = activeGesture.current;
      if (active?.mode === "layer" && active.pointerId === event.pointerId) {
        event.preventDefault();
        const latest = {
          ...active.origin,
          x:
            active.origin.x +
            (event.clientX - active.startClientX) / camera.zoom,
          y:
            active.origin.y +
            (event.clientY - active.startClientY) / camera.zoom,
        };
        active.latest = latest;
        if (animationFrame.current !== null) return;
        animationFrame.current = requestAnimationFrame(() => {
          animationFrame.current = null;
          const current = activeGesture.current;
          if (!current || current.mode !== "layer") return;
          applyLayerPosition(
            layerRefs.current.get(current.key),
            current.latest,
          );
        });
      }
      return;
    }
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.mode === "camera") {
      setCamera({
        ...gesture.origin,
        x: gesture.origin.x + event.clientX - gesture.startClientX,
        y: gesture.origin.y + event.clientY - gesture.startClientY,
      });
      return;
    }
    const latest = {
      ...gesture.origin,
      x:
        gesture.origin.x + (event.clientX - gesture.startClientX) / camera.zoom,
      y:
        gesture.origin.y + (event.clientY - gesture.startClientY) / camera.zoom,
    };
    gesture.latest = latest;
    if (animationFrame.current !== null) return;
    animationFrame.current = requestAnimationFrame(() => {
      animationFrame.current = null;
      const active = activeGesture.current;
      if (!active || active.mode !== "layer") return;
      applyLayerPosition(layerRefs.current.get(active.key), active.latest);
    });
  }

  function endPointerGesture(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") {
      touchPointers.current.delete(event.pointerId);
      if (pendingTouchLayer.current?.pointerId === event.pointerId) {
        pendingTouchLayer.current = null;
      }
      if (touchPointers.current.size < 2) {
        pinchGesture.current = null;
        delete event.currentTarget.dataset.panning;
        if (touchPointers.current.size === 1) {
          setStatus("Field pan and zoom updated.");
        }
      }
    }
    const gesture = activeGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.mode === "layer") {
      if (
        arrangement !== "custom" &&
        (gesture.latest.x !== gesture.origin.x ||
          gesture.latest.y !== gesture.origin.y)
      )
        onArrangementChange("custom");
      setPlacements((current) => ({
        ...current,
        [gesture.key]: gesture.latest,
      }));
      setStatus("Layer position updated.");
    } else if (gesture.mode === "scale-bar") {
      setScaleBarPosition(gesture.latest);
      event.currentTarget
        .querySelector<HTMLElement>("[data-comparison-scale-bar]")
        ?.removeAttribute("data-dragging");
      setStatus("Scale bar position updated.");
    }
    activeGesture.current = null;
    delete event.currentTarget.dataset.panning;
  }

  function moveLayer(key: string, deltaX: number, deltaY: number) {
    if (arrangement !== "custom") onArrangementChange("custom");
    setPlacements((current) => {
      const placement = current[key];
      if (!placement) return current;
      return {
        ...current,
        [key]: {
          ...placement,
          x: placement.x + deltaX,
          y: placement.y + deltaY,
        },
      };
    });
    setStatus("Layer position updated.");
  }

  function moveScaleBar(deltaX: number, deltaY: number) {
    setScaleBarPosition((current) =>
      clampScaleBarPosition(
        { x: current.x + deltaX, y: current.y + deltaY },
        viewportSize,
        camera.zoom,
      ),
    );
    setStatus("Scale bar position updated.");
  }

  function changeLayerStack(key: string, direction: -1 | 1) {
    setPlacements((current) => {
      const placement = current[key];
      if (!placement) return current;
      const zValues = Object.values(current).map(({ z }) => z);
      return {
        ...current,
        [key]: {
          ...placement,
          z:
            direction > 0 ? Math.max(...zValues) + 1 : Math.min(...zValues) - 1,
        },
      };
    });
    setStatus(direction > 0 ? "Layer moved forward." : "Layer moved back.");
  }

  const active = layers.find((l) => l.key === selectedLayerKey);
  const position = active && placements[active.key];
  const top =
    active && position
      ? viewportSize.height / 2 +
        camera.y +
        (position.y + active.subjectY - comparisonWorldHeight / 2) * camera.zoom
      : 0;
  const center =
    active && position
      ? viewportSize.width / 2 +
        camera.x +
        (position.x +
          active.subjectX +
          active.subjectWidth / 2 -
          comparisonWorldWidth / 2) *
          camera.zoom
      : 0;
  const worldStyle = {
    "--camera-x": `${camera.x}px`,
    "--camera-y": `${camera.y}px`,
    "--camera-zoom": camera.zoom,
    "--camera-ui-scale": 1 / camera.zoom,
    "--camera-label-gap": `${4 / camera.zoom}px`,

    "--comparison-world-width": `${comparisonWorldWidth}px`,
    "--comparison-world-height": `${comparisonWorldHeight}px`,
  } as CSSProperties;

  return (
    <section
      className="compare-field-panel"
      aria-labelledby="comparison-field-title"
    >
      <div className="compare-field-toolbar">
        <div className="compare-field-title visually-hidden">
          <p className="data-label">Shared physical scale</p>
          <h2 id="comparison-field-title">Comparison field</h2>
        </div>
        <div className="compare-field-controls" aria-label="Field controls">
          <div className="compare-field-scroll-controls">
            <label className="compare-arrangement-control">
              <span>Arrange</span>
              <select
                value={arrangement}
                onChange={(event) =>
                  onArrangementChange(
                    event.currentTarget.value as ComparisonArrangement,
                  )
                }
              >
                {arrangementValues.map((value) => (
                  <option value={value} key={value}>
                    {formatArrangement(value)}
                  </option>
                ))}
              </select>
            </label>
            <div className="compare-zoom-control">
              <span id="field-zoom-label">Field zoom</span>
              <button
                type="button"
                title="Zoom out"
                aria-label="Zoom field out"
                onClick={() => setZoom(camera.zoom - 0.1)}
              >
                −
              </button>
              <input
                aria-labelledby="field-zoom-label"
                type="range"
                min={minimumFieldZoom * 100}
                max={maximumFieldZoom * 100}
                step={5}
                value={Math.round(camera.zoom * 100)}
                onChange={(event) =>
                  setZoom(Number(event.currentTarget.value) / 100)
                }
              />
              <button
                type="button"
                title="Zoom in"
                aria-label="Zoom field in"
                onClick={() => setZoom(camera.zoom + 0.1)}
              >
                +
              </button>
              <output htmlFor="field-zoom-label">
                {Math.round(camera.zoom * 100)}%
              </output>
            </div>
            <button
              type="button"
              className="compare-zoom-reset"
              onClick={() => setZoom(1)}
            >
              100%
            </button>
            <button
              type="button"
              className="compare-fit-all"
              onClick={() => fitAll()}
            >
              Fit all
            </button>
          </div>
          <div className="field-actions">
            <button
              type="button"
              aria-label="Show 100 mm scale bar"
              title={showScaleBar ? "Hide scale bar" : "Show 100 mm scale bar"}
              aria-pressed={showScaleBar}
              onClick={() => {
                if (!showScaleBar)
                  setScaleBarPosition(
                    getScaleBarBottomLeft(viewportSize, camera.zoom),
                  );
                setShowScaleBar(!showScaleBar);
              }}
            >
              <ExhibitIcon name="scaleBar" />
            </button>
            <button
              type="button"
              aria-label="Show view labels"
              title={showLayerLabels ? "Hide view labels" : "Show view labels"}
              aria-pressed={showLayerLabels}
              onClick={() => setShowLayerLabels(!showLayerLabels)}
            >
              <ExhibitIcon name="tag" />
            </button>
            <button
              type="button"
              aria-label="Reset layout"
              title="Reset layout and image edits"
              onClick={resetLayout}
              disabled={!layers.length}
            >
              <ExhibitIcon name="restore" />
            </button>
            <button
              type="button"
              aria-label="Clear all"
              title="Clear all skulls"
              onClick={onClear}
              disabled={!layers.length}
            >
              <ExhibitIcon name="trash" />
            </button>
          </div>
        </div>
      </div>
      <div className="comparison-stage">
        <div
          ref={viewportRef}
          className="comparison-field"
          style={worldStyle}
          data-arrangement={arrangement}
          onPointerDown={beginCameraPan}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerGesture}
          onPointerCancel={endPointerGesture}
          onClick={(event) => {
            const target = event.target;
            const insideLayerInteraction =
              target instanceof Element &&
              (target.closest(".comparison-layer-hit") ||
                target.closest(".comparison-layer-toolbar") ||
                target.closest("[data-comparison-scale-bar]"));
            if (!insideLayerInteraction) {
              setSelectedLayerKey(null);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented)
              setSelectedLayerKey(null);
          }}
          tabIndex={0}
          aria-label="Interactive comparison field"
        >
          {layers.length > 0 ? (
            <div className="comparison-camera">
              <div className="comparison-world">
                {layers.map((layer) => {
                  const placement = placements[layer.key];
                  return placement ? (
                    <ComparisonFieldLayer
                      key={layer.key}
                      layer={layer}
                      placement={placement}
                      edit={edits[layer.key] ?? original}
                      zoom={camera.zoom}
                      showLabel={showLayerLabels}
                      selected={selectedLayerKey === layer.key}
                      register={(element) => {
                        if (element) layerRefs.current.set(layer.key, element);
                        else layerRefs.current.delete(layer.key);
                      }}
                      onSelect={() => setSelectedLayerKey(layer.key)}
                      onPointerDown={(event) => beginLayerDrag(event, layer)}
                      onMove={(x, y) => moveLayer(layer.key, x, y)}
                      onStack={(direction) =>
                        changeLayerStack(layer.key, direction)
                      }
                    />
                  ) : null;
                })}
              </div>
            </div>
          ) : (
            <div className="comparison-empty-state">
              <h2>Add a skull to begin</h2>
              <p>Select up to five calibrated specimens or references.</p>
            </div>
          )}
          {showScaleBar ? (
            <ComparisonScaleBar
              position={scaleBarPosition}
              zoom={camera.zoom}
              onPointerDown={beginScaleBarDrag}
              onMove={moveScaleBar}
            />
          ) : null}
        </div>
        {active && position && (
          <LayerTools
            key={active.key}
            label={fieldLabel(active)}
            x={center}
            y={top}
            below={top + active.subjectHeight * camera.zoom}
            right={center < viewportSize.width / 2}
            edit={edits[active.key] ?? original}
            onEdit={(edit) =>
              setEdits((current) => ({ ...current, [active.key]: edit }))
            }
            onStack={(d) => changeLayerStack(active.key, d)}
            onRemove={() => onRemoveView(active.subjectId, active.media.view)}
            onClose={() => setSelectedLayerKey(null)}
          />
        )}
      </div>{" "}
      <div className="comparison-field-footer">
        <details className="comparison-field-help">
          <summary>How to use the field</summary>
          <div>
            <p>
              Select a skull or its view chip to edit the image, rotate it or
              change stacking. Double-click an adjustment or press Delete to
              reset it. Drag a skull to move it. Copy link includes positions
              and edits. The camera fits each screen. Scroll normally to move
              the page. Hold Ctrl or Command while dragging empty space to pan,
              or while scrolling to zoom the field without moving the page.
            </p>
            <p>
              On touch screens, start on a skull to move it, start on empty
              field space to scroll the page, and use two fingers to navigate
              the field. The 100 mm bar shows relative image scale; your monitor
              is not calibrated as a life-size ruler.
            </p>
          </div>
        </details>
        <p className="comparison-field-status" aria-live="polite">
          {status}
        </p>
      </div>
      <ul className="comparison-print-credits" aria-label="Photograph credits">
        {layers.map((layer) => (
          <li key={layer.key}>
            Skull {layer.subjectIndex + 1} · {formatViewLabel(layer.media.view)}{" "}
            · Photograph: {layer.media.credit}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ComparisonFieldLayer({
  layer,
  placement,
  edit,
  zoom,
  selected,
  showLabel,
  register,
  onSelect,
  onPointerDown,
  onMove,
  onStack,
}: {
  layer: FieldLayer;
  placement: ComparisonLayerPlacement;
  edit: Edits;
  zoom: number;
  selected: boolean;
  showLabel: boolean;
  register: (element: HTMLElement | null) => void;
  onSelect: () => void;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onMove: (x: number, y: number) => void;
  onStack: (direction: -1 | 1) => void;
}) {
  const { media, subjectIndex } = layer;
  const filterId = useId();
  const opacity = edit.opacity;
  const rotation = {
    transformOrigin: `${layer.subjectX + layer.subjectWidth / 2}px ${layer.subjectY + layer.subjectHeight / 2}px`,
    transform: `rotate(${edit.rotation}deg)`,
  };
  const tone = changed({ ...edit, rotation: 0, opacity: 100 });

  const [imageFailed, setImageFailed] = useState(false);
  const flip = media.orientation === "left";
  const subjectX = flip
    ? media.width - media.subjectBounds.x - media.subjectBounds.width
    : media.subjectBounds.x;
  const style = {
    "--layer-x": `${placement.x}px`,
    "--layer-y": `${placement.y}px`,
    "--layer-z": placement.z,
    "--layer-width": `${layer.width}px`,
    "--layer-height": `${layer.height}px`,
    "--layer-opacity": opacity / 100,
    "--caption-left": `${layer.subjectX + layer.subjectWidth / 2}px`,
    "--caption-top": `${layer.subjectY + layer.subjectHeight}px`,
    "--caption-width": `${Math.max(58, layer.subjectWidth * zoom + 10)}px`,
    "--subject-left": `${(subjectX / media.width) * 100}%`,
    "--subject-top": `${(media.subjectBounds.y / media.height) * 100}%`,
    "--subject-width": `${(media.subjectBounds.width / media.width) * 100}%`,
    "--subject-height": `${(media.subjectBounds.height / media.height) * 100}%`,
  } as CSSProperties;
  const viewLabel = formatViewLabel(media.view);
  const label = `Skull ${subjectIndex + 1} · ${viewLabel}`;
  const accessibleLabel = `${label} · ${layer.record.label}`;

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const step = event.shiftKey ? 20 : 4;
    if (event.key === "ArrowLeft") onMove(-step, 0);
    else if (event.key === "ArrowRight") onMove(step, 0);
    else if (event.key === "ArrowUp") onMove(0, -step);
    else if (event.key === "ArrowDown") onMove(0, step);
    else if (event.key === "[") onStack(-1);
    else if (event.key === "]") onStack(1);
    else if (event.key === "Enter" || event.key === " ") {
      onSelect();
      event.currentTarget
        .closest(".comparison-stage")
        ?.querySelector<HTMLButtonElement>(".layer-actions button")
        ?.focus();
    } else return;
    event.preventDefault();
  }

  return (
    <figure
      ref={register}
      className="comparison-layer"
      style={style}
      data-comparison-layer=""
      data-selected={selected ? "true" : undefined}
      data-hidden={opacity === 0 ? "true" : undefined}
    >
      {tone && (
        <svg width="0" height="0" aria-hidden="true">
          <defs>
            <filter id={filterId} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values={colorMatrix(edit).join(" ")}
              />
            </filter>
          </defs>
        </svg>
      )}
      <div
        className="comparison-layer-image"
        style={{ ...rotation, filter: tone ? `url(#${filterId})` : undefined }}
        aria-hidden="true"
      >
        <Image
          src={media.publicPath}
          alt=""
          fill
          sizes="(max-width: 48rem) 70vw, 32rem"
          unoptimized
          // The PNG export draws the same file; one CORS request serves both.
          crossOrigin="anonymous"
          draggable={false}
          loading={subjectIndex < 2 ? "eager" : "lazy"}
          onError={() => setImageFailed(true)}
          style={{ transform: flip ? "scaleX(-1)" : undefined }}
        />
        {imageFailed ? (
          <span className="comparison-layer-image-fallback">
            Image unavailable · {formatViewLabel(media.view)}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        className="comparison-layer-hit"
        style={rotation}
        aria-label={`${accessibleLabel}. Drag or use arrow keys to move; Shift plus arrow moves farther.`}
        title={`${layer.record.label} · ${viewLabel}`}
        aria-pressed={selected}
        onFocus={onSelect}
        onClick={onSelect}
        onPointerDown={onPointerDown}
        onKeyDown={handleKeyDown}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d={media.hitPath ?? "M0 0H100V100H0Z"}
            fill="transparent"
            fillRule="nonzero"
            pointerEvents="all"
            transform={flip ? "translate(100 0) scale(-1 1)" : undefined}
          />
        </svg>
      </button>
      <svg
        className="comparison-layer-outline"
        style={{ transform: rotation.transform }}
        aria-hidden="true"
      >
        <rect width="100%" height="100%" rx={3 / zoom} fill="none" />
      </svg>
      {showLabel ? (
        <figcaption title={`${layer.record.label} · ${viewLabel}`}>
          <span
            className={`subject-marker marker-${subjectIndex + 1}`}
            aria-hidden="true"
          >
            {subjectMarkers[subjectIndex]}
          </span>
          <span>
            {layer.subjectWidth * zoom < fieldLabel(layer).length * 5.6 + 20
              ? layer.record.label
              : fieldLabel(layer)}
          </span>
        </figcaption>
      ) : null}
      {opacity === 0 ? (
        <span className="comparison-layer-hidden-note">Hidden</span>
      ) : null}
    </figure>
  );
}

function ComparisonScaleBar({
  position,
  zoom,
  onPointerDown,
  onMove,
}: {
  position: { x: number; y: number };
  zoom: number;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onMove: (x: number, y: number) => void;
}) {
  const style = {
    "--scale-bar-left": `${position.x}px`,
    "--scale-bar-top": `${position.y}px`,
    "--scale-bar-width": `${100 * comparisonWorldPixelsPerMillimetre * zoom}px`,
  } as CSSProperties;
  return (
    <div
      className="comparison-scale-bar"
      style={style}
      data-comparison-scale-bar=""
      tabIndex={0}
      role="group"
      aria-label="Movable 100 millimetre relative scale bar"
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 20 : 4;
        if (event.key === "ArrowLeft") onMove(-step, 0);
        else if (event.key === "ArrowRight") onMove(step, 0);
        else if (event.key === "ArrowUp") onMove(0, -step);
        else if (event.key === "ArrowDown") onMove(0, step);
        else return;
        event.preventDefault();
      }}
    >
      <span aria-hidden="true" />
      <strong>100 mm</strong>
    </div>
  );
}

function buildFieldLayers(selected: SelectedComparisonSubject[]): FieldLayer[] {
  return selected.flatMap(({ subject, record }, subjectIndex) =>
    subject.views.flatMap((viewName) => {
      const media = record.views.find(({ view }) => view === viewName);
      if (!media) return [];
      const measurement = record.measurements[media.calibration.measurementKey];
      const size = getCalibratedCanvasSize({
        sourceWidth: media.width,
        sourceHeight: media.height,
        calibration: media.calibration,
        measurement,
        worldPixelsPerMillimetre: comparisonWorldPixelsPerMillimetre,
      });
      return size
        ? [
            {
              key: `${record.id}:${media.view}`,
              subjectId: record.id,
              subjectIndex,
              view: media.view,
              width: size.width,
              height: size.height,
              subjectX:
                size.width *
                ((media.orientation === "left"
                  ? media.width -
                    media.subjectBounds.x -
                    media.subjectBounds.width
                  : media.subjectBounds.x) /
                  media.width),
              subjectY: size.height * (media.subjectBounds.y / media.height),
              subjectWidth:
                size.width * (media.subjectBounds.width / media.width),
              subjectHeight:
                size.height * (media.subjectBounds.height / media.height),
              record,
              media,
            },
          ]
        : [];
    }),
  );
}

function mergeCustomPlacements(
  layers: FieldLayer[],
  current: Record<string, ComparisonLayerPlacement>,
  centered: Record<string, ComparisonLayerPlacement>,
) {
  const next: Record<string, ComparisonLayerPlacement> = {};
  const activeCurrent: Record<string, ComparisonLayerPlacement> = {};
  for (const layer of layers) {
    const placement = current[layer.key];
    if (placement) activeCurrent[layer.key] = placement;
  }
  let nextZ = getNextLayerZ(activeCurrent);
  const retained = layers.filter((l) => activeCurrent[l.key]);
  let edge = retained.length
    ? Math.max(
        ...retained.map(
          (l) => activeCurrent[l.key]!.x + l.subjectX + l.subjectWidth,
        ),
      ) + 20
    : null;
  for (const layer of layers) {
    const existing = activeCurrent[layer.key];
    if (existing) {
      next[layer.key] = existing;
      continue;
    }
    const x = edge === null ? centered[layer.key]!.x : edge - layer.subjectX;
    next[layer.key] = { ...centered[layer.key]!, x, z: nextZ++ };
    edge = x + layer.subjectX + layer.subjectWidth + 20;
  }
  return next;
}

function applyLayerPosition(
  element: HTMLElement | undefined,
  placement: ComparisonLayerPlacement,
) {
  if (!element) return;
  element.style.setProperty("--layer-x", `${placement.x}px`);
  element.style.setProperty("--layer-y", `${placement.y}px`);
}

function formatArrangement(arrangement: ComparisonArrangement) {
  return arrangement
    .split("-")
    .map((word, index) =>
      index === 0 ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word,
    )
    .join(" ");
}

function formatViewLabel(view: ComparisonView) {
  return view === "mandible-dorsal"
    ? "Mandible — dorsal"
    : `${view.charAt(0).toUpperCase()}${view.slice(1)}`;
}

function fieldLabel(layer: FieldLayer) {
  return `${layer.record.label} · ${formatViewLabel(layer.media.view)}`;
}

function pointDistance(
  first: { x: number; y: number },
  second: { x: number; y: number },
) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

function pointMidpoint(
  first: { x: number; y: number },
  second: { x: number; y: number },
) {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

function getScaleBarBottomLeft(
  viewport: { width: number; height: number },
  zoom: number,
) {
  return clampScaleBarPosition(
    { x: 24, y: viewport.height - 58 },
    viewport,
    zoom,
  );
}

function clampScaleBarPosition(
  position: { x: number; y: number },
  viewport: { width: number; height: number },
  zoom: number,
) {
  const width = Math.max(
    100 * comparisonWorldPixelsPerMillimetre * zoom + 12,
    56,
  );
  return {
    x: clamp(position.x, 12, Math.max(12, viewport.width - width - 12)),
    y: clamp(position.y, 12, Math.max(12, viewport.height - 48)),
  };
}
