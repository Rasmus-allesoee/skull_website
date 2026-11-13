import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";
import { getPublicRoutePaths } from "@/data/catalog";
import { getModels } from "@/data/models";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...getPublicRoutePaths(),
    ...getModels()
      .filter((model) => !model.preview)
      .map((model) => model.href),
  ].map((path) => ({
    url: new URL(path, siteConfig.url).toString(),
    changeFrequency: path === "/" || path === "/species" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/species" ? 0.9 : 0.7,
  }));
}
