"use client";

import {
  backgroundPresets,
  effectDefaults,
  lightPresets,
  resetAppearance,
  type CameraAction,
  type ViewerSettings,
} from "./settings";

export function ViewerControls({
  settings,
  onChange,
  onCamera,
  ready,
  reducedMotion,
}: {
  settings: ViewerSettings;
  onChange: (next: ViewerSettings) => void;
  onCamera: (action: CameraAction) => void;
  ready: boolean;
  reducedMotion: boolean;
}) {
  function range(
    key: keyof ViewerSettings,
    label: string,
    min: number,
    max: number,
    step = 0.1,
  ) {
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
          min={min}
          max={max}
          step={step}
          value={Number(settings[key])}
          onChange={(e) =>
            onChange({ ...settings, [key]: Number(e.target.value) })
          }
        />
      </label>
    );
  }
  function toggle(
    key: "wireframe" | "grid" | "axes" | "autoRotate",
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
    Object.entries(lightPresets).find(([, v]) =>
      Object.entries(v).every(
        ([k, n]) => settings[k as keyof ViewerSettings] === n,
      ),
    )?.[0] ?? "Custom";
  const backgroundPreset =
    Object.entries(backgroundPresets).find(
      ([, color]) => color === settings.background,
    )?.[0] ?? "Custom";
  return (
    <fieldset className="model-controls" disabled={!ready}>
      <legend className="sr-only">3D inspection settings</legend>
      <details open>
        <summary>Appearance</summary>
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
            <option value="surface">Matte surface</option>
            <option value="matcap">Matcap shading</option>
            <option value="normals">Surface directions</option>
          </select>
        </label>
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
        {range("roughness", "Surface roughness", 0.1, 1)}
      </details>
      <details>
        <summary>Lighting</summary>
        <label>
          Lighting preset
          <select
            aria-label="Lighting preset"
            value={preset}
            onChange={(e) => {
              const v =
                lightPresets[e.target.value as keyof typeof lightPresets];
              if (v) onChange({ ...settings, ...v });
            }}
          >
            <option disabled value="Custom">
              Custom
            </option>
            {Object.keys(lightPresets).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {range("keyAzimuth", "Light direction", -180, 180, 1)}
        {range("keyElevation", "Light elevation", -80, 80, 1)}
        {range("keyIntensity", "Key light", 0, 8)}
        {range("fillIntensity", "Fill light", 0, 3)}
        {range("environmentIntensity", "Studio environment", 0, 2)}
        {range("exposure", "Exposure", 0.3, 2.5)}
        <button
          type="button"
          onClick={() => onChange({ ...settings, ...lightPresets.Neutral })}
        >
          Reset lighting
        </button>
      </details>
      <details>
        <summary>Effects</summary>
        <p className="model-note">
          Display adjustments leave the model unchanged. Set an effect to zero
          to turn it off.
        </p>
        {range("ao", "Ambient occlusion", 0, 2)}
        {range("contrast", "Contrast", -0.5, 0.5)}
        {range("saturation", "Saturation", -1, 1)}
        {range("sharpening", "Sharpening", 0, 1)}
        {range("bloom", "Bloom", 0, 1)}
        {range("vignette", "Vignette", 0, 1)}
        <button
          type="button"
          onClick={() => onChange({ ...settings, ...effectDefaults })}
        >
          Reset effects
        </button>
      </details>
      <details>
        <summary>Display</summary>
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
        <button
          type="button"
          onClick={() => onChange(resetAppearance(settings))}
        >
          Reset appearance
        </button>
      </details>
    </fieldset>
  );
}
