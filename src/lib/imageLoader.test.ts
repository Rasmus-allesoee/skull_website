import { describe, expect, it } from "vitest";

import { imageLoaderSizes, photoVariantWidths } from "@/config/photos";

import imageLoader from "./imageLoader";

const host = "https://skull-collection-media.skull-collection.workers.dev";
const master = `${host}/specimens/SPEC-0001/lateral-5c53a02cc0bb/3200.webp`;
const portrait = `${host}/specimens/SPEC-0011/ventral-0123456789ab/2133.webp`;

describe("image loader (ADR 0021)", () => {
  it("asks only for widths that exist as files", () => {
    expect([
      ...imageLoaderSizes.imageSizes,
      ...imageLoaderSizes.deviceSizes,
    ]).toEqual([...photoVariantWidths, 3200]);
  });

  it("maps a photo to its variant, and to its master when no narrower", () => {
    expect(imageLoader({ src: master, width: 320 })).toBe(
      `${host}/specimens/SPEC-0001/lateral-5c53a02cc0bb/320.webp`,
    );
    expect(imageLoader({ src: master, width: 1600, quality: 90 })).toBe(
      `${host}/specimens/SPEC-0001/lateral-5c53a02cc0bb/1600.webp`,
    );
    expect(imageLoader({ src: master, width: 800 })).toBe(
      `${host}/specimens/SPEC-0001/lateral-5c53a02cc0bb/800.webp`,
    );
    expect(imageLoader({ src: master, width: 3200 })).toBe(master);
    // A portrait master 2,133 px wide has variants up to 1,600 px.
    expect(imageLoader({ src: portrait, width: 1600 })).toBe(
      `${host}/specimens/SPEC-0011/ventral-0123456789ab/1600.webp`,
    );
    expect(imageLoader({ src: portrait, width: 3200 })).toBe(portrait);
  });

  it("maps the site's own images to their build-time variants", () => {
    expect(
      imageLoader({ src: "/media/home/home-map.webp?v=12", width: 640 }),
    ).toBe("/_img/640/media/home/home-map.webp");
  });

  it("leaves every other address as it is", () => {
    const inaturalist =
      "https://inaturalist-open-data.s3.amazonaws.com/photos/1/square.jpg";
    expect(imageLoader({ src: inaturalist, width: 320 })).toBe(inaturalist);
    expect(imageLoader({ src: `${host}/other.webp`, width: 320 })).toBe(
      `${host}/other.webp`,
    );
    expect(imageLoader({ src: "blob:abc", width: 320 })).toBe("blob:abc");
  });
});
