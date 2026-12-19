"use client";

import Image from "next/image";
import {
  Component,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";

import type { ModelRecord, Point3 } from "@/domain/models/model";
import { ViewerControls } from "./ViewerControls";
import { ModelIcon } from "./ModelIcon";
import { ViewerDialog } from "./ViewerDialog";
import { ModelInformation } from "./ModelInformation";
import {
  defaultSettings,
  type CameraAction,
  type NavigationMode,
} from "./settings";
import type { ModelRuntimeProps } from "./ModelRuntime";

type RuntimeComponent = React.ComponentType<ModelRuntimeProps>;
const subscribeToHydration = () => () => {};
/** An open settings explanation consumes Escape before the panel or expanded view. */
function hintOpen(root: HTMLElement | null) {
  try {
    return !!root?.querySelector(".model-hint:popover-open");
  } catch {
    return false;
  }
}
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
  embedded = false,
  field = false,
}: {
  model: ModelRecord;
  maintenance?: boolean;
  embedded?: boolean;
  field?: boolean;
}) {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    clientReady,
    serverReady,
  );
  const [Runtime, setRuntime] = useState<RuntimeComponent | null>(null);
  const [settings, setSettings] = useState(defaultSettings);
  const [navigationMode, setNavigationMode] = useState<NavigationMode>("orbit");
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [expandedSettings, setExpandedSettings] = useState(false);
  const settingsVisible = expanded ? expandedSettings : showSettings;
  const settingsId = useId();
  const settingsButton = useRef<HTMLButtonElement>(null);
  const closeSettingsButton = useRef<HTMLButtonElement>(null);
  const focusSettingsOnOpen = useRef(false);
  const [cameraCommand, setCameraCommand] = useState({
    action: "reset" as CameraAction,
    serial: 0,
  });
  const [rotation, setRotation] = useState<Point3>([0, 0, 0]);
  const [landmarks, setLandmarks] = useState<Point3[]>([]);
  const [calibrationConfirmed, setCalibrationConfirmed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const settingsPanel = useRef<HTMLElement>(null);
  const loadButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const originScroll = useRef(0);
  const ready = phase === "ready";
  const originalTexture = settings.material === "unlit";

  useEffect(() => {
    if (!settingsVisible || !focusSettingsOnOpen.current) return;
    focusSettingsOnOpen.current = false;
    closeSettingsButton.current?.focus({ preventScroll: true });
  }, [settingsVisible]);

  function closeSettings() {
    if (expanded) setExpandedSettings(false);
    else setShowSettings(false);
    settingsButton.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (embedded && window.parent !== window)
      window.parent.postMessage(
        { type: "skull-collection:model-expansion", expanded },
        window.location.origin,
      );
  }, [embedded, expanded]);
  useEffect(() => {
    if (!embedded || expanded || window.parent === window || !toolbar.current)
      return;
    const compact = window.matchMedia("(max-width: 48rem)");
    const bar = toolbar.current;
    const panel = settingsPanel.current;
    const report = () => {
      const controlsHeight = compact.matches
        ? Math.ceil(
            bar.getBoundingClientRect().height +
              (panel?.getBoundingClientRect().height ?? 0),
          )
        : 0;
      window.parent.postMessage(
        { type: "skull-collection:model-controls-height", controlsHeight },
        window.location.origin,
      );
    };
    const observer = new ResizeObserver(report);
    observer.observe(bar);
    if (panel) observer.observe(panel);
    compact.addEventListener("change", report);
    report();
    return () => {
      observer.disconnect();
      compact.removeEventListener("change", report);
    };
  }, [embedded, expanded, settingsVisible]);

  useEffect(() => {
    if (!embedded) return;
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== window.parent ||
        event.data?.type !== "skull-collection:model-close-expansion"
      )
        return;
      if (document.fullscreenElement) void document.exitFullscreen();
      setExpanded(false);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [embedded]);
  useEffect(() => {
    if (!field && ready && document.activeElement === document.body)
      root.current
        ?.querySelector<HTMLElement>(".model-stage")
        ?.focus({ preventScroll: true });
  }, [field, ready]);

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
      if (
        e.defaultPrevented ||
        root.current?.querySelector("dialog[open]") ||
        hintOpen(root.current)
      )
        return;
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
  const activate = useCallback(async () => {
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
  }, [onFailure]);
  useEffect(() => {
    // The gallery only creates this frame after the visitor selects 3D.
    const selectedInGallery = embedded && window.parent !== window;
    if (!selectedInGallery && window.location.hash !== "#load") return;
    const timer = window.setTimeout(() => void activate(), 0);
    return () => window.clearTimeout(timer);
  }, [activate, embedded]);
  async function expand() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setExpanded(false);
      expandButton.current?.focus();
      return;
    }
    setExpanded(true);
    setExpandedSettings(false);
    try {
      await root.current?.requestFullscreen?.();
    } catch {
      /* The fixed in-page stage is the supported fallback. */
    }
  }
  function keyboard(e: KeyboardEvent<HTMLDivElement>) {
    if (field && e.key === "Escape")
      window.parent.postMessage("field-close", location.origin);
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
  async function exportCalibration(withScale: boolean) {
    const { Euler, Quaternion, MathUtils } = await import("three");
    const adjustment = new Quaternion().setFromEuler(
      new Euler(...(rotation.map(MathUtils.degToRad) as Point3)),
    );
    adjustment.multiply(new Quaternion(...model.orientation));
    const data = {
      modelId: model.modelId,
      sourceHash: model.sourceHash,
      orientation: adjustment.toArray(),
      translation: model.translation,
      ...(withScale && {
        calibration: {
          measurementKey: "skullLength",
          landmarks,
          note: "Prosthion to Akrokranion, excluding projecting incisors; picked in source scene-root space in local calibration inspector.",
        },
      }),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2) + "\n"], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${model.modelId}-calibration.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div
      ref={root}
      className={[
        "model-workspace",
        embedded && "model-embedded",
        expanded && "model-expanded",
      ]
        .filter(Boolean)
        .join(" ")}
      onKeyDown={(event) => {
        if (
          event.key !== "Escape" ||
          event.defaultPrevented ||
          !settingsVisible ||
          root.current?.querySelector("dialog[open]") ||
          hintOpen(root.current)
        )
          return;
        event.preventDefault();
        closeSettings();
      }}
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
              transparent={field}
              key={model.revision}
              model={model}
              navigationMode={navigationMode}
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
        ) : model.poster ? (
          <Image
            src={model.poster}
            width={1000}
            height={580}
            alt={`Rendered preview of ${model.title}`}
            className="model-poster"
            priority
            unoptimized
          />
        ) : null}
        {!ready && (
          <div className="model-status" role="status">
            {field && model.field && (
              <Image
                className="field-loading-still"
                src={
                  model.field.still + "?v=" + model.field.stillHash.slice(0, 12)
                }
                alt=""
                width={1000}
                height={580}
                unoptimized
              />
            )}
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
      <div
        ref={toolbar}
        className="model-toolbar"
        role="group"
        aria-label="3D viewer controls"
      >
        <button
          type="button"
          disabled={!ready}
          aria-pressed={originalTexture}
          aria-label="Original texture"
          title="Show the scan’s texture as captured, without the viewer’s lighting"
          onClick={() =>
            setSettings({
              ...settings,
              material: originalTexture ? "photographic" : "unlit",
            })
          }
        >
          <span className="model-toolbar-compact-icon">
            <ModelIcon name="texture" />
          </span>
          <span className="model-toolbar-label">Original texture</span>
        </button>
        <button
          type="button"
          disabled={!ready}
          aria-label="Reset view"
          title="Reset view"
          onClick={() => command("reset")}
        >
          <span className="model-toolbar-compact-icon">
            <ModelIcon name="reset" />
          </span>
          <span className="model-toolbar-label">Reset view</span>
        </button>
        <button
          type="button"
          disabled={!ready}
          aria-pressed={navigationMode === "auto-depth"}
          aria-label="Auto Depth"
          title="Orbit and zoom around a detail"
          onClick={() => {
            pauseRotation();
            setNavigationMode((mode) =>
              mode === "orbit" ? "auto-depth" : "orbit",
            );
          }}
        >
          <ModelIcon name="target" />
          <span className="model-toolbar-label">Auto Depth</span>
        </button>
        <button
          type="button"
          ref={expandButton}
          className="model-icon-button model-expand-button"
          aria-label={expanded ? "Exit expanded view" : "Fullscreen"}
          title={expanded ? "Exit expanded view" : "Fullscreen"}
          disabled={!hydrated}
          onClick={() => void expand()}
        >
          <ModelIcon name={expanded ? "collapse" : "expand"} />
        </button>
        <button
          type="button"
          ref={settingsButton}
          className="model-icon-button"
          aria-label="Settings"
          title="Settings"
          aria-controls={settingsVisible ? settingsId : undefined}
          aria-expanded={settingsVisible}
          disabled={!hydrated}
          onClick={() => {
            if (settingsVisible) return closeSettings();
            focusSettingsOnOpen.current = true;
            if (expanded) setExpandedSettings(true);
            else setShowSettings(true);
          }}
        >
          <ModelIcon name="settings" />
        </button>
        <ViewerDialog
          title="Viewer controls"
          label="Viewer help"
          icon="help"
          iconOnly
          disabled={!hydrated}
        >
          <dl className="model-facts model-help">
            <div>
              <dt>Rotate</dt>
              <dd>
                Drag with one finger or the left mouse button to orbit the
                skull’s centre. Turn on Auto Depth to orbit the surface detail
                where you start dragging.
              </dd>
            </div>
            <div>
              <dt>Zoom</dt>
              <dd>
                Scroll or pinch to zoom. With Auto Depth on, zoom follows the
                cursor or the centre of your pinch. Use the zoom buttons under
                Camera for single-tap zoom.
              </dd>
            </div>
            <div>
              <dt>Pan</dt>
              <dd>Right-drag, Shift-drag, or drag with two fingers.</dd>
            </div>
            <div>
              <dt>Keyboard</dt>
              <dd>
                Focus the model: arrow keys rotate, Shift + arrows pan, + / −
                zoom, and 0 resets the view.
              </dd>
            </div>
            <div>
              <dt>Texture</dt>
              <dd>
                Photographic shades the scan’s texture with the viewer’s lights.
                Original texture shows it exactly as captured.
              </dd>
            </div>
            <div>
              <dt>Settings</dt>
              <dd>
                Settings change only the view, never the scan. The ⓘ buttons
                explain individual settings. A highlighted reset icon marks a
                group with changes.
              </dd>
            </div>
            <div>
              <dt>Reset a slider</dt>
              <dd>
                Double-click it, or press Delete while it is focused. Each
                settings group also has its own reset.
              </dd>
            </div>
          </dl>
        </ViewerDialog>
        <ViewerDialog
          title="Model information"
          label="Model Info"
          icon="info"
          disabled={!hydrated}
        >
          <ModelInformation model={model} />
        </ViewerDialog>
      </div>
      {settingsVisible && (
        <aside
          id={settingsId}
          ref={settingsPanel}
          className="model-settings"
          aria-label="Model settings"
        >
          <header className="model-settings-heading">
            <h2>
              <ModelIcon name="settings" />
              Settings
            </h2>
            <button
              type="button"
              ref={closeSettingsButton}
              className="model-icon-button"
              aria-label="Close settings"
              title="Close settings"
              onClick={closeSettings}
            >
              <ModelIcon name="close" />
            </button>
          </header>
          <ViewerControls
            settings={settings}
            onChange={setSettings}
            onCamera={command}
            ready={ready}
            reducedMotion={reducedMotion}
            hasUvs={model.statistics ? model.statistics.uvSets > 0 : true}
            maxJawOpen={model.articulation?.maxOpenDegrees ?? null}
          />
        </aside>
      )}
      {maintenance && (
        <details className="model-maintenance" open>
          <summary>Local calibration inspector</summary>
          <p>
            Rotation adjusts the imported model in its source scene coordinates.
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
          <button
            type="button"
            disabled={!ready}
            onClick={() => void exportCalibration(false)}
          >
            Export orientation
          </button>
          {model.referenceLengthMm ? (
            <>
              <p>
                Double-click Prosthion, then Akrokranion. Exclude projecting
                incisors. The recorded maximum skull length is{" "}
                {model.referenceLengthMm} mm.
              </p>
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
                I matched both landmarks to the collection measurement
                definition.
              </label>
              <button
                type="button"
                disabled={landmarks.length !== 2 || !calibrationConfirmed}
                onClick={() => void exportCalibration(true)}
              >
                Export calibration
              </button>
            </>
          ) : (
            <p>Scale calibration needs a recorded skull length.</p>
          )}
        </details>
      )}
    </div>
  );
}
