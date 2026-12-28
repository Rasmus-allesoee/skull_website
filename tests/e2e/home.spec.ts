import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("home and catalog expose published records with metadata and no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Skull Collection");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "A visual archive of animal skulls.",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Explore the collection" }),
  ).toHaveAttribute("href", "/species");
  await expect(page.locator(".specimen-field-link")).toHaveCount(16);
  await expect(
    page.getByRole("link", { name: /^Species catalog\b/ }),
  ).toHaveAttribute("href", "/species");
  await expect(
    page.getByRole("link", { name: /^Collection map\b/ }),
  ).toHaveAttribute("href", "/map");
  await expect(
    page.getByRole("link", { name: /^Measurements .+/ }),
  ).toHaveAttribute("href", "/methodology");
  await expect(
    page.getByRole("link", {
      name: /^Preparation guide .+/,
    }),
  ).toHaveAttribute("href", "/guides/skull-preparation");
  await expect(page.locator(".home-hub-card-species img")).toHaveAttribute(
    "src",
    /species-catalog-thumbnail/,
  );
  await expect(page.locator(".home-hub-card-map img")).toHaveAttribute(
    "src",
    /map-thumbnail/,
  );
  await expect(page.locator(".home-hub-card-measurements img")).toHaveAttribute(
    "src",
    /measurements-thumbnail/,
  );
  await expect(page.locator(".home-hub-card-preparation img")).toHaveAttribute(
    "src",
    /preparation-guide-thumbnail/,
  );
  await expect(page.locator(".home-hub-card-statistics img")).toHaveAttribute(
    "src",
    /skull-statistics-thumbnail/,
  );
  await expect(page.locator(".home-hub-card-comparison img")).toHaveAttribute(
    "src",
    /skull-comparison-thumbnail/,
  );
  await expect(
    page.getByRole("link", {
      name: /^Compare skulls .+/,
    }),
  ).toHaveAttribute("href", "/compare");
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  await expect(page.locator(".maplibregl-map")).toHaveCount(0);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Skull Collection",
  );

  let accessibilityScanResults = await new AxeBuilder({ page }).analyze();
  expect(accessibilityScanResults.violations).toEqual([]);

  await page.getByRole("link", { name: "Explore the collection" }).click();
  await expect(page).toHaveURL("/species");
  await expect(page).toHaveTitle("Species catalog | Skull Collection");
  await expect(
    page.getByRole("heading", { level: 1, name: "Species" }),
  ).toBeVisible();
  await expect(
    page.locator(".catalog-active-state").getByText("16 taxa", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Collection taxa" })
      .getByRole("link", { name: /Raccoon dog/i }),
  ).toHaveAttribute("href", "/species/raccoon-dog");
  accessibilityScanResults = await new AxeBuilder({ page }).analyze();
  expect(accessibilityScanResults.violations).toEqual([]);
});

test("keyboard inspection settles the scene, dismisses and opens the correct record", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const field = page.locator(".specimen-field");
  const links = field.locator(".specimen-field-link");
  const ids = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const batch = await links.evaluateAll((links) =>
      links.map((a) => a.getAttribute("href")!),
    );
    expect(new Set(batch).size).toBe(16);
    batch.forEach((id) => ids.add(id));
    await page.getByRole("button", { name: /^Shuffle/ }).click();
  }
  expect(ids.size).toBeGreaterThan(16);
  const link = links.first();
  const href = await link.getAttribute("href");
  await link.focus();
  await expect(field.locator(".specimen-field-identity")).toContainText(
    "Red fox",
  );
  await page.keyboard.press("Enter");
  await expect(field).toHaveAttribute("data-playing", "false");
  await expect(
    page.getByRole("button", { name: "Back to field" }),
  ).toBeFocused();
  await expect(field.locator("iframe")).toHaveCount(0);
  const preview = field.getByRole("group", { name: /Red fox turntable/ });
  await preview.focus();
  await page.keyboard.press("ArrowRight");
  await expect(preview).toHaveAttribute("data-turntable-frame", "turned");
  await expect(field.locator("iframe")).toHaveCount(0);
  await expect(field.locator(".field-caption")).toContainText("Vulpes vulpes");
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
  await page.keyboard.press("Space");
  await page.getByRole("link", { name: "View specimen", exact: true }).click();
  await expect(page).toHaveURL(href!);
});

