import { describe, expect, it } from "vitest";

import { logTicks, pile, shelve, spread, type StageBoxes } from "./stage";

const caption = { width: 60, height: 18 };
const frame = { width: 1000, height: 500 };

/** Pairs whose photographs with captions cover each other. */
function collisions(boxes: StageBoxes, height = caption.height) {
  const all = Object.values(boxes);
  return all.flatMap((a, index) =>
    all
      .slice(index + 1)
      .filter(
        (b) =>
          a.x < b.x + b.width - 0.5 &&
          b.x < a.x + a.width - 0.5 &&
          a.y < b.y + b.height + height - 0.5 &&
          b.y < a.y + a.height + height - 0.5,
      ),
  ).length;
}

describe("skull stage", () => {
  it("piles photographs at their exact place without covering any", () => {
    const items = Array.from({ length: 16 }, (_, index) => ({
      id: `S${index}`,
      at: 440 + ((index * 37) % 120),
      aspect: 1.6 + (index % 4) * 0.5,
      caption,
    }));
    const boxes = pile(items, frame, { floor: 460, ceiling: 30, largest: 110 });
    expect(collisions(boxes)).toBe(0);
    for (const { id, at } of items) {
      const box = boxes[id]!;
      expect(box.x + box.width / 2).toBeCloseTo(at, 6);
      expect(box.y).toBeGreaterThanOrEqual(30);
    }
    // The outermost skull reaches the floor.
    expect(
      Math.max(...Object.values(boxes).map(({ y, height }) => y + height)),
    ).toBeCloseTo(460 - caption.height, 6);
  });

  it("overlaps a crowd instead of leaving the stage", () => {
    const boxes = pile(
      Array.from({ length: 200 }, (_, index) => ({
        id: `S${index}`,
        at: 500,
        aspect: 2,
        caption,
      })),
      frame,
      { floor: 460, ceiling: 30, largest: 110 },
    );
    expect(
      Math.min(...Object.values(boxes).map(({ y }) => y)),
    ).toBeGreaterThanOrEqual(30 - 1e-6);
  });

  it("keeps a skull beyond the edge inside the stage", () => {
    const { far } = pile([{ id: "far", at: 1400, aspect: 2, caption }], frame, {
      floor: 460,
      ceiling: 30,
      largest: 80,
    });
    expect(far!.x + far!.width).toBeLessThanOrEqual(frame.width);
  });

  it("draws every skull on the shelves at one scale and in order", () => {
    const items = [36, 38, 81, 98, 119, 139, 178, 230].map((width) => ({
      id: String(width),
      width,
      height: width / 2,
      caption,
    }));
    const { boxes, shelves, scale } = shelve(items, frame);
    expect(collisions(boxes)).toBe(0);
    for (const { id, width } of items)
      expect(boxes[id]!.width).toBeCloseTo(width * scale, 6);
    const bottoms = items.map(({ id }) => boxes[id]!.y + boxes[id]!.height);
    expect(bottoms).toEqual([...bottoms].sort((a, b) => a - b));
    expect(new Set(bottoms.map(Math.round))).toEqual(
      new Set(shelves.map(Math.round)),
    );
    expect(shelves.at(-1)! + caption.height).toBeLessThanOrEqual(frame.height);
  });

  it("has nothing to place without skulls", () => {
    expect(shelve([], frame).boxes).toEqual({});
    expect(pile([], frame, { floor: 1, ceiling: 0, largest: 9 })).toEqual({});
    expect(spread([], frame, 50)).toEqual({});
  });

  it("separates photographs of neighbouring points inside the frame", () => {
    const boxes = spread(
      Array.from({ length: 10 }, (_, index) => ({
        id: `S${index}`,
        x: 500 + index,
        y: 250,
        aspect: 2,
        above: index % 2 === 0,
        caption,
      })),
      frame,
      50,
    );
    expect(collisions(boxes)).toBe(0);
    for (const { x, y, width, height } of Object.values(boxes)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(frame.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y + height).toBeLessThanOrEqual(frame.height);
    }
  });

  it("labels a logarithmic axis with round numbers", () => {
    expect(logTicks(0.6, 612)).toEqual([1, 2, 5, 10, 20, 50, 100, 200, 500]);
  });
});
