"use client";

import {
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ModelIcon } from "./ModelIcon";
import {
  backgroundPresets,
  defaultSettings,
  isDirectDisplay,
  isGroupModified,
  lightPresets,
  resetGroup,
  type CameraAction,
  type SettingsGroupId,
  type ViewerSettings,
} from "./settings";

/** Matches the CSS breakpoint that moves settings below the toolbar. */
const compactQuery = "(max-width: 48rem)";
function subscribeCompact(onChange: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const compactSnapshot = () => window.matchMedia(compactQuery).matches;
const wideSnapshot = () => false;

type GroupIcon =
  "appearance" | "lighting" | "effects" | "display" | "camera" | "anatomy";
interface Group {
  id: SettingsGroupId;
  title: string;
  icon: GroupIcon;
  reset: () => void;
  content: ReactNode;
}

const unitWords = { "°": "degrees", "×": "times" } as const;
type Unit = keyof typeof unitWords;

/**
 * An information button whose explanation opens as a popover: previewed on
 * mouse hover, pinned by click, tap, Enter or Space, and dismissed by Escape,
 * an outside click or scrolling its button away.
 */
function Hint({ topic, children }: { topic: string; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const hovering = useRef(false);
  const anchorTop = useRef(0);
  // Stable, so the scroll listener added on opening can be removed on closing.
  // Scroll events queued before opening must not close it: only a moved button does.
  const [followScroll] = useState(() => () => {
    const popover = note.current;
    const top = button.current?.getBoundingClientRect().top ?? 0;
    if (
      popover?.matches(":popover-open") &&
      Math.abs(top - anchorTop.current) > 2
    )
      popover.hidePopover();
  });
  function hide() {
    const popover = note.current;
    if (popover?.matches(":popover-open")) popover.hidePopover();
  }
  function show() {
    const popover = note.current;
    if (popover && !popover.matches(":popover-open")) popover.showPopover();
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className="model-hint-button"
        aria-label={`About ${topic}`}
        popoverTarget={id}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          hovering.current = !note.current?.matches(":popover-open");
          show();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse" || !hovering.current) return;
          hovering.current = false;
          hide();
        }}
        onClick={(event) => {
          // A click during the hover preview keeps the note open.
          if (!hovering.current) return;
          hovering.current = false;
          event.preventDefault();
        }}
      >
        <ModelIcon name="info" />
      </button>
      <div
        ref={note}
        id={id}
        popover="auto"
        className="model-hint"
        onBeforeToggle={(event) => {
          const anchor = button.current?.getBoundingClientRect();
          const popover = note.current;
          if (event.newState !== "open" || !anchor || !popover) return;
          // Placed before display, so this uses the CSS width rather than a measurement.
          const rem = parseFloat(
            getComputedStyle(document.documentElement).fontSize,
          );
          const width = Math.min(16 * rem, innerWidth - rem);
          const left = Math.min(
            Math.max(rem / 2, anchor.left + anchor.width / 2 - width / 2),
            innerWidth - width - rem / 2,
          );
          const above = anchor.bottom > innerHeight * 0.6;
          anchorTop.current = anchor.top;
          Object.assign(popover.style, {
            left: `${left}px`,
            top: above ? "auto" : `${anchor.bottom + 6}px`,
            bottom: above ? `${innerHeight - anchor.top + 6}px` : "auto",
          });
          addEventListener("scroll", followScroll, { capture: true });
        }}
        onToggle={(event) => {
          if (event.newState === "open") return;
          hovering.current = false;
          removeEventListener("scroll", followScroll, { capture: true });
        }}
      >
        {children}
      </div>
    </>
  );
}

