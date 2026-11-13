import { describe, expect, it } from "vitest";

import {
  defaultSettings,
  effectDefaults,
  lightPresets,
  resetAppearance,
  resetDisplay,
  isDirectDisplay,
} from "./settings";

describe("specimen presentation defaults", () => {
  it("preserves the photographic baseline without motion or diagnostic effects", () => {
    expect(defaultSettings.material).toBe("photographic");
    expect(defaultSettings.autoRotate).toBe(false);
    expect(defaultSettings.grid).toBe(false);
    expect(defaultSettings.wireframe).toBe(false);
    expect(Object.values(effectDefaults).every((n) => n === 0)).toBe(true);
  });
  it("resets only the requested settings group", () => {
    const changed = {
      ...defaultSettings,
      ...lightPresets.Raking,
      material: "surface" as const,
      ao: 1,
      resolution: 1.25,
    };
    expect(resetAppearance(changed)).toEqual({
      ...changed,
      material: "photographic",
    });
    expect(resetDisplay(changed)).toEqual({ ...changed, resolution: 1.5 });
    expect(changed.ao).toBe(1);
  });
  it("bypasses effects only for direct texture inspection", () => {
    expect(isDirectDisplay("unlit")).toBe(true);
    expect(isDirectDisplay("uv")).toBe(true);
    expect(isDirectDisplay("photographic")).toBe(false);
  });
});
