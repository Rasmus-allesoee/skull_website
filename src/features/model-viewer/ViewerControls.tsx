"use client";

import type { ReactNode } from "react";
import { ModelIcon } from "./ModelIcon";
import {
  backgroundPresets,
  defaultSettings,
  effectDefaults,
  isDirectDisplay,
  lightPresets,
  resetAnatomy,
  resetAppearance,
  resetDisplay,
  type CameraAction,
  type ViewerSettings,
} from "./settings";

function SettingsGroup({
  title,
  icon,
  onReset,
  children,
  open = false,
}: {
  title: string;
  icon:
    "appearance" | "lighting" | "effects" | "display" | "camera" | "anatomy";
  onReset: () => void;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details className="model-control-group" open={open}>
      <summary>
        <ModelIcon name={icon} />
        <span>{title}</span>
      </summary>
      <button
        type="button"
        className="model-group-reset model-icon-button"
        aria-label={`Reset ${title.toLowerCase()}`}
        title={`Reset ${title.toLowerCase()}`}
        onClick={onReset}
      >
        <ModelIcon name="reset" />
      </button>
      {children}
    </details>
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
  function range(
    key: keyof ViewerSettings,
    label: string,
    min: number,
    max: number,
    step = 0.1,
    disabled = false,
  ) {
    const reset = () => onChange({ ...settings, [key]: defaultSettings[key] });
    return (
      <label className="model-range" key={key}>
        <span>
          {label}
          <output aria-live="off">
            {Number(settings[key]).toFixed(
              String(step).split(".")[1]?.length ?? 0,
            )}
          </output>
        </span>
        <input
          type="range"
          aria-label={label}
          aria-describedby="model-slider-help"
          title="Double-click to reset; Home and End set the range limits"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={Number(settings[key])}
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
      </label>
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
  ) {
    return (
      <label className="model-toggle" key={key}>
        <input
          type="checkbox"
          checked={settings[key]}
          disabled={key === "autoRotate" && reducedMotion}
          onChange={(e) => onChange({ ...settings, [key]: e.target.checked })}
        />
        {label}
      </label>
    );
  }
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
  const direct = isDirectDisplay(settings.material);
  return (
    <fieldset className="model-controls" disabled={!ready}>
      <legend className="sr-only">3D inspection settings</legend>
      <p id="model-slider-help" className="sr-only">
        Double-click a slider, or press Delete while it is focused, to reset its
        default value.
      </p>
      <SettingsGroup
        title="Appearance"
        icon="appearance"
        open
        onReset={() => onChange(resetAppearance(settings))}
      >
        <label>
          Surface display
          <select
            aria-label="Surface display"
            value={settings.material}
            onChange={(e) =>
              onChange({
                ...settings,
                material: e.target.value as ViewerSettings["material"],
              })
            }
          >
            <option value="photographic">Photographic</option>
            <option value="unlit">Original texture (unlit)</option>
            <option value="surface">Matte surface</option>
            <option value="matcap">Matcap shading</option>
            <option value="normals">Surface directions</option>
            <option value="uv" disabled={!hasUvs}>
              UV checker
            </option>
          </select>
        </label>
        {settings.material === "unlit" && (
          <p className="model-note">
            Original texture without added lighting or effects. Shadows in the
            photographs remain.
          </p>
        )}
        {settings.material === "uv" && (
          <p className="model-note">
            A numbered colour grid follows the existing UV mapping. Uneven or
            stretched squares reveal texture distortion.
          </p>
        )}
        <fieldset
          className="model-subcontrols"
          disabled={direct || settings.material === "normals"}
        >
          <label className="model-color">
            Surface colour
            <input
              type="color"
              aria-label="Surface colour"
              value={settings.surfaceColor}
              onChange={(e) =>
                onChange({ ...settings, surfaceColor: e.target.value })
              }
            />
          </label>
          {range(
            "roughness",
            "Surface roughness",
            0.1,
            1,
            0.1,
            settings.material === "matcap",
          )}
        </fieldset>
      </SettingsGroup>
      <SettingsGroup
        title="Camera"
        icon="camera"
        onReset={() => {
          onChange({
            ...settings,
            projection: defaultSettings.projection,
            fov: defaultSettings.fov,
          });
          onCamera("reset");
        }}
      >
        <label>
          Projection
          <select
            aria-label="Camera projection"
            value={settings.projection}
            onChange={(event) =>
              onChange({
                ...settings,
                projection: event.target.value as ViewerSettings["projection"],
              })
            }
          >
            <option value="perspective">Perspective</option>
            <option value="orthographic">Orthographic</option>
          </select>
        </label>
        <fieldset
          className="model-subcontrols"
          disabled={settings.projection === "orthographic"}
        >
          {range("fov", "Field of view (degrees)", 1, 179, 1)}
        </fieldset>
        <div className="model-camera-zoom" role="group" aria-label="Zoom">
          <span>Zoom</span>
          <button
            type="button"
            className="model-icon-button"
            aria-label="Zoom out"
            onClick={() => onCamera("out")}
          >
            −
          </button>
          <button
            type="button"
            className="model-icon-button"
            aria-label="Zoom in"
            onClick={() => onCamera("in")}
          >
            +
          </button>
        </div>
        <p className="model-note">
          {settings.projection === "orthographic"
            ? "Parallel view without perspective distortion. Zoom and rotation remain available."
            : "Lower angles flatten perspective; wider angles exaggerate depth. Orthographic removes perspective entirely."}
        </p>
      </SettingsGroup>
      <SettingsGroup
        title="Lighting"
        icon="lighting"
        onReset={() =>
          onChange({
            ...settings,
            ...lightPresets.Neutral,
            material:
              settings.material === "unlit"
                ? "photographic"
                : settings.material,
          })
        }
      >
        <label>
          Lighting preset
          <select
            aria-label="Lighting preset"
            value={preset}
            onChange={(e) => {
              if (e.target.value === "Unlit")
                onChange({ ...settings, material: "unlit" });
              else {
                const v =
                  lightPresets[e.target.value as keyof typeof lightPresets];
                if (v)
                  onChange({
                    ...settings,
                    ...v,
                    material:
                      settings.material === "unlit"
                        ? "photographic"
                        : settings.material,
                  });
              }
            }}
          >
            <option disabled value="Custom">
              Custom
            </option>
            {Object.keys(lightPresets).map((s) => (
              <option key={s}>{s}</option>
            ))}
            <option value="Unlit">None (original texture)</option>
          </select>
        </label>
        <fieldset className="model-subcontrols" disabled={direct}>
          {range("keyAzimuth", "Light direction", -180, 180, 1)}
          {range("keyElevation", "Light elevation", -80, 80, 1)}
          {range("keyIntensity", "Key light", 0, 8)}
          {range("fillIntensity", "Fill light", 0, 3)}
          {range("environmentIntensity", "Studio environment", 0, 2)}
          {range("exposure", "Exposure", 0.3, 2.5)}
        </fieldset>
      </SettingsGroup>
      <SettingsGroup
        title="Effects"
        icon="effects"
        onReset={() => onChange({ ...settings, ...effectDefaults })}
      >
        <p className="model-note">
          {direct
            ? "Effects are bypassed in original-texture and UV-checker modes. Your settings return when you leave these modes."
            : "Display adjustments leave the model unchanged. Set an effect to zero to turn it off."}
        </p>
        <fieldset className="model-subcontrols" disabled={direct}>
          {range("ao", "Ambient occlusion", 0, 2)}
          {range("contrast", "Contrast", -0.5, 0.5)}
          {range("saturation", "Saturation", -1, 1)}
          {range("sharpening", "Sharpening", 0, 1)}
          {range("bloom", "Bloom", 0, 1)}
          {range("vignette", "Vignette", 0, 1)}
        </fieldset>
      </SettingsGroup>
      {maxJawOpen !== null && (
        <SettingsGroup
          title="Skull parts"
          icon="anatomy"
          onReset={() => onChange(resetAnatomy(settings))}
        >
          {toggle("showSkull", "Show skull")}
          {toggle("showMandible", "Show mandible")}
          {range(
            "jawOpen",
            "Jaw opening (°)",
            0,
            maxJawOpen,
            1,
            !settings.showMandible,
          )}
          <p className="model-note">
            The mandible turns about the axis through both mandibular condyles,
            the hinge of the jaw joint.
          </p>
        </SettingsGroup>
      )}
      <SettingsGroup
        title="Display"
        icon="display"
        onReset={() => onChange(resetDisplay(settings))}
      >
        <label>
          Background preset
          <select
            aria-label="Background preset"
            value={backgroundPreset}
            onChange={(e) => {
              const color =
                backgroundPresets[
                  e.target.value as keyof typeof backgroundPresets
                ];
              if (color) onChange({ ...settings, background: color });
            }}
          >
            <option disabled value="Custom">
              Custom
            </option>
            {Object.keys(backgroundPresets).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="model-color">
          Background
          <input
            type="color"
            aria-label="Background colour"
            value={settings.background}
            onChange={(e) =>
              onChange({ ...settings, background: e.target.value })
            }
          />
        </label>
        {toggle("wireframe", "Triangle wireframe")}
        {toggle("grid", "Reference grid")}
        {toggle("axes", "Reference axes")}
        {toggle("autoRotate", "Rotate automatically")}
        {reducedMotion && (
          <p className="model-note">
            Automatic rotation is off to respect reduced motion.
          </p>
        )}
        {range("rotationSpeed", "Rotation speed", 0.2, 3)}
        {range("resolution", "Drawing resolution", 1, 2, 0.25)}
        <p className="model-note">
          Drawing resolution adjusts screen sharpness and graphics workload. The
          model detail stays the same.
        </p>
        <label>
          Anatomical view
          <select
            aria-label="Anatomical view"
            value=""
            onChange={(e) => onCamera(e.target.value as CameraAction)}
          >
            <option disabled value="">
              Choose view…
            </option>
            <option value="lateral">Lateral</option>
            <option value="opposite">Opposite lateral</option>
            <option value="frontal">Frontal</option>
            <option value="dorsal">Dorsal</option>
            <option value="ventral">Ventral</option>
          </select>
        </label>
      </SettingsGroup>
    </fieldset>
  );
}
