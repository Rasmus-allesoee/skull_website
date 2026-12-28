import { describe, expect, it } from "vitest";
import {
  driftTransform,
  fieldSweep,
  redrawEvery,
  sweepJoint,
  sweepPosition,
  sweepSheet,
  sweepStepDegrees,
  sweepSteps,
} from "./motion";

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

  it("draws every view that two sheets share from one of them", () => {
    const degrees = (sheet: number, view: number) =>
      (sheet < 2 ? -1 : 1) *
      ((sheet % 2) * fieldSweep.steps + view) *
      sweepStepDegrees;
    expect(sweepJoint(0)).toBeNull();
    for (const sheet of [1, 2, 3]) {
      const joint = sweepJoint(sheet)!;
      expect(degrees(joint.sheet, joint.view)).toBeCloseTo(degrees(sheet, 0));
    }
  });

  it("asks for each sheet seconds before the skull reaches it", () => {
    for (const slot of [0, 1, 15]) {
      const asked = new Map<number, number>();
      let current = sweepSheet(sweepPosition(0, slot)).sheet;
      const visited = [current];
      for (let ms = 0; ms < 140_000; ms += 40) {
        const pose = sweepPosition(ms, slot);
        const { sheet, view, upcoming } = sweepSheet(pose);
        expect(view).toBeLessThanOrEqual(fieldSweep.steps);
        // Two sheets sit on each side, and the far one continues the near one.
        expect(sheet >> 1).toBe(pose.side);
        expect((sheet % 2) * fieldSweep.steps + view).toBeCloseTo(
          pose.position,
          9,
        );
        if (sheet !== current) {
          expect(ms - asked.get(sheet)!).toBeGreaterThan(2500);
          asked.clear();
          current = sheet;
          visited.push(sheet);
        }
        if (upcoming !== null && !asked.has(upcoming)) asked.set(upcoming, ms);
      }
      expect(new Set(visited).size).toBe(4);
    }
  });

  it("drifts gently and without jumps through a whole period", () => {
    const numbers = (ms: number, slot: number) =>
      driftTransform(ms, slot)
        .match(/-?\d+\.\d+/g)!
        .map(Number);
    for (const slot of [0, 7, 15]) {
      let previous = numbers(0, slot);
      for (let ms = 33; ms < 33_000; ms += 33) {
        const now = numbers(ms, slot);
        expect(now).toHaveLength(3);
        now.forEach((value, i) => {
          expect(Math.abs(value)).toBeLessThan(9);
          expect(Math.abs(value - previous[i]!)).toBeLessThan(0.15);
        });
        previous = now;
      }
    }
  });

  it("redraws only the small and slow scans less often", () => {
    expect(redrawEvery(460, 0, 1000 / 30)).toBe(1);
    expect(redrawEvery(120, 0, 1000 / 30)).toBeGreaterThan(1);
    expect(redrawEvery(20, 15, 1000 / 30)).toBe(4);
  });
});
