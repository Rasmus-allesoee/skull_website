import { describe, expect, it } from "vitest";

import { buildCountryBorder, simplifyRing } from "../../../scripts/lib/borders";
import {
  readDbfRecords,
  readShapefilePolygons,
} from "../../../scripts/lib/shapefile";
import type { Ring } from "../../../scripts/lib/shapefile";

/** A closed circle of 360 points, 50 km across, at Danish latitudes. */
const circle: Ring = Array.from({ length: 361 }, (_, index) => {
  const angle = ((index % 360) * Math.PI) / 180;
  return [10 + 0.4 * Math.cos(angle), 56 + 0.225 * Math.sin(angle)];
});

function shapefile(rings: Ring[]): Uint8Array {
  const points = rings.flat();
  const contentBytes = 44 + rings.length * 4 + points.length * 16;
  const bytes = new Uint8Array(100 + 8 + contentBytes);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, 9994, false);
  view.setInt32(24, bytes.length / 2, false);
  view.setInt32(28, 1000, true);
  view.setInt32(32, 5, true);
  view.setInt32(100, 1, false);
  view.setInt32(104, contentBytes / 2, false);
  view.setInt32(108, 5, true);
  view.setInt32(108 + 36, rings.length, true);
  view.setInt32(108 + 40, points.length, true);
  let start = 0;
  rings.forEach((ring, index) => {
    view.setInt32(108 + 44 + index * 4, start, true);
    start += ring.length;
  });
  points.forEach(([x, y], index) => {
    const at = 108 + 44 + rings.length * 4 + index * 16;
    view.setFloat64(at, x, true);
    view.setFloat64(at + 8, y, true);
  });
  return bytes;
}

function dbf(fields: [string, number][], records: string[][]): Uint8Array {
  const headerLength = 32 + fields.length * 32 + 1;
  const recordLength = 1 + fields.reduce((sum, [, length]) => sum + length, 0);
  const bytes = new Uint8Array(headerLength + records.length * recordLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, records.length, true);
  view.setUint16(8, headerLength, true);
  view.setUint16(10, recordLength, true);
  const encoder = new TextEncoder();
  fields.forEach(([name, length], index) => {
    bytes.set(encoder.encode(name), 32 + index * 32);
    bytes[32 + index * 32 + 11] = "C".charCodeAt(0);
    bytes[32 + index * 32 + 16] = length;
  });
  bytes[headerLength - 1] = 0x0d;
  records.forEach((record, index) => {
    let at = headerLength + index * recordLength;
    bytes[at] = 0x20;
    at += 1;
    record.forEach((value, field) => {
      bytes.set(encoder.encode(value), at); // NUL-padded, as Natural Earth writes
      at += fields[field]![1];
    });
  });
  return bytes;
}

describe("shapefile reading", () => {
  it("reads polygon rings and NUL- or space-padded UTF-8 attributes", () => {
    const rings: Ring[] = [
      [
        [8, 54],
        [13, 54],
        [13, 58],
        [8, 58],
        [8, 54],
      ],
      [
        [14.7, 55],
        [15.2, 55],
        [15.2, 55.3],
        [14.7, 55],
      ],
    ];
    expect(readShapefilePolygons(shapefile(rings))).toEqual([rings]);
    expect(
      readDbfRecords(
        dbf(
          [
            ["NAME", 12],
            ["ISO_A2_EH", 4],
          ],
          [["Danmark  ", "DK"]],
        ),
      ),
    ).toEqual([{ NAME: "Danmark", ISO_A2_EH: "DK" }]);
  });

  it("refuses files that are not polygon shapefiles", () => {
    expect(() => readShapefilePolygons(new Uint8Array(100))).toThrow(
      /file code/,
    );
  });
});

describe("border simplification", () => {
  it("keeps a ring's extent within the tolerance with far fewer points", () => {
    const simplified = simplifyRing(circle, 3);
    expect(simplified.length).toBeLessThan(40);
    expect(simplified.length).toBeGreaterThan(5);
    const longitudes = simplified.map(([longitude]) => longitude);
    expect(Math.max(...longitudes)).toBeCloseTo(10.4, 1);
    expect(Math.min(...longitudes)).toBeCloseTo(9.6, 1);
  });

  it("rounds, removes repeated vertices and records the bounding box", () => {
    const border = buildCountryBorder([circle], 3, 2);
    expect(border.bbox).toEqual([9.6, 55.78, 10.4, 56.22]);
    for (const ring of border.rings) {
      for (let index = 2; index < ring.length; index += 2) {
        expect(
          ring[index] === ring[index - 2] &&
            ring[index + 1] === ring[index - 1],
        ).toBe(false);
      }
    }
  });
});
