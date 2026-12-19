import { describe, expect, it } from "vitest";
import { sweepPosition, sweepStepDegrees, sweepSteps } from "./motion";

describe("Home scan motion", () => {
  it("keeps adjacent mesh poses close and covers the full 120 degree arc", () => {
    expect(sweepStepDegrees).toBeLessThanOrEqual(0.5);
    expect(2 * sweepSteps * sweepStepDegrees).toBe(120);
  });

  it("crosses the poster without a jump and turns smoothly at each end", () => {
    for (const slot of [0, 1, 15]) {
      const angles = Array.from({ length: 12001 }, (_, i) => {
        const { side, position } = sweepPosition(i * 10, slot);
        return (side ? 1 : -1) * position * sweepStepDegrees;
      });
      const steps = angles.slice(1).map((angle, i) => angle - angles[i]!);
      const peak = Math.max(...steps.map(Math.abs));
      expect(Math.min(...angles)).toBeCloseTo(-60, 3);
      expect(Math.max(...angles)).toBeCloseTo(60, 3);
      expect(peak).toBeLessThan(0.04);
      expect(
        steps.every(
          (step, i) =>
            Math.abs(angles[i]!) > 58 || Math.abs(Math.abs(step) - peak) < 1e-8,
        ),
      ).toBe(true);
      expect(
        steps.every((step, i) => !i || Math.abs(step - steps[i - 1]!) < 0.001),
      ).toBe(true);
    }
  });
});
