import type { StatisticsSkull } from "@/data/collectionStatistics";
import {
  expectedMass,
  isOutstanding,
  type Against,
  type MeasureId,
} from "@/domain/statistics/collection";
import {
  logTicks,
  pile,
  shelve,
  spread,
  type StageBoxes,
} from "@/domain/statistics/stage";

import {
  ratioOf,
  relativeMass,
  type StatisticsView,
  type Trends,
} from "./collectionState";

/** The stage spans this many standard deviations to each side. */
export const stageDeviations = 3.5;

export interface StageSize {
  width: number;
  height: number;
}

interface Tick {
  at: number;
  label: string;
}

export interface StageArrangement {
  boxes: StageBoxes;
  /** Whether every skull has room for its name. */
  named: boolean;
  /** Exact positions of the skulls, where the picture has an axis. */
  points: Record<string, { x: number; y: number }>;
  floor: number;
  /** Where the drawing starts beside a vertical axis. */
  left: number;
  xTicks: Tick[];
  yTicks: Tick[];
  shelves: number[];
  pixelsPerMillimetre: number | null;
  /** Weight trend of each class, as a line in pixels. */
  lines: { slug: string; from: [number, number]; to: [number, number] }[];
}

/** Photographs with less area than this square lose their names instead. */
const smallestNamed = 44;

/** Shares at whole deviations, as printed below the curve. */
const shareTicks = [
  [-2, "2%"],
  [-1, "16%"],
  [0, "50%"],
  [1, "84%"],
  [2, "98%"],
] as const;

/** Room for a name: one line, or its longest word on a phone. */
function captionWidth(name: string, narrow: boolean) {
  const letters = narrow
    ? Math.max(...name.split(" ").map((word) => word.length))
    : name.length;
  return letters * (narrow ? 5 : 6.1) + 4;
}

const aspectOf = ({
  subjectBounds,
}: StatisticsSkull["photos"]["lateral"]): number =>
  subjectBounds.width / subjectBounds.height;

