import { describe, expect, it } from "vitest";

import {
  constrain,
  imagePointAt,
  initialZoom,
  isZoomed,
  maximumZoom,
  panBy,
  viewBoxFor,
  wheelPixels,
  wheelZoomFactor,
  zoomAt,
} from "./stageZoom";

const bounds = { x: 200, y: 100, width: 2800, height: 1400 };
// A 1000 × 600 frame: width-limited, 1000 / 2800 screen px per image px.
const frame = { left: 50, top: 80, width: 1000, height: 600 };

describe("gallery stage zoom", () => {
  it("starts on the subject bounds, exactly as the unzoomed gallery", () => {
    const state = initialZoom(bounds);
    expect(viewBoxFor(state, bounds)).toBe("200 100 2800 1400");
    expect(isZoomed(state)).toBe(false);
  });

  it("keeps the image point under the cursor while zooming", () => {
    const cursor = { x: 900, y: 200 };
    const start = initialZoom(bounds);
    const before = imagePointAt(start, bounds, frame, cursor);
    const zoomed = zoomAt(start, bounds, frame, 3, cursor);
    expect(zoomed.zoom).toBe(3);
    const after = imagePointAt(zoomed, bounds, frame, cursor);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it("clamps zoom and returns to the subject centre at 1×", () => {
    const start = initialZoom(bounds);
    expect(zoomAt(start, bounds, frame, 40).zoom).toBe(maximumZoom);
    const off = zoomAt(start, bounds, frame, 4, { x: 1040, y: 90 });
    const back = zoomAt(off, bounds, frame, 0.2);
    expect(back).toEqual(initialZoom(bounds));
  });

  it("pans with a drag but never past the subject's edges", () => {
    const zoomed = zoomAt(initialZoom(bounds), bounds, frame, 2);
    const moved = panBy(zoomed, bounds, frame, -100, 0);
    // Dragging left reveals more of the right side.
    expect(moved.center.x).toBeGreaterThan(zoomed.center.x);
    const far = panBy(zoomed, bounds, frame, -1e6, 1e6);
    expect(far.center.x).toBeCloseTo(1600 + 1400 * 0.5);
    expect(far.center.y).toBeCloseTo(800 - 700 * 0.5);
    expect(constrain(far, bounds)).toEqual(far);
    // At 1× a drag cannot move the picture.
    expect(panBy(initialZoom(bounds), bounds, frame, 300, 300)).toEqual(
      initialZoom(bounds),
    );
  });

  it("normalises wheel units and gives trackpad pinches more gain", () => {
    expect(wheelPixels({ deltaMode: 1, deltaX: 0, deltaY: 3 }, 800).y).toBe(48);
    expect(wheelPixels({ deltaMode: 2, deltaX: 1, deltaY: 0 }, 800).x).toBe(
      800,
    );
    expect(wheelZoomFactor(-100, false)).toBeCloseTo(Math.exp(0.2));
    expect(wheelZoomFactor(-10, true)).toBeCloseTo(Math.exp(0.1));
    expect(wheelZoomFactor(10, true)).toBeLessThan(1);
  });
});
