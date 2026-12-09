import { describe, expect, it } from "vitest";

import {
  formatCoordinates,
  generalizePoint,
  parseCoordinates,
} from "./coordinates";

describe("pasted coordinates", () => {
  it.each([
    ["55.34, 8.45", 55.34, 8.45],
    ["55.34,8.45", 55.34, 8.45],
    ["55.34 8.45", 55.34, 8.45],
    ["55,34; 8,45", 55.34, 8.45],
    ["55,34, 8,45", 55.34, 8.45],
    ["-33.8688, 151.2093", -33.8688, 151.2093],
    ["55.34N, 8.45E", 55.34, 8.45],
    ["55.34 N 8.45 E", 55.34, 8.45],
    ["N 55.34, E 8.45", 55.34, 8.45],
    ["8.45E 55.34N", 55.34, 8.45],
    ["33.8688S, 151.2093E", -33.8688, 151.2093],
    ["55°20'24\"N 8°27'E", 55.34, 8.45],
    ["55° 20′ 24″ N, 8° 27′ 0″ E", 55.34, 8.45],
    ["55 20.4 N, 8 27 W", 55.34, -8.45],
    ["  55.676111, 12.568333  ", 55.676111, 12.568333],
  ])("reads %s", (input, latitude, longitude) => {
    const parsed = parseCoordinates(input);
    expect(parsed).not.toBeNull();
    expect(parsed!.latitude).toBeCloseTo(latitude, 6);
    expect(parsed!.longitude).toBeCloseTo(longitude, 6);
  });

  it.each([
    "",
    "Copenhagen",
    "55.34",
    "55,34,8,45",
    "95.0, 8.45",
    "55.34, 181",
    "55.34E, 8.45E",
    "-55.34S, 8.45E",
    "55°75'N 8°27'E",
    "1, 2, 3",
  ])("refuses %s", (input) => {
    expect(parseCoordinates(input)).toBeNull();
  });

  it("formats without trailing zeros, at seven decimals at most", () => {
    expect(formatCoordinates({ latitude: 55.34, longitude: 8.45 })).toBe(
      "55.34, 8.45",
    );
    expect(formatCoordinates({ latitude: 55.123456789, longitude: -8 })).toBe(
      "55.1234568, -8",
    );
  });
});

/** Great-circle distance in metres. */
function distance(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

describe("generalized points (P7)", () => {
  it("stays within 8 km of the real point everywhere on Earth", () => {
    for (let latitude = -89.95; latitude <= 89.95; latitude += 2.37) {
      for (let longitude = -179.99; longitude <= 179.99; longitude += 7.13) {
        const point = { latitude, longitude };
        const centre = generalizePoint(point);
        expect(distance(point, centre)).toBeLessThan(8_000);
        expect(Math.abs(centre.longitude)).toBeLessThanOrEqual(180);
      }
    }
  });

  it("gives every point in a cell the same centre", () => {
    const centre = generalizePoint({ latitude: 55.6761, longitude: 12.5683 });
    expect(generalizePoint({ latitude: 55.6702, longitude: 12.5801 })).toEqual(
      centre,
    );
    expect(centre).toEqual({ latitude: 55.65, longitude: expect.any(Number) });
    expect(centre).not.toEqual({ latitude: 55.6761, longitude: 12.5683 });
  });

  it("makes cells about 11 km wide at any latitude", () => {
    for (const latitude of [0.05, 45.05, 55.65, 70.05]) {
      const west = generalizePoint({ latitude, longitude: 10 });
      // Step east until the next cell starts.
      let longitude = 10;
      let east = west;
      while (east.longitude === west.longitude) {
        longitude += 0.001;
        east = generalizePoint({ latitude, longitude });
      }
      expect(distance(west, east)).toBeGreaterThan(10_800);
      expect(distance(west, east)).toBeLessThan(11_400);
    }
  });
});
