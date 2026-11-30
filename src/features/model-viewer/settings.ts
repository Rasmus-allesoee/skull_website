export const defaultSettings = {
  projection: "perspective" as "perspective" | "orthographic",
  fov: 35,
  material: "photographic" as
    "photographic" | "unlit" | "surface" | "matcap" | "normals" | "uv",
  surfaceColor: "#e5dfd1",
  roughness: 1,
  background: "#0b0d0c",
  keyAzimuth: 45,
  keyElevation: 35,
  keyIntensity: 2.5,
  fillIntensity: 1,
  environmentIntensity: 0.5,
  exposure: 1,
  ao: 0,
  contrast: 0,
  saturation: 0,
  sharpening: 0,
  bloom: 0,
  vignette: 0,
  wireframe: false,
  grid: false,
  axes: false,
  autoRotate: false,
  rotationSpeed: 1,
  resolution: 1.5,
  /** Articulated models only: part visibility and jaw opening in degrees. */
  showSkull: true,
  showMandible: true,
  jawOpen: 0,
};
export type ViewerSettings = typeof defaultSettings;
export type NavigationMode = "orbit" | "auto-depth";
export const backgroundPresets = {
  "Museum dark": "#0b0d0c",
  "Neutral grey": "#454b48",
  Light: "#f2efe7",
};
export type CameraAction =
  | "reset"
  | "in"
  | "out"
  | "left"
  | "right"
  | "up"
  | "down"
  | "pan-left"
  | "pan-right"
  | "pan-up"
  | "pan-down"
  | "lateral"
  | "opposite"
  | "frontal"
  | "dorsal"
  | "ventral";
export const lightPresets = {
  Neutral: {
    keyAzimuth: 45,
    keyElevation: 35,
    keyIntensity: 2.5,
    fillIntensity: 1,
    environmentIntensity: 0.5,
    exposure: 1,
  },
  Studio: {
    keyAzimuth: -35,
    keyElevation: 55,
    keyIntensity: 4,
    fillIntensity: 0.7,
    environmentIntensity: 0.6,
    exposure: 1,
  },
  Raking: {
    keyAzimuth: 105,
    keyElevation: 15,
    keyIntensity: 4,
    fillIntensity: 0.3,
    environmentIntensity: 0.25,
    exposure: 1,
  },
};
export const effectDefaults = {
  ao: 0,
  contrast: 0,
  saturation: 0,
  sharpening: 0,
  bloom: 0,
  vignette: 0,
};

/** The settings each panel group owns; its reset restores exactly these. */
export const settingsGroupKeys = {
  appearance: ["material", "surfaceColor", "roughness"],
  anatomy: ["showSkull", "showMandible", "jawOpen"],
  camera: ["projection", "fov"],
  lighting: [
    "keyAzimuth",
    "keyElevation",
    "keyIntensity",
    "fillIntensity",
    "environmentIntensity",
    "exposure",
  ],
  effects: ["ao", "contrast", "saturation", "sharpening", "bloom", "vignette"],
  display: [
    "background",
    "wireframe",
    "grid",
    "axes",
    "autoRotate",
    "rotationSpeed",
    "resolution",
  ],
} as const satisfies Record<string, readonly (keyof ViewerSettings)[]>;
export type SettingsGroupId = keyof typeof settingsGroupKeys;

export function resetGroup(
  settings: ViewerSettings,
  group: SettingsGroupId,
): ViewerSettings {
  const next: Record<string, unknown> = { ...settings };
  for (const key of settingsGroupKeys[group]) next[key] = defaultSettings[key];
  // Choosing a lighting preset leaves the unlit original texture, so does its reset.
  if (group === "lighting" && settings.material === "unlit")
    next.material = "photographic";
  return next as ViewerSettings;
}

export function isGroupModified(
  settings: ViewerSettings,
  group: SettingsGroupId,
) {
  return (
    settingsGroupKeys[group].some(
      (key) => settings[key] !== defaultSettings[key],
    ) ||
    (group === "lighting" && settings.material === "unlit")
  );
}

export function isDirectDisplay(material: ViewerSettings["material"]) {
  return material === "unlit" || material === "uv";
}
