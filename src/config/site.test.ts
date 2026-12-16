import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { photoFilesSchema, photoFileUrl } from "@/domain/content/photoFiles";

import { resolveSiteUrl, siteConfig } from "./site";

describe("site URL resolution", () => {
  it("prefers the explicit canonical URL and removes its trailing slash", () => {
    expect(
      resolveSiteUrl({
        NEXT_PUBLIC_SITE_URL: "https://skulls.example/",
        VERCEL_PROJECT_PRODUCTION_URL: "skull-collection.vercel.app",
      }),
    ).toBe("https://skulls.example");
  });

  it("uses Vercel's stable production domain before a deployment URL", () => {
    expect(
      resolveSiteUrl({
        VERCEL_PROJECT_PRODUCTION_URL: "skull-collection.vercel.app",
        VERCEL_URL: "skull-collection-git-release.vercel.app",
      }),
    ).toBe("https://skull-collection.vercel.app");
  });

  it("keeps local development deterministic", () => {
    expect(resolveSiteUrl({})).toBe("http://localhost:3000");
  });
});

describe("default social image", () => {
  it("is a recorded file on the photo host", () => {
    const record = photoFilesSchema.parse(
      JSON.parse(
        readFileSync(
          path.join(process.cwd(), "content/media-files/SPEC-0001.json"),
          "utf8",
        ),
      ),
    );
    const urls = record.photos.flatMap((photo) => [
      photoFileUrl(record.origin, photo),
      ...photo.variants.map((variant) =>
        photoFileUrl(record.origin, photo, variant.width),
      ),
    ]);
    expect(urls).toContain(siteConfig.defaultOgImage);
  });
});
