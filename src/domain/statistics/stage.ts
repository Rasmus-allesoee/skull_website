/**
 * Places the skull photographs of the Statistics page. Every arrangement is a
 * pure function from data to boxes in pixels, so the page only has to move the
 * same photographs from one arrangement to the next.
 */

export interface StageFrame {
  width: number;
  height: number;
}

export interface StageBox {
  /** Top left corner of the photograph. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export type StageBoxes = Record<string, StageBox>;

const gap = 6;
/** Skulls on a shelf stay together instead of filling a wide screen. */
const widestGap = 64;

/** Photograph size with the same area whatever its shape. */
function ofArea(side: number, aspect: number) {
  return {
    width: side * Math.sqrt(aspect),
    height: side / Math.sqrt(aspect),
  };
}

interface StageItem {
  id: string;
  /** The text below the photograph, which may be wider than it. */
  caption: { width: number; height: number };
}

/**
 * Piles photographs on a floor at their exact horizontal position. The
 * outermost land first, so the pile rises in the middle like the spread it
 * shows. The largest size that stays below the ceiling wins.
 */
export function pile(
  items: readonly (StageItem & {
    /** Horizontal position in pixels. */
    at: number;
    /** Width divided by height. */
    aspect: number;
  })[],
  frame: StageFrame,
  {
    floor,
    ceiling,
    largest,
    smallest = 14,
  }: { floor: number; ceiling: number; largest: number; smallest?: number },
): StageBoxes {
  const middle = frame.width / 2;
  const ordered = [...items].sort(
    (a, b) =>
      Math.abs(b.at - middle) - Math.abs(a.at - middle) ||
      a.id.localeCompare(b.id),
  );
  function attempt(side: number) {
    const placed: { left: number; right: number; low: number; high: number }[] =
      [];
    const boxes: StageBoxes = {};
    let top = 0;
    for (const { id, at, aspect, caption } of ordered) {
      const { width, height } = ofArea(side, aspect);
      const slot = Math.max(width, caption.width) + gap;
      const tall = height + caption.height;
      const x = Math.min(
        Math.max(at, slot / 2),
        Math.max(slot / 2, frame.width - slot / 2),
      );
      const left = x - slot / 2;
      const right = x + slot / 2;
      const beside = placed.filter(
        (other) => other.left < right && other.right > left,
      );
      // The lowest free place is the floor or the top of another photograph.
      const low = [0, ...beside.map((other) => other.high)]
        .sort((a, b) => a - b)
        .find((start) =>
          beside.every(
            (other) => other.low >= start + tall || other.high <= start,
          ),
        )!;
      placed.push({ left, right, low, high: low + tall });
      top = Math.max(top, low + tall);
      boxes[id] = {
        x: x - width / 2,
        y: floor - low - tall,
        width,
        height,
      };
    }
    return { boxes, top };
  }
  let side = largest;
  let result = attempt(side);
  while (floor - result.top < ceiling && side > smallest) {
    side = Math.max(smallest, side * 0.94);
    result = attempt(side);
  }
  // Too many skulls for the smallest size overlap instead of leaving the stage.
  const squeeze = Math.min(1, (floor - ceiling) / result.top);
  if (squeeze < 1)
    for (const box of Object.values(result.boxes))
      box.y = floor - (floor - box.y) * squeeze;
  return result.boxes;
}

/** Splits widths into as few rows as fit, with rows of similar length. */
function rowsOf(widths: readonly number[], limit: number): number[][] {
  const fill = (capacity: number) => {
    const rows: number[][] = [[]];
    let used = 0;
    widths.forEach((width, index) => {
      if (used + width > capacity && rows.at(-1)!.length) {
        rows.push([]);
        used = 0;
      }
      rows.at(-1)!.push(index);
      used += width;
    });
    return rows;
  };
  const fewest = fill(limit).length;
  let low = Math.max(0, ...widths);
  let high = Math.max(limit, low);
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (fill(middle).length <= fewest) high = middle;
    else low = middle;
  }
  return fill(high);
}

