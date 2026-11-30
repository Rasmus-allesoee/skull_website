import { describe, expect, it } from "vitest";

import {
  defaultSettings,
  effectDefaults,
  lightPresets,
  isDirectDisplay,
  isGroupModified,
  resetGroup,
  settingsGroupKeys,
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
    expect(resetGroup(changed, "appearance")).toEqual({
      ...changed,
      material: "photographic",
    });
    expect(resetGroup(changed, "display")).toEqual({
      ...changed,
      resolution: 1.5,
    });
    expect(resetGroup(changed, "effects")).toEqual({ ...changed, ao: 0 });
    expect(resetGroup(changed, "lighting")).toEqual({
      ...changed,
      ...lightPresets.Neutral,
    });
    expect(changed.ao).toBe(1);
  });
  it("reports which groups differ from their defaults", () => {
    const groups = Object.keys(settingsGroupKeys) as Array<
      keyof typeof settingsGroupKeys
    >;
    expect(groups.filter((g) => isGroupModified(defaultSettings, g))).toEqual(
      [],
    );
    const changed = { ...defaultSettings, jawOpen: 20, exposure: 1.2 };
    expect(groups.filter((g) => isGroupModified(changed, g))).toEqual([
      "anatomy",
      "lighting",
    ]);
    // The unlit original texture is undone by both the appearance and the lighting reset.
    const unlit = { ...defaultSettings, material: "unlit" as const };
    expect(groups.filter((g) => isGroupModified(unlit, g))).toEqual([
      "appearance",
      "lighting",
    ]);
    expect(resetGroup(unlit, "lighting").material).toBe("photographic");
  });
  it("assigns every adjustable setting to exactly one group", () => {
    const grouped = Object.values(settingsGroupKeys).flat();
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(
      Object.keys(lightPresets.Neutral).every((k) =>
        grouped.includes(k as never),
      ),
    ).toBe(true);
    expect(
      Object.keys(effectDefaults).every((k) => grouped.includes(k as never)),
    ).toBe(true);
  });
  it("bypasses effects only for direct texture inspection", () => {
    expect(isDirectDisplay("unlit")).toBe(true);
    expect(isDirectDisplay("uv")).toBe(true);
    expect(isDirectDisplay("photographic")).toBe(false);
  });
});