test("touch inspection and deliberate navigation work without hover", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto("/");
  const field = page.locator(".specimen-field");
  await expect(field.locator(".specimen-field-link:visible")).toHaveCount(9);
  const link = field.locator(".specimen-field-link").first();
  await expect(field).toHaveAttribute("data-playing", "true");
  const rect = (await link.boundingBox())!;
  await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await expect(field.locator(".field-caption")).toBeVisible();
  await expect(field.locator(".field-caption a")).toHaveAttribute(
    "href",
    (await link.getAttribute("href"))!,
  );
  await page.getByRole("button", { name: "Back to field" }).tap();
  await expect(field.locator(".field-caption")).toHaveCount(0);
  await expect(field).toHaveAttribute("data-playing", "true");
  await context.close();
});

test("motion can be stopped and respects reduced motion, including scan requests", async ({
  page,
}) => {
  const motion: string[] = [];
  page.on("request", (r) => {
    if (/-(sweep-\d\.avif|arc\.webp)/.test(r.url())) motion.push(r.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const field = page.locator(".specimen-field");
  await page.locator(".specimen-field-link").nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(field.locator(".field-caption a")).toBeVisible();
  await expect(field.locator("button", { hasText: "Load 3D" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect(motion).toHaveLength(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(field.locator("canvas[data-ready]").first()).toBeVisible();
  // Only the sheets next to the resting pose are fetched at first.
  expect(motion.every((url) => /-sweep-[02]\.avif/.test(url))).toBe(true);
  const toned = field.locator('canvas[data-toned="true"]');
  await expect(toned.first()).toBeVisible();
  await page.getByRole("button", { name: "Pause motion" }).click();
  await expect(field).toHaveAttribute("data-playing", "false");
  await expect(toned).toHaveCount(0);
  await page.getByRole("button", { name: "Resume motion" }).click();
  await expect(field).toHaveAttribute("data-playing", "true");
  await page.mouse.move(160, 194);
  await expect
    .poll(() =>
      field.evaluate((el) =>
        (el as HTMLElement).style.getPropertyValue("--pointer-x"),
      ),
    )
    .not.toBe("");
  // A highlighted scan gets its own look back from the stylesheet.
  const scans = field.locator(".specimen-field-link:has(canvas)");
  await expect(toned).toHaveCount(await scans.count());
  await scans.first().focus();
  await expect(scans.first().locator("canvas")).not.toHaveAttribute(
    "data-toned",
  );
});

test("scan and photo hit areas leave transparent corners open and identities stay inside the field", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const field = page.locator(".specimen-field");
  const links = field.locator(".specimen-field-link");
  await expect(field.locator(".field-scan span").first()).toHaveAttribute(
    "style",
    /polygon/,
  );
  for (const i of [0, 1, 2, 7]) {
    const link = links.nth(i);
    const hitsCorner = await link.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(
          Math.max(0, r.left + 1),
          Math.max(0, r.top + 1),
        ),
      );
    });
    expect(hitsCorner).toBe(false);
    await link.focus();
    const bounds = (await field.boundingBox())!;
    const label = (await field
      .locator(".specimen-field-identity")
      .boundingBox())!;
    expect(label.x).toBeGreaterThanOrEqual(bounds.x);
    expect(label.x + label.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    expect(label.y).toBeGreaterThanOrEqual(bounds.y);
    expect(label.y + label.height).toBeLessThanOrEqual(
      bounds.y + bounds.height,
    );
  }
});

test("independent scans have their own links and an isolated on-demand viewer", async ({
  page,
}) => {
  await page.goto("/");
  const link = page.locator('.specimen-field-link[href^="/3d/"]').first();
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("link", { name: "Model details" }),
  ).toHaveAttribute("href", (await link.getAttribute("href"))!);
  const frame = page.locator(".field-viewer");
  await expect(frame).toHaveCount(0);
  await page.route("**/*.glb", (r) => r.abort());
  await page.getByRole("button", { name: /Load 3D/ }).click();
  await expect(frame).toHaveAttribute(
    "src",
    (await link.getAttribute("href")) + "/embed",
  );
  await expect(frame.contentFrame().locator(".model-stage")).toBeVisible();
  await page.getByRole("button", { name: "Back to field" }).click();
  await expect(frame).toHaveCount(0);
});

test("source totals keep destination links scoped and the directory responds to focus", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Collection totals" })
    .selectOption("community");
  const summary = page.locator(".collection-summary");
  await expect(
    summary.getByRole("link", { name: "0 Specimens" }),
  ).toHaveAttribute("href", "/species?mode=specimens&source=community");
  await expect(
    summary.getByRole("link", { name: "0 3D models" }),
  ).toHaveAttribute("href", "/3d?source=community");
  const contribute = page.locator(".home-hub-card-contribute");
  await contribute.focus();
  await expect(contribute.locator(".hub-picture")).toHaveCSS("opacity", "1");
  await expect(contribute).toHaveAttribute("href", "/contribute");
  await expect(contribute.locator("img")).toHaveAttribute(
    "src",
    /contribute-thumbnail/,
  );
});

test("Home reflows without overflow and simplifies motion and color-dependent treatment", async ({
  page,
}) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 820, height: 900 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const geometry = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      fieldLinks: [...document.querySelectorAll(".specimen-field-link")]
        .filter((el) => el.getClientRects().length)
        .map((link) => {
          const box = link.getBoundingClientRect();
          return { width: box.width, height: box.height };
        }),
      summaryHeight: document
        .querySelector(".collection-summary")
        ?.getBoundingClientRect().height,
    }));
    expect(geometry.overflow).toBeLessThanOrEqual(0);
    expect(
      geometry.fieldLinks.every(
        (target) => target.width >= 44 && target.height >= 44,
      ),
    ).toBe(true);
    if (viewport.width <= 390) {
      expect(geometry.summaryHeight).toBeLessThan(160);
    }
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const reducedTransitionSeconds = await page
    .locator(".specimen-field-link")
    .first()
    .evaluate((element) => {
      const duration = getComputedStyle(element).transitionDuration;
      const parsed = Number.parseFloat(duration);
      return Number.isFinite(parsed) ? parsed : 0;
    });
  expect(reducedTransitionSeconds).toBeLessThanOrEqual(0.001);

  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  const specimenLink = page.locator(".specimen-field-link").first();
  await specimenLink.focus();
  await expect(specimenLink).toBeFocused();
  await expect(page.locator(".specimen-field-identity")).toBeVisible();
});

