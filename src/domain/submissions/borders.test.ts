import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  bordersByCode,
  countryBordersFileSchema,
  distanceToCountryKm,
  isNearCountry,
  suggestedCorrections,
} from "./borders";
import type { CountryBorder } from "./borders";

const file = countryBordersFileSchema.parse(
  JSON.parse(
    readFileSync(
      path.join(process.cwd(), "content/submissions/country-borders.json"),
      "utf8",
    ),
  ),
);
const borders = bordersByCode(file);

/** A 2° × 2° square at the equator with a 1° hole in the middle. */
const square: CountryBorder = {
  bbox: [0, 0, 2, 2],
  rings: [
    [0, 0, 2, 0, 2, 2, 0, 2],
    [0.5, 0.5, 1.5, 0.5, 1.5, 1.5, 0.5, 1.5],
  ],
};

describe("country border geometry", () => {
  it("is zero inside, measures to the nearest edge outside, and respects holes", () => {
    expect(
      distanceToCountryKm(square, { latitude: 0.25, longitude: 0.25 }),
    ).toBe(0);
    // One degree of longitude at the equator is about 111 km.
    expect(
      distanceToCountryKm(square, { latitude: 1, longitude: 3 }),
    ).toBeCloseTo(111.3, 0);
    // The middle of the hole is outside, half a degree from its edge.
    expect(
      distanceToCountryKm(square, { latitude: 1, longitude: 1 }),
    ).toBeCloseTo(55.3, 0);
  });

  it("counts a point within the buffer as near, and rejects far points early", () => {
    expect(isNearCountry(square, { latitude: 1, longitude: 2.2 }, 25)).toBe(
      true,
    );
    expect(isNearCountry(square, { latitude: 1, longitude: 2.3 }, 25)).toBe(
      false,
    );
    expect(isNearCountry(square, { latitude: 60, longitude: 100 }, 25)).toBe(
      false,
    );
  });

  it("offers swapped coordinates and lost hemisphere signs, never the point itself", () => {
    expect(
      suggestedCorrections({ latitude: 8.35, longitude: 55.44 }).map(
        (correction) => correction.point,
      ),
    ).toEqual([
      { latitude: 55.44, longitude: 8.35 },
      { latitude: 8.35, longitude: -55.44 },
      { latitude: -8.35, longitude: 55.44 },
      { latitude: -8.35, longitude: -55.44 },
    ]);
    // A longitude beyond 90 cannot become a latitude.
    expect(
      suggestedCorrections({ latitude: 39, longitude: 100 }).map(
        (correction) => correction.label,
      ),
    ).not.toContain("Swap latitude and longitude");
  });
});

describe("Natural Earth borders", () => {
  const near = (code: string, latitude: number, longitude: number) =>
    isNearCountry(borders[code]!, { latitude, longitude }, 25);

  it("records the public-domain source and every country the form offers", () => {
    expect(file.source.licence).toMatch(/^Public domain/);
    expect(Object.keys(borders).length).toBeGreaterThan(240);
    for (const code of ["DK", "GL", "FO", "SE", "NO", "DE", "GB", "XK"]) {
      expect(borders[code], code).toBeDefined();
    }
    // Territories drawn inside another country's shape share it.
    expect(borders.GF).toBe(borders.FR);
    expect(borders.SJ).toBe(borders.NO);
  });

  it("finds Danish coasts and islands within the buffer", () => {
    expect(near("DK", 55.6761, 12.5683)).toBe(true); // Copenhagen
    expect(near("DK", 55.4375, 8.3513)).toBe(true); // Fanø's beach
    expect(near("DK", 55.13, 14.92)).toBe(true); // Bornholm
    expect(near("DK", 54.78, 9.43)).toBe(true); // Flensburg, at the border
    expect(near("DK", 53.55, 9.99)).toBe(false); // Hamburg
    expect(near("SE", 55.3312, 8.7654)).toBe(false); // Ribe
  });

  it("handles countries across the antimeridian", () => {
    expect(near("US", 52, -176.5)).toBe(true); // the Aleutians
    expect(near("FJ", -16.8, -179.9)).toBe(true);
    expect(near("RU", 64.73, 177.5)).toBe(true); // Anadyr
    // Far-side edges must not make western China look close to the US.
    expect(
      distanceToCountryKm(borders.US!, { latitude: 39, longitude: 100 }),
    ).toBeGreaterThan(5000);
  });
});