export function arrange(
  view: StatisticsView,
  skulls: readonly StatisticsSkull[],
  { width, height }: StageSize,
  {
    measure,
    against,
    trends,
    all,
  }: {
    measure: MeasureId;
    against: Against;
    trends: Trends;
    /** Every skull of the page, so that filters do not move the axes. */
    all: readonly StatisticsSkull[];
  },
): StageArrangement {
  const narrow = width < 640;
  const name = narrow ? 24 : 18;
  const value = narrow ? 12 : 15;
  const captionOf = (skull: StatisticsSkull, valued: boolean) => ({
    id: skull.id,
    caption: {
      width: captionWidth(skull.name, narrow),
      height: name + (valued ? value : 0),
    },
  });
  const unnamed = (skull: StatisticsSkull) => ({
    id: skull.id,
    caption: { width: 0, height: 3 },
  });
  const empty: StageArrangement = {
    boxes: {},
    named: true,
    points: {},
    floor: height - 46,
    left: 0,
    xTicks: [],
    yTicks: [],
    shelves: [],
    pixelsPerMillimetre: null,
    lines: [],
  };
  const { floor } = empty;

  if (view === "species") {
    const reach = width / 2 - (narrow ? 30 : 60);
    const x = (deviations: number) =>
      width / 2 +
      (Math.min(Math.max(deviations, -stageDeviations), stageDeviations) /
        stageDeviations) *
        reach;
    const at = (skull: StatisticsSkull) =>
      x(skull.standings[measure]!.positions[against].deviations);
    const place = (named: boolean) =>
      pile(
        skulls.map((skull) => {
          const outstanding = isOutstanding(skull.standings[measure]!, against);
          return {
            // The axis shows the value, so a name is enough for most skulls.
            ...(named || outstanding
              ? captionOf(skull, outstanding)
              : unnamed(skull)),
            at: at(skull),
            aspect: aspectOf(skull.photos.lateral),
          };
        }),
        { width, height: floor },
        {
          floor: floor - 17,
          ceiling: narrow ? 28 : 36,
          largest: narrow ? 64 : 110,
        },
      );
    // Small photographs without names beat names without recognisable skulls.
    const boxes = place(true);
    const named = Object.values(boxes).every(
      (box) => box.width * box.height >= smallestNamed ** 2,
    );
    return {
      ...empty,
      boxes: named ? boxes : place(false),
      named,
      points: Object.fromEntries(
        skulls.map((skull) => [skull.id, { x: at(skull), y: floor }]),
      ),
      xTicks: shareTicks.map(([deviations, label]) => ({
        at: x(deviations),
        label,
      })),
    };
  }

  if (view === "size" || view === "shape") {
    /** Room for the ruler. */
    const header = view === "size" ? 24 : 0;
    const place = (skull: StatisticsSkull) =>
      (view === "size" ? skull.length : ratioOf(skull)) ?? 0;
    const ordered = [...skulls].sort(
      (a, b) => place(a) - place(b) || a.id.localeCompare(b.id),
    );
    const { boxes, shelves, scale } = shelve(
      ordered.map((skull) => ({
        ...captionOf(skull, true),
        ...(view === "size"
          ? skull.photos.lateral.millimetres!
          : // Drawn equally long, so that only the width differs.
            { width: 100 * aspectOf(skull.photos.dorsal!), height: 100 }),
      })),
      { width, height: height - 4 - header },
    );
    return {
      ...empty,
      boxes: Object.fromEntries(
        Object.entries(boxes).map(([id, box]) => [
          id,
          { ...box, y: box.y + header },
        ]),
      ),
      shelves: shelves.map((y) => y + header),
      pixelsPerMillimetre: view === "size" ? scale : null,
    };
  }

  const weighed = all.flatMap(({ length, mass }) =>
    length && mass ? [{ length, mass }] : [],
  );
  /** Room for the numbers and the title of the vertical axis. */
  const left = narrow ? 44 : 60;
  const right = narrow ? 8 : 20;
  const extent = (values: number[], margin: number) => ({
    low: Math.min(...values) / margin,
    high: Math.max(...values) * margin,
  });
  const lengths = extent(
    weighed.map(({ length }) => length),
    1.16,
  );
  const masses = extent(
    weighed.map(({ mass }) => mass),
    1.7,
  );
  const scale = (value: number, { low, high }: { low: number; high: number }) =>
    Math.log(value / low) / Math.log(high / low);
  const x = (length: number) =>
    left + scale(length, lengths) * (width - left - right);
  const y = (mass: number) => floor - scale(mass, masses) * (floor - 6);
  const points = Object.fromEntries(
    skulls.map(({ id, length, mass }) => [id, { x: x(length!), y: y(mass!) }]),
  );
  const named = !narrow && skulls.length * 13_000 < width * floor;
  const boxes = spread(
    skulls.map((skull) => ({
      ...(named ? captionOf(skull, false) : unnamed(skull)),
      x: points[skull.id]!.x - left,
      y: points[skull.id]!.y,
      aspect: aspectOf(skull.photos.lateral),
      above: (relativeMass(skull, trends) ?? 1) >= 1,
    })),
    { width: width - left, height: floor - 4 },
    narrow ? 42 : 58,
  );
  return {
    ...empty,
    boxes: Object.fromEntries(
      Object.entries(boxes).map(([id, box]) => [
        id,
        { ...box, x: box.x + left },
      ]),
    ),
    named,
    points,
    left,
    xTicks: logTicks(lengths.low, lengths.high).map((tick) => ({
      at: x(tick),
      label: `${tick}`,
    })),
    yTicks: logTicks(masses.low, masses.high)
      .filter((tick) => !narrow || /^1/.test(String(tick)))
      .map((tick) => ({ at: y(tick), label: `${tick}` })),
    lines: Object.entries(trends).flatMap(([slug, trend]) => {
      if (!trend) return [];
      const own = all.flatMap((skull) =>
        skull.classSlug === slug && skull.length && skull.mass
          ? [skull.length]
          : [],
      );
      const from = Math.min(...own) / 1.08;
      const to = Math.max(...own) * 1.08;
      return [
        {
          slug,
          from: [x(from), y(expectedMass(trend, from))] as [number, number],
          to: [x(to), y(expectedMass(trend, to))] as [number, number],
        },
      ];
    }),
  };
}