/** Every photograph at one scale, standing on shelves in the given order. */
export function shelve(
  items: readonly (StageItem & { width: number; height: number })[],
  frame: StageFrame,
): { boxes: StageBoxes; shelves: number[]; scale: number } {
  const caption = Math.max(0, ...items.map((item) => item.caption.height));
  const attempt = (scale: number) => {
    const slots = items.map(
      (item) => Math.max(item.width * scale, item.caption.width) + 2 * gap,
    );
    const rows = rowsOf(slots, frame.width);
    const heights = rows.map((row) =>
      Math.max(0, ...row.map((index) => items[index]!.height * scale)),
    );
    const total =
      heights.reduce((sum, height) => sum + height, 0) +
      rows.length * (caption + gap);
    const fits =
      total <= frame.height && slots.every((slot) => slot <= frame.width);
    return { slots, rows, heights, total, fits };
  };
  let scale = 12;
  let plan = attempt(scale);
  while (!plan.fits && scale > 0.02) {
    scale *= 0.97;
    plan = attempt(scale);
  }
  const spare = Math.max(0, frame.height - plan.total) / plan.rows.length;
  const boxes: StageBoxes = {};
  const shelves: number[] = [];
  let y = 0;
  plan.rows.forEach((row, index) => {
    y += spare + plan.heights[index]!;
    shelves.push(y);
    const used = row.reduce((sum, item) => sum + plan.slots[item]!, 0);
    const between = Math.min(
      widestGap,
      (frame.width - used) / (row.length + 1),
    );
    let x = (frame.width - used - between * (row.length - 1)) / 2;
    for (const item of row) {
      const { id, width, height } = items[item]!;
      const slot = plan.slots[item]!;
      boxes[id] = {
        x: x + (slot - width * scale) / 2,
        y: y - height * scale,
        width: width * scale,
        height: height * scale,
      };
      x += slot + between;
    }
    y += caption + gap;
  });
  return { boxes, shelves, scale };
}

/** Distance between the places that `spread` tries, in pixels. */
const step = 8;
/** What a worse place costs, in pixels of distance. */
const wrongSide = 45;
const coveredPoint = 60;

/**
 * Photographs beside their exact point in a graph, each in the nearest free
 * place. The page joins a photograph to its point with a line.
 */
export function spread(
  points: readonly (StageItem & {
    x: number;
    y: number;
    aspect: number;
    /** Whether the photograph belongs above or below its point. */
    above: boolean;
  })[],
  frame: StageFrame,
  side: number,
): StageBoxes {
  const boxes: StageBoxes = {};
  const placed: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  }[] = [];
  const crowd = (point: { x: number; y: number }) =>
    points.filter(
      ({ x, y }) =>
        Math.abs(x - point.x) < 2 * side && Math.abs(y - point.y) < 2 * side,
    ).length;
  // Points in a crowd choose first, because they have the fewest free places.
  const ordered = [...points].sort(
    (a, b) => crowd(b) - crowd(a) || a.id.localeCompare(b.id),
  );
  for (const { id, x, y, aspect, above, caption } of ordered) {
    const { width, height } = ofArea(side, aspect);
    const slot = Math.max(width, caption.width) + gap;
    const tall = height + caption.height + gap;
    let best: { left: number; top: number; cost: number } | null = null;
    const columns = Math.floor(Math.max(0, frame.width - slot) / step);
    const rows = Math.floor(Math.max(0, frame.height - tall) / step);
    for (let row = 0; row <= rows; row++) {
      const top = row * step;
      // Distance from the point to the nearest edge of the slot.
      const awayY = Math.max(top - y, y - top - tall, 0);
      if (best && awayY >= best.cost) continue;
      const side = above ? top + tall <= y : top >= y;
      for (let column = 0; column <= columns; column++) {
        const left = column * step;
        const offCentre = Math.abs(left + slot / 2 - x);
        let cost = Math.hypot(awayY, offCentre) + (side ? 0 : wrongSide);
        if (best && cost >= best.cost) continue;
        const right = left + slot;
        const bottom = top + tall;
        if (
          placed.some(
            (other) =>
              left < other.right &&
              right > other.left &&
              top < other.bottom &&
              bottom > other.top,
          )
        )
          continue;
        for (const point of points)
          if (
            point.x > left &&
            point.x < right &&
            point.y > top &&
            point.y < bottom
          )
            cost += coveredPoint;
        if (!best || cost < best.cost) best = { left, top, cost };
      }
    }
    // A full stage overlaps at the point itself.
    const { left, top } = best ?? {
      left: Math.min(Math.max(0, x - slot / 2), frame.width - slot),
      top: Math.min(Math.max(0, y - tall), frame.height - tall),
    };
    placed.push({ left, right: left + slot, top, bottom: top + tall });
    boxes[id] = {
      x: left + (slot - width) / 2,
      y: top + gap / 2,
      width,
      height,
    };
  }
  return boxes;
}

/** Round axis values at 1, 2 and 5 times each power of ten. */
export function logTicks(low: number, high: number): number[] {
  const ticks: number[] = [];
  for (let power = Math.floor(Math.log10(low)); 10 ** power <= high; power++)
    for (const step of [1, 2, 5]) {
      const tick = step * 10 ** power;
      if (tick >= low && tick <= high) ticks.push(Number(tick.toPrecision(1)));
    }
  return ticks;
}