test("a failed Home image does not remove the surrounding navigation", async ({
  page,
}) => {
  await page.route(/preparation-guide-thumbnail/, (route) => route.abort());
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 3, name: "Preparation guide" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: /^Preparation guide .+/,
    }),
  ).toHaveAttribute("href", "/guides/skull-preparation");
  await expect(page.locator(".specimen-field-link")).toHaveCount(16);
});

test("family galleries form a three-column desktop grid and the compact specimen chooser opens exact records", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/taxonomy/order/carnivora");

  const mustelidae = page.getByRole("region", { name: "Mustelidae" });
  const mustelidCards = mustelidae.locator(".collection-card");
  await expect(mustelidCards).toHaveCount(3);
  const boxes = await mustelidCards.evaluateAll((cards) =>
    cards.map((card) => {
      const box = card.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width };
    }),
  );
  expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1);
  expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
  expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x);

  await page.goto("/species");
  const sealCard = page.locator(".taxon-card", { hasText: "Harbour seal" });
  await sealCard.getByRole("button", { name: "Choose from 3 skulls" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a specimen" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".specimen-quick-record-link")).toHaveCount(3);
  await expect(dialog.locator(".specimen-quick-compare")).toHaveCount(3);
  await expect(dialog.getByText("Age", { exact: true }).first()).toBeVisible();
  await expect(dialog.getByText("Sex", { exact: true }).first()).toBeVisible();
  await expect(
    dialog.getByText("Length", { exact: true }).first(),
  ).toBeVisible();
  await expect(dialog.getByText("Mass", { exact: true }).first()).toBeVisible();
  await expect(
    dialog.getByText("Condition", { exact: true }).first(),
  ).toBeVisible();
  await expect(dialog.getByText("Date", { exact: true }).first()).toBeVisible();
  await expect(dialog.getByText("N/A", { exact: true }).first()).toBeVisible();
  await expect(dialog.getByText("Ex.", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Oct 2024", { exact: true })).toBeVisible();
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.width).toBeLessThan(800);
  const centerX = await page.evaluate(
    () => document.documentElement.clientWidth / 2,
  );
  expect(Math.abs(dialogBox!.x + dialogBox!.width / 2 - centerX)).toBeLessThan(
    2,
  );
  expect(Math.abs(dialogBox!.y + dialogBox!.height / 2 - 450)).toBeLessThan(2);

  await dialog
    .locator(".specimen-quick-record-link", { hasText: "SPEC-0013" })
    .click();
  await expect(page).toHaveURL("/species/harbour-seal/specimens/SPEC-0013");
  await expect(page.getByText("Exact specimen record")).toBeVisible();
});

test("mobile catalog remains single-column and the specimen chooser stays within the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/species");

  const firstCards = page
    .locator(".catalog-grid")
    .first()
    .locator(".collection-card");
  const cardBoxes = await firstCards.evaluateAll((cards) =>
    cards.slice(0, 2).map((card) => {
      const box = card.getBoundingClientRect();
      return { x: box.x, y: box.y };
    }),
  );
  if (cardBoxes.length === 2) {
    expect(Math.round(cardBoxes[0]!.x)).toBe(Math.round(cardBoxes[1]!.x));
    expect(cardBoxes[0]!.y).toBeLessThan(cardBoxes[1]!.y);
  }

  const sealCard = page.locator(".taxon-card", { hasText: "Harbour seal" });
  await sealCard.scrollIntoViewIfNeeded();
  await sealCard.getByRole("button", { name: "Choose from 3 skulls" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a specimen" });
  const geometry = await dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  expect(geometry.left).toBeGreaterThanOrEqual(0);
  expect(geometry.right).toBeLessThanOrEqual(390);
  expect(geometry.top).toBeGreaterThanOrEqual(0);
  expect(geometry.bottom).toBeLessThanOrEqual(844);
  expect(geometry.pageOverflow).toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
});

test("Home, taxonomy, and exact specimen routes remain useful without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();

  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "A visual archive of animal skulls.",
    }),
  ).toBeVisible();
  await expect(page.locator(".specimen-field-link")).toHaveCount(16);
  await expect(page.getByRole("button", { name: /^Shuffle/i })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /^Collection map\b/ }),
  ).toHaveAttribute("href", "/map");
  await expect(
    page.getByRole("link", {
      name: /^Compare skulls .+/,
    }),
  ).toHaveAttribute("href", "/compare");

  await page.goto("/taxonomy/family/canidae");
  await expect(
    page.getByRole("heading", { level: 1, name: "Canidae" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Raccoon dog/i }),
  ).toHaveAttribute("href", "/species/raccoon-dog");

  await page.goto("/species/raccoon-dog/specimens/SPEC-0001");
  await expect(
    page.getByRole("heading", { level: 1, name: "Raccoon dog" }),
  ).toBeVisible();
  await expect(page.getByText("Exact specimen record")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Measurements" }),
  ).toBeVisible();

  await context.close();
});

test("sitemap, robots, and unknown taxonomy routes reflect the static public surface", async ({
  request,
  page,
}) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const sitemapBody = await sitemap.text();
  expect(sitemapBody).toContain("/methodology");
  expect(sitemapBody).toContain("/compare");
  expect(sitemapBody).toContain("/statistics");
  expect(sitemapBody).toContain("/privacy");
  expect(sitemapBody).toContain("/taxonomy/class/mammals");
  expect(sitemapBody).toContain("/species/raccoon-dog/specimens/SPEC-0001");

  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain("Sitemap:");

  await page.goto("/taxonomy/class/not-a-reviewed-class");
  await expect(
    page.getByRole("heading", {
      name: "This path does not match a published record.",
    }),
  ).toBeVisible();
});
