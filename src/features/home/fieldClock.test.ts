import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onFieldFrame } from "./fieldClock";

describe("Home field clock", () => {
  let hertz = 60;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      const refresh = 1000 / hertz;
      const next =
        (Math.floor(performance.now() / refresh + 1e-6) + 1) * refresh;
      return setTimeout(() => callback(next), next - performance.now());
    });
    vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([60, 90, 120, 144])(
    "moves everything together about 30 times a second at %i Hz",
    (rate) => {
      hertz = rate;
      const first: number[] = [];
      const second: number[] = [];
      const stops = [
        onFieldFrame((ms) => first.push(ms)),
        onFieldFrame((ms) => second.push(ms)),
      ];
      vi.advanceTimersByTime(4000);
      stops.forEach((stop) => stop());
      expect(first).toEqual(second);
      expect(first.length / 4).toBeGreaterThan(27);
      expect(first.length / 4).toBeLessThan(32);
      // The poses keep to real time however the frames fall.
      expect(first.reduce((sum, ms) => sum + ms, 0)).toBeGreaterThan(3900);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});
