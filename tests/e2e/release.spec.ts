import { expect, test } from "@playwright/test";

test("public pages expose release security headers and route-scoped CSP", async ({
  request,
}) => {
  const home = await request.get("/");
  expect(home.ok()).toBe(true);
  expect(home.headers()["strict-transport-security"]).toBe(
    "max-age=63072000; includeSubDomains; preload",
  );
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home.headers()["x-frame-options"]).toBe("DENY");
  expect(home.headers()["referrer-policy"]).toBe(
    "strict-origin-when-cross-origin",
  );
  expect(home.headers()["permissions-policy"]).toContain("camera=()");
  expect(home.headers()["content-security-policy"]).toContain(
    "connect-src 'self'",
  );
  expect(home.headers()["content-security-policy"]).not.toContain(
    "tiles.openfreemap.org",
  );

  const map = await request.get("/map");
  expect(map.ok()).toBe(true);
  expect(map.headers()["content-security-policy"]).toContain(
    "connect-src 'self' https://tiles.openfreemap.org",
  );
  expect(map.headers()["content-security-policy"]).toContain(
    "worker-src 'self' blob:",
  );

  const mapWorker = await request.get("/maplibre/maplibre-gl-worker.mjs");
  expect(mapWorker.ok()).toBe(true);
  expect(mapWorker.headers()["content-type"]).toContain(
    "application/javascript",
  );
  expect(mapWorker.headers()["content-security-policy"]).toContain(
    "connect-src 'self' https://tiles.openfreemap.org",
  );

  // The submission form's own policy: name services, map tiles and the
  // photo worker, on that route only (submission plan section 10.3).
  const submit = await request.get("/contribute/submit");
  expect(submit.ok()).toBe(true);
  const submitPolicy = submit.headers()["content-security-policy"];
  expect(submitPolicy).toContain(
    "connect-src 'self' https://api.inaturalist.org https://api.gbif.org https://tiles.openfreemap.org https://vercel.com",
  );
  // Hosted intake (Gate 5): Turnstile and presigned Blob uploads, here only.
  expect(submitPolicy).toContain(
    "frame-src 'self' https://challenges.cloudflare.com",
  );
  expect(home.headers()["content-security-policy"]).not.toContain(
    "challenges.cloudflare.com",
  );
  expect(submitPolicy).toContain("worker-src 'self' blob:");
  // The checking model's WebAssembly runtime (ADR 0019), on this route only.
  expect(submitPolicy).toContain("'wasm-unsafe-eval'");
  const checker = await request.get("/submission-checker/u2netp-309c846.onnx");
  expect(checker.ok()).toBe(true);
  expect(checker.headers()["cache-control"]).toContain("immutable");
  expect(submitPolicy).toContain(
    "https://inaturalist-open-data.s3.amazonaws.com",
  );
  expect(home.headers()["content-security-policy"]).not.toContain(
    "api.inaturalist.org",
  );
  expect(map.headers()["content-security-policy"]).not.toContain(
    "api.gbif.org",
  );
  expect(await submit.text()).toContain(
    '<meta name="robots" content="noindex, nofollow"/>',
  );

  const privacy = await request.get("/privacy");
  expect(privacy.ok()).toBe(true);
});

test("metadata, structured data, robots, and every sitemap route are valid", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Skull Collection");
  const canonicalUrl = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href");
  expect(canonicalUrl).not.toBeNull();
  expect(new URL(canonicalUrl!).pathname).toBe("/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /^https?:\/\//,
  );
  await expect(
    page.locator('meta[name="google-site-verification"]'),
  ).toHaveAttribute("content", "ODlKwghZiViS1rt0BR26wR8hbFN9IoK0QFybKUTI5RU");

  const structuredData = await page
    .locator('script[type="application/ld+json"]')
    .textContent();
  expect(structuredData).not.toBeNull();
  expect(JSON.parse(structuredData!)).toMatchObject({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Skull Collection",
    creator: {
      "@type": "Person",
      email: "mailto:rasmus.allesoee@gmail.com",
    },
  });

  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain("Allow: /");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const locations = [
    ...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g),
  ].map(([, location]) => location!);
  expect(locations.length).toBeGreaterThan(60);
  expect(
    locations.some((location) => new URL(location).pathname === "/privacy"),
  ).toBe(true);
  expect(
    locations.some((location) => new URL(location).pathname === "/compare"),
  ).toBe(true);
  for (const location of locations) {
    const route = new URL(location).pathname;
    const response = await request.get(route);
    expect(response.ok(), `${route} should resolve`).toBe(true);
  }
});

test("addresses outside the collection answer 404 with the not-found page", async ({
  page,
  request,
}) => {
  for (const route of [
    "/species/no-such-taxon",
    "/species/raccoon-dog/specimens/SPEC-9999",
    "/species/raccoon-dog/specimens/SPEC-9999/3d",
    "/species/raccoon-dog/specimens/SPEC-9999/3d/embed",
    "/taxonomy/order/no-such-order",
    "/3d/MODEL-9999",
  ]) {
    expect((await request.get(route)).status(), route).toBe(404);
  }
  await page.goto("/species/no-such-taxon");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "This path does not match a published record.",
    }),
  ).toBeVisible();
});
