export const defaultSettings = {
  material: "photographic" as "photographic" | "surface" | "matcap" | "normals",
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
};
export type ViewerSettings = typeof defaultSettings;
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
  return { ...defaultSettings, resolution: settings.resolution };
}
