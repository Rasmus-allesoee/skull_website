import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { buildContent } from "../../../scripts/lib/content";

describe("measurement reference compiler", () => {
  it("links both classes to their registered views and landmarks", async () => {
    const { measurementReference, birdMeasurementReference } =
      await buildContent();
    expect(
      measurementReference.definitions.map(({ number }) => number),
    ).toEqual(Array.from({ length: 21 }, (_, index) => index + 1));
    expect(measurementReference.diagrams).toHaveLength(5);
    expect(measurementReference.occurrenceCount).toBe(24);

    const occurrences = measurementReference.diagrams.flatMap((diagram) =>
      diagram.occurrences.map((occurrence) => ({
        diagramId: diagram.id,
        number: occurrence.number,
      })),
    );
    expect(occurrences.filter(({ number }) => number === 1)).toHaveLength(3);
    expect(occurrences.filter(({ number }) => number === 2)).toHaveLength(2);
    for (const definition of measurementReference.definitions) {
      expect(
        occurrences.some(({ number }) => number === definition.number),
      ).toBe(true);
    }

    const lateral = measurementReference.diagrams.find(
      ({ id }) => id === "lateral-skull",
    )!;
    const lateralOne = lateral.occurrences.find(({ number }) => number === 1)!;
    const lateralTwo = lateral.occurrences.find(({ number }) => number === 2)!;
    expect(lateral.viewport).toEqual([350, 250, 5650, 3000]);
    expect(lateralOne.extensions).toContainEqual([599, 568, 599, 2030]);
    expect(lateralOne.extensions).toContainEqual([5443, 568, 5443, 1591]);
    expect(lateralTwo.line[0]).toBe(599);
    expect(lateralTwo.extensions).toEqual([[5216, 848, 5216, 2496]]);

    const mandible = measurementReference.diagrams.find(
      ({ id }) => id === "mandible-lateral",
    )!;
    const mandibularToothrow = mandible.occurrences.find(
      ({ number }) => number === 11,
    )!;
    expect(mandibularToothrow.line[2]).toBe(3913);
    expect(mandibularToothrow.extensions).toEqual([[1198, 1514, 1198, 2110]]);

    expect(
      birdMeasurementReference.definitions.map(({ number }) => number),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(birdMeasurementReference.occurrenceCount).toBe(12);
    // Native WebP coordinates. Lengths use offset dashed guides, widths and
    // bill height touch the bone directly. A recrop can break either kind.
    for (const diagram of birdMeasurementReference.diagrams) {
      expect(diagram.publicPath).toContain("/SPEC-0004/");
      // The published master, kept as a fixture (ADR 0021).
      const view = /\/SPEC-0004\/([a-z-]+)-[0-9a-f]{12}\//.exec(
        diagram.publicPath,
      )![1];
      const alpha = await sharp(`tests/fixtures/photos/SPEC-0004__${view}.webp`)
        .extractChannel("alpha")
        .raw()
        .toBuffer();
      for (const { number, line, extensions } of diagram.occurrences) {
        const points: [number, number][] = [3, 4, 5, 6, 7].includes(number)
          ? [
              [line[0], line[1]],
              [line[2], line[3]],
            ]
          : extensions.map(([, , x, y]) => [x, y]);
        for (const [x, y] of points) {
          const label = `${diagram.id} #${number} (${x},${y})`;
          const width = diagram.coordinateWidth;
          const pixel = y * width + x;
          expect(alpha[pixel], label).toBeGreaterThanOrEqual(128);
          const bordersBackground = [-width, width, -1, 1].some(
            (offset) => alpha[pixel + offset]! < 128,
          );
          expect(bordersBackground, label).toBe(true);
        }
      }
    }
  }, 60_000);
});