export function ViewerControls({
  settings,
  onChange,
  onCamera,
  ready,
  reducedMotion,
  hasUvs = true,
  maxJawOpen = null,
}: {
  settings: ViewerSettings;
  onChange: (next: ViewerSettings) => void;
  onCamera: (action: CameraAction) => void;
  ready: boolean;
  reducedMotion: boolean;
  hasUvs?: boolean;
  /** Present only for models with a declared skull/mandible articulation. */
  maxJawOpen?: number | null;
}) {
  const uid = useId();
  const field = (key: string) => `${uid}-${key}`;
  const compact = useSyncExternalStore(
    subscribeCompact,
    compactSnapshot,
    wideSnapshot,
  );
  const [open, setOpen] = useState<ReadonlySet<SettingsGroupId>>(
    () => new Set(["appearance", "anatomy"]),
  );
  const [active, setActive] = useState<SettingsGroupId>("appearance");
  const tabs = useRef(new Map<SettingsGroupId, HTMLButtonElement>());

  function row(
    key: string,
    label: string,
    control: ReactNode,
    hint?: ReactNode,
    className = "",
  ) {
    return (
      <div className={`model-row ${className}`} key={key}>
        <span className="model-row-label">
          <label htmlFor={field(key)}>{label}</label>
          {hint}
        </span>
        {control}
      </div>
    );
  }
  function range(
    key: keyof ViewerSettings,
    label: string,
    min: number,
    max: number,
    {
      step = 0.1,
      disabled = false,
      unit,
      hint,
    }: {
      step?: number;
      disabled?: boolean;
      unit?: Unit;
      hint?: ReactNode;
    } = {},
  ) {
    const value = Number(settings[key]);
    const text = value.toFixed(String(step).split(".")[1]?.length ?? 0);
    const reset = () => onChange({ ...settings, [key]: defaultSettings[key] });
    return (
      <div className="model-row model-range" key={key}>
        <span className="model-row-label">
          <label htmlFor={field(key)}>{label}</label>
          {hint}
        </span>
        <input
          id={field(key)}
          type="range"
          aria-describedby={field("slider-help")}
          aria-valuetext={unit ? `${text} ${unitWords[unit]}` : undefined}
          title="Double-click to reset; Home and End set the range limits"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={value}
          onChange={(e) =>
            onChange({ ...settings, [key]: Number(e.target.value) })
          }
          onDoubleClick={reset}
          onKeyDown={(e) => {
            if (e.key === "Delete") {
              e.preventDefault();
              e.stopPropagation();
              reset();
            }
          }}
        />
        <output htmlFor={field(key)} aria-live="off">
          {text}
          {unit}
        </output>
      </div>
    );
  }
  function toggle(
    key:
      | "wireframe"
      | "grid"
      | "axes"
      | "autoRotate"
      | "showSkull"
      | "showMandible",
    label: string,
    { disabled = false, hint }: { disabled?: boolean; hint?: ReactNode } = {},
  ) {
    return (
      <div className="model-row model-toggle" key={key}>
        <input
          id={field(key)}
          type="checkbox"
          checked={settings[key]}
          disabled={disabled}
          onChange={(e) => onChange({ ...settings, [key]: e.target.checked })}
        />
        <label htmlFor={field(key)}>{label}</label>
        {hint}
      </div>
    );
  }
  function select(
    key: string,
    label: string,
    {
      name = label,
      value,
      onSelect,
      options,
      hint,
    }: {
      name?: string;
      value: string;
      onSelect: (value: string) => void;
      options: ReactNode;
      hint?: ReactNode;
    },
  ) {
    return row(
      key,
      label,
      <select
        id={field(key)}
        aria-label={name}
        value={value}
        onChange={(e) => onSelect(e.target.value)}
      >
        {options}
      </select>,
      hint,
      "model-select",
    );
  }
  function colour(
    key: "surfaceColor" | "background",
    label: string,
    name: string,
    disabled = false,
  ) {
    return row(
      key,
      label,
      <input
        id={field(key)}
        type="color"
        aria-label={name}
        disabled={disabled}
        value={settings[key]}
        onChange={(e) => onChange({ ...settings, [key]: e.target.value })}
      />,
      undefined,
      "model-color",
    );
  }

  const direct = isDirectDisplay(settings.material);
  const bypassed = direct && (
    <p className="model-status-line" key="bypassed">
      Off while{" "}
      {settings.material === "uv" ? "the UV checker" : "Original texture"} is
      shown.
    </p>
  );
  const preset =
    settings.material === "unlit"
      ? "Unlit"
      : (Object.entries(lightPresets).find(([, v]) =>
          Object.entries(v).every(
            ([k, n]) => settings[k as keyof ViewerSettings] === n,
          ),
        )?.[0] ?? "Custom");
  const backgroundPreset =
    Object.entries(backgroundPresets).find(
      ([, color]) => color === settings.background,
    )?.[0] ?? "Custom";
  const reset = (group: SettingsGroupId) =>
    onChange(resetGroup(settings, group));

  const groups: Group[] = [
    {
      id: "appearance",
      title: "Appearance",
      icon: "appearance",
      reset: () => reset("appearance"),
      content: (
        <>
          {select("material", "Surface display", {
            value: settings.material,
            onSelect: (material) =>
              onChange({
                ...settings,
                material: material as ViewerSettings["material"],
              }),
            options: (
              <>
                <option value="photographic">Photographic</option>
                <option value="unlit">Original texture</option>
                <option value="surface">Matte surface</option>
                <option value="matcap">Matcap shading</option>
                <option value="normals">Surface directions</option>
                <option value="uv" disabled={!hasUvs}>
                  UV checker
                </option>
              </>
            ),
            hint: (
              <Hint topic="surface display">
                <dl>
                  <dt>Photographic</dt>
                  <dd>The scan’s texture shaded by the viewer’s lights.</dd>
                  <dt>Original texture</dt>
                  <dd>
                    The texture exactly as captured, without added lighting or
                    effects. Shadows in the photographs remain.
                  </dd>
                  <dt>Matte, matcap and directions</dt>
                  <dd>The geometry alone, without the texture.</dd>
                  <dt>UV checker</dt>
                  <dd>
                    A numbered grid on the texture mapping. Stretched squares
                    reveal distortion.
                  </dd>
                </dl>
              </Hint>
            ),
          })}
          {colour(
            "surfaceColor",
            "Surface colour",
            "Surface colour",
            direct || settings.material === "normals",
          )}
          {range("roughness", "Roughness", 0.1, 1, {
            disabled:
              direct ||
              settings.material === "normals" ||
              settings.material === "matcap",
          })}
        </>
      ),
    },
    ...(maxJawOpen === null
      ? []
      : [
          {
            id: "anatomy",
            title: "Skull parts",
            icon: "anatomy",
            reset: () => reset("anatomy"),
            content: (
              <>
                {toggle("showSkull", "Show skull")}
                {toggle("showMandible", "Show mandible")}
                {range("jawOpen", "Jaw opening", 0, maxJawOpen, {
                  step: 1,
                  unit: "°",
                  disabled: !settings.showMandible,
                  hint: (
                    <Hint topic="jaw opening">
                      The mandible turns about the axis through both mandibular
                      condyles, the hinge of the jaw joint.
                    </Hint>
                  ),
                })}
              </>
            ),
          } satisfies Group,
        ]),
    {
      id: "camera",
      title: "Camera",
      icon: "camera",
      reset: () => {
        reset("camera");
        onCamera("reset");
      },
      content: (
        <>
          {select("projection", "Projection", {
            name: "Camera projection",
            value: settings.projection,
            onSelect: (projection) =>
              onChange({
                ...settings,
                projection: projection as ViewerSettings["projection"],
              }),
            options: (
              <>
                <option value="perspective">Perspective</option>
                <option value="orthographic">Orthographic</option>
              </>
            ),
            hint: (
              <Hint topic="projection">
                Perspective: lower field-of-view angles flatten depth and wider
                angles exaggerate it. Orthographic gives a parallel view without
                perspective distortion; zoom and rotation remain available.
              </Hint>
            ),
          })}
          {range("fov", "Field of view", 1, 179, {
            step: 1,
            unit: "°",
            disabled: settings.projection === "orthographic",
          })}
          {select("view", "View", {
            name: "Anatomical view",
            value: "",
            onSelect: (view) => onCamera(view as CameraAction),
            options: (
              <>
                <option disabled value="">
                  Choose view…
                </option>
                <option value="lateral">Lateral</option>
                <option value="opposite">Opposite lateral</option>
                <option value="frontal">Frontal</option>
                <option value="dorsal">Dorsal</option>
                <option value="ventral">Ventral</option>
              </>
            ),
          })}
          <div
            className="model-row model-camera-zoom"
            role="group"
            aria-label="Zoom"
          >
            <span className="model-row-label" aria-hidden="true">
              Zoom
            </span>
            <span className="model-zoom-buttons">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => onCamera("out")}
              >
                −
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => onCamera("in")}
              >
                +
              </button>
            </span>
          </div>
        </>
      ),
    },
    {
      id: "lighting",
      title: "Lighting",
      icon: "lighting",
      reset: () => reset("lighting"),
      content: (
        <>
          {bypassed}
          {select("preset", "Preset", {
            name: "Lighting preset",
            value: preset,
            onSelect: (name) => {
              if (name === "Unlit")
                return onChange({ ...settings, material: "unlit" });
              const values = lightPresets[name as keyof typeof lightPresets];
              if (values)
                onChange({
                  ...settings,
                  ...values,
                  material:
                    settings.material === "unlit"
                      ? "photographic"
                      : settings.material,
                });
            },
            options: (
              <>
                <option disabled value="Custom">
                  Custom
                </option>
                {Object.keys(lightPresets).map((name) => (
                  <option key={name}>{name}</option>
                ))}
                <option value="Unlit">None (original texture)</option>
              </>
            ),
          })}
          {range("keyAzimuth", "Direction", -180, 180, {
            step: 1,
            unit: "°",
            disabled: direct,
          })}
          {range("keyElevation", "Elevation", -80, 80, {
            step: 1,
            unit: "°",
            disabled: direct,
          })}
          {range("keyIntensity", "Key light", 0, 8, { disabled: direct })}
          {range("fillIntensity", "Fill light", 0, 3, { disabled: direct })}
          {range("environmentIntensity", "Environment", 0, 2, {
            disabled: direct,
          })}
          {range("exposure", "Exposure", 0.3, 2.5, { disabled: direct })}
        </>
      ),
    },
    {
      id: "effects",
      title: "Effects",
      icon: "effects",
      reset: () => reset("effects"),
      content: (
        <>
          {bypassed}
          {range("ao", "Ambient occlusion", 0, 2, { disabled: direct })}
          {range("contrast", "Contrast", -0.5, 0.5, { disabled: direct })}
          {range("saturation", "Saturation", -1, 1, { disabled: direct })}
          {range("sharpening", "Sharpening", 0, 1, { disabled: direct })}
          {range("bloom", "Bloom", 0, 1, { disabled: direct })}
          {range("vignette", "Vignette", 0, 1, { disabled: direct })}
        </>
      ),
    },
    {
      id: "display",
      title: "Display",
      icon: "display",
      reset: () => reset("display"),
      content: (
        <>
          {select("backgroundPreset", "Background", {
            name: "Background preset",
            value: backgroundPreset,
            onSelect: (name) => {
              const color =
                backgroundPresets[name as keyof typeof backgroundPresets];
              if (color) onChange({ ...settings, background: color });
            },
            options: (
              <>
                <option disabled value="Custom">
                  Custom
                </option>
                {Object.keys(backgroundPresets).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </>
            ),
          })}
          {colour("background", "Colour", "Background colour")}
          {toggle("wireframe", "Triangle wireframe")}
          {toggle("grid", "Reference grid")}
          {toggle("axes", "Reference axes")}
          {toggle("autoRotate", "Rotate automatically", {
            disabled: reducedMotion,
            hint: reducedMotion && (
              <Hint topic="automatic rotation">
                Automatic rotation is off to respect your reduced-motion
                setting.
              </Hint>
            ),
          })}
          {range("rotationSpeed", "Rotation speed", 0.2, 3, { unit: "×" })}
          {range("resolution", "Resolution", 1, 2, {
            step: 0.25,
            unit: "×",
            hint: (
              <Hint topic="drawing resolution">
                Drawing resolution sets screen sharpness against graphics
                workload. The model’s detail stays the same.
              </Hint>
            ),
          })}
        </>
      ),
    },
  ];

  const changedId = field("changed");
  function resetButton(group: Group) {
    const modified = isGroupModified(settings, group.id);
    return (
      <button
        type="button"
        className="model-group-reset"
        aria-label={`Reset ${group.title.toLowerCase()}`}
        aria-describedby={modified ? changedId : undefined}
        title={`Reset ${group.title.toLowerCase()}`}
        data-modified={modified || undefined}
        disabled={!ready}
        onClick={group.reset}
      >
        <ModelIcon name="reset" />
      </button>
    );
  }
  function groupBody(group: Group, props: Record<string, unknown> = {}) {
    return (
      <fieldset
        className="model-group-body"
        disabled={!ready}
        aria-label={group.title}
        {...props}
      >
        <div className="model-group-grid">{group.content}</div>
      </fieldset>
    );
  }

  const current = groups.find((group) => group.id === active) ?? groups[0]!;
  function tabKeys(event: KeyboardEvent<HTMLDivElement>) {
    const index = groups.indexOf(current);
    const next = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: groups.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = groups[(next + groups.length) % groups.length]!;
    setActive(target.id);
    tabs.current.get(target.id)?.focus();
  }

  return (
    <div
      className="model-controls"
      role="group"
      aria-label="3D inspection settings"
      data-layout={compact ? "tabs" : "accordion"}
    >
      <p id={field("slider-help")} className="sr-only">
        Double-click a slider, or press Delete while it is focused, to reset its
        default value.
      </p>
      <p id={changedId} className="sr-only">
        Changed from the defaults.
      </p>
      {compact ? (
        <>
          <div className="model-tab-bar">
            <div
              role="tablist"
              aria-label="Settings groups"
              className="model-tabs"
              onKeyDown={tabKeys}
            >
              {groups.map((group) => {
                const selected = group === current;
                return (
                  <button
                    key={group.id}
                    ref={(node) => {
                      if (node) tabs.current.set(group.id, node);
                      else tabs.current.delete(group.id);
                    }}
                    id={field(`tab-${group.id}`)}
                    type="button"
                    role="tab"
                    className="model-tab"
                    aria-selected={selected}
                    aria-controls={field("panel")}
                    aria-describedby={
                      isGroupModified(settings, group.id)
                        ? changedId
                        : undefined
                    }
                    data-modified={
                      isGroupModified(settings, group.id) || undefined
                    }
                    tabIndex={selected ? 0 : -1}
                    title={group.title}
                    onClick={() => setActive(group.id)}
                  >
                    <ModelIcon name={group.icon} />
                    <span className="model-tab-label">{group.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="model-group-header model-tab-caption">
            <h3>
              <ModelIcon name={current.icon} />
              {current.title}
            </h3>
            {resetButton(current)}
          </div>
          <div
            id={field("panel")}
            role="tabpanel"
            className="model-tab-panel"
            aria-labelledby={field(`tab-${current.id}`)}
          >
            {groupBody(current)}
          </div>
        </>
      ) : (
        groups.map((group) => {
          const expanded = open.has(group.id);
          return (
            <section className="model-control-group" key={group.id}>
              <div className="model-group-header">
                <h3>
                  <button
                    type="button"
                    className="model-group-toggle"
                    aria-expanded={expanded}
                    aria-controls={field(`group-${group.id}`)}
                    onClick={() =>
                      setOpen((previous) => {
                        const next = new Set(previous);
                        if (expanded) next.delete(group.id);
                        else next.add(group.id);
                        return next;
                      })
                    }
                  >
                    <ModelIcon name={group.icon} />
                    <span>{group.title}</span>
                  </button>
                </h3>
                {resetButton(group)}
              </div>
              {groupBody(group, {
                id: field(`group-${group.id}`),
                hidden: !expanded,
              })}
            </section>
          );
        })
      )}
    </div>
  );
}
