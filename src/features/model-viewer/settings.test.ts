import { describe, expect, it } from "vitest";

import {
  defaultSettings,
  effectDefaults,
  lightPresets,
  resetAppearance,
} from "./settings";

describe("specimen presentation defaults", () => {
  it("preserves the photographic baseline without motion or diagnostic effects", () => {
    expect(defaultSettings.material).toBe("photographic");
    expect(defaultSettings.autoRotate).toBe(false);
    expect(defaultSettings.grid).toBe(false);
    expect(defaultSettings.wireframe).toBe(false);
    expect(Object.values(effectDefaults).every((n) => n === 0)).toBe(true);
  });
  it("restores appearance without changing the visitor's drawing-resolution choice", () => {
    const changed = {
      ...defaultSettings,
      ...lightPresets.Raking,
      material: "surface" as const,
      ao: 1,
      resolution: 1.25,
    };
    expect(resetAppearance(changed)).toEqual({
      ...defaultSettings,
      resolution: 1.25,
    });
    expect(changed.ao).toBe(1);
  });
});
