import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { networkInterfaces } from "node:os";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { imageLoaderSizes, photoHostOrigins } from "./src/config/photos";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
// Specimen photographs come from their static host (ADR 0021).
const imageSources = ["img-src 'self' data: blob:", ...photoHostOrigins].join(
  " ",
);
const developmentScriptSources =
  process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : [];
const commonSecurityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "browsing-topics=(), camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  },
];
const defaultContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "frame-src 'self'",
  imageSources,
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  ["script-src 'self' 'unsafe-inline'", ...developmentScriptSources].join(" "),
  "worker-src 'none'",
  "connect-src 'self'",
].join("; ");
const mapContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "frame-src 'self'",
  imageSources,
  "font-src 'self' data: https://tiles.openfreemap.org",
  "style-src 'self' 'unsafe-inline'",
  ["script-src 'self' 'unsafe-inline'", ...developmentScriptSources].join(" "),
  "worker-src 'self' blob:",
  "connect-src 'self' https://tiles.openfreemap.org",
].join("; ");
// The submission form (submission plan section 10.3): taxon searches go to
// iNaturalist and GBIF, the map picker to OpenFreeMap, and the photo checker
// runs in a same-origin worker. iNaturalist reference photos come from two
// hosts. The checking model runs on onnxruntime-web's WebAssembly build
// (ADR 0019), so this route alone also allows compiling WebAssembly, as the
// 3D viewer's decoders do. Hosted intake (Gate 5) adds Cloudflare Turnstile's
// script and frame, and the Vercel Blob API that presigned photo uploads go
// to. Every other route keeps its own policy.
const submissionContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "frame-src 'self' https://challenges.cloudflare.com",
  `${imageSources} https://inaturalist-open-data.s3.amazonaws.com https://static.inaturalist.org`,
  "font-src 'self' data: https://tiles.openfreemap.org",
  "style-src 'self' 'unsafe-inline'",
  [
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com",
    ...developmentScriptSources,
  ].join(" "),
  "worker-src 'self' blob:",
  "connect-src 'self' https://api.inaturalist.org https://api.gbif.org https://tiles.openfreemap.org https://vercel.com",
].join("; ");
// The photo worker (`photo.worker.ts`, named "photo-analysis") gets its own
// policy from its script's response: the default one, plus compiling
// WebAssembly for the checking model's runtime (ADR 0019). Nothing else
// changes for other scripts.
const photoWorkerContentSecurityPolicy = defaultContentSecurityPolicy.replace(
  "script-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
);
const configuredModelOrigin = process.env.MODEL_ASSET_ORIGIN;
const verifiedModelOrigins = readdirSync(
  path.join(projectRoot, "content/models"),
)
  .filter((file) => file.endsWith(".json"))
  .flatMap((file) => {
    const model = JSON.parse(
      readFileSync(path.join(projectRoot, "content/models", file), "utf8"),
    );
    return model.publicationStatus === "published" && model.delivery
      ? [new URL(model.delivery.verifiedOrigin).origin]
      : [];
  });
if (configuredModelOrigin) {
  const url = new URL(configuredModelOrigin);
  const local =
    process.env.MODEL_PREVIEW === "1" &&
    !process.env.VERCEL &&
    ["127.0.0.1", "localhost"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.protocol !== "https:" && !(local && url.protocol === "http:"))
  )
    throw new Error("Invalid MODEL_ASSET_ORIGIN");
}
// The local preview serves drafts from loopback and published models from
// their verified host, so it needs both.
const localModelPreview =
  process.env.MODEL_PREVIEW === "1" && !process.env.VERCEL;
const modelOrigins = [
  ...new Set([
    ...(configuredModelOrigin ? [new URL(configuredModelOrigin).origin] : []),
    ...(!configuredModelOrigin || localModelPreview
      ? verifiedModelOrigins
      : []),
  ]),
];
const modelContentSecurityPolicy = defaultContentSecurityPolicy
  .replace("worker-src 'none'", "worker-src 'self' blob:")
  .replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")
  .replace(
    "connect-src 'self'",
    ["connect-src 'self' blob:", ...modelOrigins].join(" "),
  );
const localDevelopmentOrigins = new Set(["127.0.0.1", "0.0.0.0"]);
for (const addresses of Object.values(networkInterfaces())) {
  for (const address of addresses ?? []) {
    if (address.family === "IPv4" && !address.internal) {
      localDevelopmentOrigins.add(address.address);
    }
  }
}

