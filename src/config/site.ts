export function resolveSiteUrl(
  environment: Readonly<Record<string, string | undefined>>,
): string {
  const explicitUrl = environment.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicitUrl) return explicitUrl.replace(/\/$/, "");

  const vercelHost =
    environment.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    environment.VERCEL_URL?.trim();
  return vercelHost ? `https://${vercelHost}` : "http://localhost:3000";
}

export const siteConfig = {
  description:
    "A visual-first online natural-history museum for animal skulls, their measurements, provenance, and preparation.",
  url: resolveSiteUrl(process.env),
  name: "Skull Collection",
  shortDescription: "A visual archive of animal skulls.",
  featuredTaxonId: "TAX-0001",
  // The raccoon dog's lateral photo, its 1,600 px variant on the photo host
  // (ADR 0021). Published paths never change; site.test.ts checks it is a
  // recorded file.
  defaultOgImage:
    "https://skull-collection-media.skull-collection.workers.dev/specimens/SPEC-0001/lateral-fd2598ea0db2/1600.webp",
  contactEmail: "rasmus.allesoee@gmail.com",
  navigation: [
    { label: "Home", href: "/" },
    { label: "Species", href: "/species" },
    { label: "3D models", href: "/3d" },
    { label: "Map", href: "/map" },
    { label: "Compare", href: "/compare" },
    { label: "Statistics", href: "/statistics" },
    { label: "Measurements", href: "/methodology" },
    { label: "Preparation guide", href: "/guides/skull-preparation" },
    { label: "Contribute", href: "/contribute" },
  ],
  copyright: "© 2026 Rasmus. All rights reserved.",
} as const;

export type SiteConfig = typeof siteConfig;
