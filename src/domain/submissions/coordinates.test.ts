import { describe, expect, it } from "vitest";

import { formatCoordinates, parseCoordinates } from "./coordinates";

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