const nextConfig: NextConfig = {
  allowedDevOrigins: [...localDevelopmentOrigins],
  // The dev indicator otherwise covers controls inside the preview iframe.
  ...(process.env.MODEL_PREVIEW === "1" ? { devIndicators: false } : {}),
  // Every image width is a file that already exists, so nothing is resized
  // on request (ADR 0021): specimen photos' fixed variants on their host,
  // and build-time variants of the site's own images under /_img/.
  images: {
    loader: "custom",
    loaderFile: "./src/lib/imageLoader.ts",
    ...imageLoaderSizes,
    qualities: [55, 70, 80, 90, 100],
  },
  // Hosted intake re-checks submissions with the same generated data the
  // form was built with (submission plan section 5.7); the route handlers
  // read it from disk, so it is traced into their functions.
  outputFileTracingIncludes: {
    "/api/submissions/*": [
      "./.generated/collection.json",
      "./.generated/measurement-reference-v1.json",
      "./.generated/bird-measurement-reference-v1.json",
      "./.generated/correction-bases.json",
      "./.generated/submission-reference-ranges-v1.json",
      "./.generated/submission-photo-fingerprints-v1.json",
      "./content/submissions/rules-config.json",
      "./content/submissions/country-borders.json",
    ],
  },
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      ...[
        "/species/:taxonSlug/specimens/:specimenId/3d/embed",
        "/3d/:modelId((?:MODEL|SPEC)-\\d{4,})/embed",
      ].map((source) => ({
        source,
        headers: [
          ...commonSecurityHeaders.filter(
            (header) => header.key !== "X-Frame-Options",
          ),
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: modelContentSecurityPolicy.replace(
              "frame-ancestors 'none'",
              "frame-ancestors 'self'",
            ),
          },
        ],
      })),
      {
        source: "/species/:taxonSlug/specimens/:specimenId/3d",
        headers: [
          ...commonSecurityHeaders,
          { key: "Content-Security-Policy", value: modelContentSecurityPolicy },
        ],
      },
      {
        source: "/3d/:modelId(MODEL-\\d{4,})",
        headers: [
          ...commonSecurityHeaders,
          { key: "Content-Security-Policy", value: modelContentSecurityPolicy },
        ],
      },
      {
        source: "/model-decoders/:path*",
        headers: [
          ...commonSecurityHeaders,
          { key: "Content-Security-Policy", value: modelContentSecurityPolicy },
        ],
      },
      {
        source: "/_next/static/chunks/:worker(photo-analysis\\.[0-9a-f]+\\.js)",
        headers: [
          ...commonSecurityHeaders,
          {
            key: "Content-Security-Policy",
            value: photoWorkerContentSecurityPolicy,
          },
        ],
      },
      {
        // The checking model, under a versioned name.
        source: "/submission-checker/:path*",
        headers: [
          ...commonSecurityHeaders,
          {
            key: "Content-Security-Policy",
            value: submissionContentSecurityPolicy,
          },
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Scan renders carry their content hash in the address, so a returning
        // visitor never has to ask for them again.
        source: "/media/models/:path*",
        has: [{ type: "query", key: "v" }],
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/contribute/submit",
        headers: [
          ...commonSecurityHeaders,
          {
            key: "Content-Security-Policy",
            value: submissionContentSecurityPolicy,
          },
        ],
      },
      {
        source: "/map/:path*",
        headers: [
          ...commonSecurityHeaders,
          { key: "Content-Security-Policy", value: mapContentSecurityPolicy },
        ],
      },
      {
        // MapLibre v6 loads its module worker as a same-origin public asset.
        // The worker fetches the OpenFreeMap vector tiles itself, so it needs
        // the same route-scoped CSP allowance as the /map document.
        source: "/maplibre/:path*",
        headers: [
          ...commonSecurityHeaders,
          { key: "Content-Security-Policy", value: mapContentSecurityPolicy },
        ],
      },
      {
        source:
          "/((?!map(?:/|$)|maplibre(?:/|$)|model-decoders(?:/|$)|submission-checker(?:/|$)|_next/static/chunks/photo-analysis\\.[0-9a-f]+\\.js$|contribute/submit/?$|3d/MODEL-[0-9]{4,}/?$|3d/(?:MODEL|SPEC)-[0-9]{4,}/embed/?$|species/[^/]+/specimens/[^/]+/3d(?:/|$)).*)",
        headers: [
          ...commonSecurityHeaders,
          {
            key: "Content-Security-Policy",
            value: defaultContentSecurityPolicy,
          },
        ],
      },
    ];
  },
  turbopack: {
    root: projectRoot,
  },
  // The build checks application code only. Tests import fixtures under
  // tests/, which deployments leave out (.vercelignore); `pnpm check`
  // type-checks them with the full tsconfig.json.
  typescript: {
    tsconfigPath: "tsconfig.build.json",
  },
};

export default nextConfig;
