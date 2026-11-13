"use client";

import Image from "next/image";
import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";

import type { ModelRecord, Point3 } from "@/domain/models/model";
import { ViewerControls } from "./ViewerControls";
import { defaultSettings, type CameraAction } from "./settings";
import type { ModelRuntimeProps } from "./ModelRuntime";

type RuntimeComponent = React.ComponentType<ModelRuntimeProps>;
const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

class RenderBoundary extends Component<
  { children: React.ReactNode; onFailure: (message: string) => void },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error) {
    this.props.onFailure(
      `The graphics viewer could not continue: ${error.message}`,
    );
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function ModelViewer({
  model,
  maintenance = false,
}: {
  model: ModelRecord;
  maintenance?: boolean;
}) {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    clientReady,
    serverReady,
  );
  const [Runtime, setRuntime] = useState<RuntimeComponent | null>(null);
  const [settings, setSettings] = useState(defaultSettings);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [showSettings, setShowSettings] = useState(true);
  const [cameraCommand, setCameraCommand] = useState({
    action: "reset" as CameraAction,
    serial: 0,
  });
  const [rotation, setRotation] = useState<Point3>([0, 0, 0]);
  const [landmarks, setLandmarks] = useState<Point3[]>([]);
  const [calibrationConfirmed, setCalibrationConfirmed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const loadButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const originScroll = useRef(0);
  const ready = phase === "ready";

  useEffect(() => {
    if (ready && document.activeElement === document.body)
      root.current?.querySelector<HTMLElement>(".model-stage")?.focus();
  }, [ready]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!expanded) return;
    originScroll.current = window.scrollY;
    const returnButton = expandButton.current;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const inertSiblings: { element: HTMLElement; previous: boolean }[] = [];
    let ancestor: HTMLElement | null = root.current;
    while (ancestor?.parentElement) {
      for (const sibling of ancestor.parentElement.children)
        if (sibling instanceof HTMLElement && sibling !== ancestor) {
          inertSiblings.push({ element: sibling, previous: sibling.inert });
          sibling.setAttribute("inert", "");
        }
      if (ancestor.parentElement === document.body) break;
      ancestor = ancestor.parentElement;
    }
    root.current?.querySelector<HTMLElement>(".model-stage")?.focus();
    const close = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.fullscreenElement) void document.exitFullscreen();
        setExpanded(false);
        returnButton?.focus();
      } else if (e.key === "Tab" && root.current) {
        const focusable = [
          ...root.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]',
          ),
        ].filter((node) => node.getClientRects().length);
        const first = focusable[0],
          last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", close);
    const change = () => {
      if (!document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", change);
    return () => {
      document.body.style.overflow = oldOverflow;
      inertSiblings.forEach(({ element, previous }) => {
        if (previous) element.setAttribute("inert", "");
        else element.removeAttribute("inert");
      });
      document.removeEventListener("keydown", close);
      document.removeEventListener("fullscreenchange", change);
      window.scrollTo(0, originScroll.current);
      returnButton?.focus();
    };
  }, [expanded]);

  const onPhase = useCallback((next: string, percent: number | null = null) => {
    setPhase(next);
    setProgress(percent);
  }, []);
  const onFailure = useCallback((message: string) => {
    setError(message);
    setPhase("error");
  }, []);
  const pauseRotation = useCallback(() => {
    setSettings((previous) =>
      previous.autoRotate ? { ...previous, autoRotate: false } : previous,
    );
  }, []);
  const pick = useCallback((point: Point3) => {
    setLandmarks((previous) =>
      previous.length >= 2 ? [point] : [...previous, point],
    );
    setCalibrationConfirmed(false);
  }, []);
  function command(action: CameraAction) {
    pauseRotation();
    setCameraCommand((previous) => ({ action, serial: previous.serial + 1 }));
  }
  async function activate() {
    setError(null);
    setPhase("loading-viewer");
    try {
      const runtimeModule = await import("./ModelRuntime");
      setRuntime(() => runtimeModule.ModelRuntime);
    } catch {
      onFailure(
        "The 3D viewer could not be loaded. Check your connection and try again.",
      );
    }
  }
  async function expand() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setExpanded(false);
      expandButton.current?.focus();
      return;
    }
    setExpanded(true);
    try {
      await root.current?.requestFullscreen?.();
    } catch {
      /* The fixed in-page stage is the supported fallback. */
    }
  }
  function keyboard(e: KeyboardEvent<HTMLDivElement>) {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLButtonElement ||
      !ready
    )
      return;
    const arrows: Record<string, CameraAction> = {
      ArrowLeft: "left",
      ArrowRight: "right",
      ArrowUp: "up",
      ArrowDown: "down",
    };
    const action = arrows[e.key];
    if (action) {
      e.preventDefault();
      command(e.shiftKey ? (`pan-${action}` as CameraAction) : action);
    } else if (["+", "=", "-", "0"].includes(e.key)) {
      e.preventDefault();
      command(e.key === "0" ? "reset" : e.key === "-" ? "out" : "in");
    }
  }
  async function exportCalibration() {
    const { Euler, Quaternion, MathUtils } = await import("three");
    const adjustment = new Quaternion().setFromEuler(
      new Euler(...(rotation.map(MathUtils.degToRad) as Point3)),
    );
    adjustment.multiply(new Quaternion(...model.orientation));
    const data = {
      specimenId: model.specimenId,
      sourceHash: model.sourceHash,
      orientation: adjustment.toArray(),
      translation: model.translation,
      calibration: {
        measurementKey: "skullLength",
        landmarks,
        note: "Prosthion to Akrokranion, excluding projecting incisors; picked in source scene-root space in local calibration inspector.",
      },
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2) + "\n"], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${model.specimenId}-calibration.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div
      ref={root}
      className={`model-workspace${expanded ? "model-expanded" : ""}${showSettings ? "" : "model-settings-hidden"}`}
      data-model-phase={phase}
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded ? true : undefined}
      aria-label={expanded ? `${model.title} expanded viewer` : undefined}
    >
      <div
        className="model-stage"
        tabIndex={0}
        role="region"
        aria-label="Interactive skull. Drag to rotate, scroll or pinch to zoom. Arrow keys rotate, Shift and arrows pan, plus and minus zoom, zero resets."
        onKeyDown={keyboard}
        onPointerDown={(event) => {
          if (ready && event.target instanceof HTMLCanvasElement)
            event.currentTarget.focus({ preventScroll: true });
        }}
      >
        {Runtime && !error ? (
          <RenderBoundary onFailure={onFailure}>
            <Runtime
              key={model.revision}
              model={model}
              settings={{
                ...settings,
                autoRotate: settings.autoRotate && !reducedMotion,
              }}
              command={cameraCommand}
              onPhase={onPhase}
              onFailure={onFailure}
              onInteraction={pauseRotation}
              maintenance={maintenance}
              rotation={rotation}
              onPick={pick}
            />
          </RenderBoundary>
        ) : (
          <Image
            src={model.poster}
            width={1000}
            height={800}
            alt={`Preview photograph of ${model.title}, ${model.specimenId}`}
            className="model-poster"
            priority
          />
        )}
        {!ready && (
          <div className="model-status" role="status">
            {phase === "idle" ? (
              <button
                ref={loadButton}
                type="button"
                className="model-load"
                disabled={!hydrated}
                onClick={() => void activate()}
              >
                Load 3D model{" "}
                <span>
                  {(
                    model.resources.reduce((n, r) => n + r.bytes, 0) / 1e6
                  ).toFixed(1)}{" "}
                  MB
                </span>
              </button>
            ) : error ? (
              <>
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => {
                    setRuntime(null);
                    void activate();
                  }}
                >
                  Try again
                </button>
              </>
            ) : (
              <>
                <p>
                  {phase === "downloading"
                    ? "Downloading model"
                    : phase === "preparing"
                      ? "Preparing geometry and textures"
                      : "Loading viewer"}
                  {progress !== null && phase === "downloading"
                    ? ` · ${Math.round(progress)}%`
                    : "…"}
                </p>
                {progress !== null && (
                  <progress
                    max={100}
                    value={progress}
                    aria-label="Model download"
                  />
                )}
              </>
            )}
          </div>
        )}
      </div>
      {showSettings && (
        <aside className="model-settings" aria-label="Model settings">
          <ViewerControls
            settings={settings}
            onChange={setSettings}
            onCamera={command}
            ready={ready}
            reducedMotion={reducedMotion}
          />
        </aside>
      )}
      <div
        className="model-toolbar"
        role="group"
        aria-label="3D viewer controls"
      >
        <button
          type="button"
          disabled={!ready}
          aria-pressed={settings.material === "photographic"}
          onClick={() =>
            setSettings({
              ...settings,
              material:
                settings.material === "photographic"
                  ? "surface"
                  : "photographic",
            })
          }
        >
          Texture {settings.material === "photographic" ? "on" : "off"}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => command("reset")}
        >
          Reset view
        </button>
        <button
          type="button"
          disabled={!ready}
          aria-label="Zoom out"
          onClick={() => command("out")}
        >
          −
        </button>
        <button
          type="button"
          disabled={!ready}
          aria-label="Zoom in"
          onClick={() => command("in")}
        >
          +
        </button>
        <button
          type="button"
          ref={expandButton}
          disabled={!hydrated}
          onClick={() => void expand()}
        >
          {expanded ? "Exit expanded view" : "Fullscreen"}
        </button>
        <button
          type="button"
          aria-expanded={showSettings}
          disabled={!hydrated}
          onClick={() => setShowSettings(!showSettings)}
        >
          Settings
        </button>
      </div>
      <p className="model-instructions">
        Drag to rotate · Scroll or pinch to zoom · Right-drag to pan
        <span className="model-keyboard-instructions">
          Keyboard: arrows rotate · Shift + arrows pan · + / − zoom · 0 resets
        </span>
      </p>
      {maintenance && (
        <details className="model-maintenance" open>
          <summary>Local calibration inspector</summary>
          <p>
            Source scene coordinates, after glTF transforms. Double-click
            Prosthion, then Akrokranion. Exclude projecting incisors. Reference:
            maximum skull length, {model.referenceLengthMm ?? "not recorded"}{" "}
            mm.
          </p>
          {(["X", "Y", "Z"] as const).map((axis, i) => (
            <label key={axis}>
              Rotate {axis}
              <input
                type="number"
                aria-label={`Calibration rotation ${axis}`}
                step={1}
                value={rotation[i]}
                onChange={(e) =>
                  setRotation(
                    (r) =>
                      r.map((n, j) =>
                        i === j ? Number(e.target.value) : n,
                      ) as Point3,
                  )
                }
              />
            </label>
          ))}
          <pre data-testid="calibration-landmarks">
            {JSON.stringify(landmarks, null, 2)}
          </pre>
          <button
            type="button"
            onClick={() => {
              setLandmarks([]);
              setCalibrationConfirmed(false);
            }}
          >
            Clear landmarks
          </button>
          <label>
            <input
              type="checkbox"
              checked={calibrationConfirmed}
              onChange={(e) => setCalibrationConfirmed(e.target.checked)}
            />
            I matched both landmarks to the collection measurement definition.
          </label>
          <button
            type="button"
            disabled={
              landmarks.length !== 2 ||
              !calibrationConfirmed ||
              !model.referenceLengthMm
            }
            onClick={() => void exportCalibration()}
          >
            Export calibration
          </button>
        </details>
      )}
    </div>
  );
}
