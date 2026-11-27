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

export function resetAppearance(settings: ViewerSettings): ViewerSettings {
  return {
    ...settings,
    material: defaultSettings.material,
    surfaceColor: defaultSettings.surfaceColor,
    roughness: defaultSettings.roughness,
  };
}

export function resetDisplay(settings: ViewerSettings): ViewerSettings {
  return {
    ...settings,
    background: defaultSettings.background,
    wireframe: false,
    grid: false,
    axes: false,
    autoRotate: false,
    rotationSpeed: defaultSettings.rotationSpeed,
    resolution: defaultSettings.resolution,
  };
}

export function resetAnatomy(settings: ViewerSettings): ViewerSettings {
  return {
    ...settings,
    showSkull: defaultSettings.showSkull,
    showMandible: defaultSettings.showMandible,
    jawOpen: defaultSettings.jawOpen,
  };
}

export function isDirectDisplay(material: ViewerSettings["material"]) {
  return material === "unlit" || material === "uv";
}
