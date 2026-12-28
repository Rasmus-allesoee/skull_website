import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Page } from "@playwright/test";

import { photoHostOrigins } from "../../src/config/photos";
import type { PhotoFiles } from "../../src/domain/content/photoFiles";

/**
 * A specimen photo's master on its static host (ADR 0021): an immutable
 * folder named after the file's SHA-256, holding `{width}.webp` files.
 */
function photoMaster(specimenId: string, view: string): RegExp {
  return new RegExp(
    `^https://[^/]+/specimens/${specimenId}/${view}-[0-9a-f]{12}/\\d+\\.webp$`,
  );
}

/** The outline recorded for a photo, which changes when it is published again. */
function outline(specimenId: string, view: string): string {
  const { photos } = JSON.parse(
    readFileSync(`content/media-files/${specimenId}.json`, "utf8"),
  ) as PhotoFiles;
  const { x, y, width, height } = photos.find(
    (photo) => photo.view === view,
  )!.subject_bounds;
  return `${x} ${y} ${width} ${height}`;
}

const taxonPath = "/species/raccoon-dog";
const specimenPath = "/species/raccoon-dog/specimens/SPEC-0001";

test("taxon/default and exact specimen deep links are static, distinct, and accessible", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto(taxonPath);
  await expect(page).toHaveTitle("Raccoon dog skull | Skull Collection");
  await expect(
    page.getByRole("heading", { level: 1, name: "Raccoon dog" }),
  ).toBeVisible();
  await expect(page.getByText("Default taxon display")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`${taxonPath}$`),
  );
  await expect(
    page
      .getByLabel("Collection record")
      .getByText("Sex", { exact: true })
      .locator("..")
      .getByText("Female"),
  ).toBeVisible();
  await expect(
    page.getByText("Owner", { exact: true }).locator("..").getByText("Rasmus"),
  ).toBeVisible();
  await expect(
    page.locator(".record-primary-value").filter({ hasText: /^Good$/ }),
  ).toBeVisible();
  await expect(page.getByText("Cited profile")).toHaveCount(0);
  await expect(
    page.getByText("© 2026 Rasmus. All rights reserved."),
  ).toBeVisible();

  const accessibilityScanResults = await new AxeBuilder({ page }).analyze();
  expect(accessibilityScanResults.violations).toEqual([]);

  await page.getByRole("link", { name: /SPEC-0001/ }).click();
  await expect(page).toHaveURL(specimenPath);
  await expect(page).toHaveTitle(
    "Raccoon dog skull · SPEC-0001 | Skull Collection",
  );
  await expect(page.getByText("Exact specimen record")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`${specimenPath}$`),
  );
  expect(consoleErrors).toEqual([]);
});

test("switching physical specimens preserves the current scroll position", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/species/harbour-seal");

  const selector = page.getByRole("navigation", {
    name: "Specimen selector",
  });
  await page.evaluate(() => window.scrollTo({ top: 80, behavior: "instant" }));
  await selector.getByRole("button", { name: /specimens/ }).click();
  await expect(
    selector.getByRole("link", { name: /SPEC-0013/ }).locator("img"),
  ).toBeVisible();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  expect(scrollBefore).toBeGreaterThan(0);

  await selector.getByRole("link", { name: /SPEC-0013/ }).click();
  await expect(page).toHaveURL("/species/harbour-seal/specimens/SPEC-0013");
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThanOrEqual(scrollBefore - 8);
  await expect(page.getByText("Exact specimen record")).toBeVisible();
});

test("wide inspection keeps the photo and zoom while moving the record below", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1380, height: 900 });
  await page.goto(specimenPath);
  const gallery = page.locator(".gallery-stage");
  const width = (await gallery.boundingBox())!.width;
  await page.getByRole("button", { name: "Show dorsal view" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  const wide = page.getByRole("button", { name: "Wide view" });
  await wide.click();
  await expect(
    page.getByRole("navigation", { name: "On this page" }),
  ).toBeVisible();
  expect((await gallery.boundingBox())!.width).toBeGreaterThan(width + 250);
  expect((await page.locator("#record").boundingBox())!.y).toBeGreaterThan(
    (await gallery.boundingBox())!.height,
  );
  await wide.click();
  await expect(page.getByText("4 / 6 · Dorsal")).toBeVisible();
  await expect(page.getByRole("status", { name: "Zoom level" })).toHaveText(
    "150%",
  );
  await expect(
    page.getByRole("navigation", { name: "On this page" }),
  ).toBeHidden();
});

test("desktop gallery selects views and zooms the photograph in place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(specimenPath);
  const gallery = page.getByLabel(/Raccoon dog gallery/);
  const level = page.getByRole("status", { name: "Zoom level" });
  const picture = page.locator(".gallery-image");

  await page.getByRole("button", { name: "Show dorsal view" }).click();
  await expect(page.getByText("4 / 6 · Dorsal")).toBeVisible();

  await gallery.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("5 / 6 · Ventral")).toBeVisible();

  await gallery.dispatchEvent("pointerdown", {
    clientX: 300,
    clientY: 200,
    pointerId: 1,
    pointerType: "pen",
  });
  await gallery.dispatchEvent("pointerup", {
    clientX: 100,
    clientY: 205,
    pointerId: 1,
    pointerType: "pen",
  });
  await expect(page.getByText("6 / 6 · Mandible — dorsal")).toBeVisible();
  // The stage draws the validated full-resolution master, so zoom needs no second image.
  await expect(picture.locator("image")).toHaveAttribute(
    "href",
    photoMaster("SPEC-0001", "mandible-dorsal"),
  );
  await expect(page.locator("dialog.inspection-dialog")).toHaveCount(0);

  await gallery.evaluate((stage) =>
    stage.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const box = (await gallery.boundingBox())!;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const unzoomed = await picture.getAttribute("viewBox");

  // Plain scrolling over the photograph keeps scrolling the page and explains zoom.
  await page.mouse.move(centre.x, centre.y);
  const scrollBefore = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 240);
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeGreaterThan(scrollBefore);
  await expect(level).toHaveText("100%");
  await expect(page.locator(".gallery-zoom-hint")).toHaveAttribute(
    "data-visible",
    "true",
  );

  // Ctrl/⌘-scroll and trackpad pinches (ctrl-wheel) zoom without moving the page.
  await gallery.evaluate((stage) =>
    stage.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const pageY = await page.evaluate(() => scrollY);
  await page.mouse.move(centre.x, centre.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -360);
  await page.keyboard.up("Control");
  await expect(level).not.toHaveText("100%");
  expect(await page.evaluate(() => scrollY)).toBe(pageY);
  const pinch = await gallery.evaluate((element) => {
    const event = new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      clientX: innerWidth / 2,
      clientY: innerHeight / 2,
      ctrlKey: true,
      deltaY: -40,
    });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(pinch).toBe(true);
  await expect(gallery).toHaveAttribute("data-zoomed", "true");

  // Dragging and plain scrolling move the enlarged picture.
  const beforeDrag = await picture.getAttribute("viewBox");
  await page.mouse.move(centre.x, centre.y);
  await page.mouse.down();
  await page.mouse.move(centre.x + 90, centre.y + 50, { steps: 4 });
  await page.mouse.up();
  await expect(picture).not.toHaveAttribute("viewBox", beforeDrag ?? "");
  const beforeWheelPan = await picture.getAttribute("viewBox");
  await page.mouse.wheel(0, 120);
  await expect(picture).not.toHaveAttribute("viewBox", beforeWheelPan ?? "");
  expect(await page.evaluate(() => scrollY)).toBe(pageY);

  // While enlarged, arrows pan; 0 resets; then arrows change view again.
  await gallery.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("6 / 6 · Mandible — dorsal")).toBeVisible();
  await page.keyboard.press("0");
  await expect(level).toHaveText("100%");
  await expect(picture).toHaveAttribute("viewBox", unzoomed ?? "");

  // Double-click zooms in at the pointer and out again.
  await gallery.dblclick({
    position: { x: box.width * 0.3, y: box.height / 2 },
  });
  await expect(level).toHaveText("250%");
  await gallery.dblclick({
    position: { x: box.width * 0.3, y: box.height / 2 },
  });
  await expect(level).toHaveText("100%");

  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(level).toHaveText("150%");
  await page.getByRole("button", { name: "Reset zoom" }).click();
  await expect(level).toHaveText("100%");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await gallery.focus();
  await page.keyboard.press("Escape");
  await expect(level).toHaveText("100%");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("1 / 6 · Lateral")).toBeVisible();

  const accessibility = await new AxeBuilder({ page })
    .include(".gallery")
    .analyze();
  expect(accessibility.violations).toEqual([]);
});

test("corrected lateral and oblique derivatives face right without escaping their gallery frames", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const correctedSpecimens = [
    {
      id: "SPEC-0003",
      path: "/species/domestic-cat/specimens/SPEC-0003",
    },
    {
      id: "SPEC-0013",
      path: "/species/harbour-seal/specimens/SPEC-0013",
    },
    {
      id: "SPEC-0018",
      path: "/species/red-fox/specimens/SPEC-0018",
    },
  ];

  for (const specimen of correctedSpecimens) {
    await page.goto(specimen.path);
    await expect(page.locator(".gallery-image image")).toHaveAttribute(
      "href",
      photoMaster(specimen.id, "lateral"),
    );
    await expectGalleryImageInsideStage(page);

    await page.getByRole("button", { name: "Show oblique view" }).click();
    await expect(page.locator(".gallery-image image")).toHaveAttribute(
      "href",
      photoMaster(specimen.id, "oblique"),
    );
    await expectGalleryImageInsideStage(page);
  }
});

test("normal-window desktop layout shows the gallery, measurements and controls on entry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 696 });
  await page.goto(taxonPath);
  await expect(
    page.getByRole("heading", { name: "Measurements" }),
  ).toBeInViewport();
  await expect(
    page.getByText("Maximum skull length", { exact: true }).first(),
  ).toBeInViewport();
  const visibleBottom = await page.evaluate(() => innerHeight);
  const stageBox = await page.locator(".gallery-stage").boundingBox();
  const controlsBox = await page.locator(".gallery-controls").boundingBox();
  const thumbnailRail = page.locator(".gallery-thumbnails");
  const thumbnailRailBox = await thumbnailRail.boundingBox();
  expect(stageBox).not.toBeNull();
  expect(controlsBox).not.toBeNull();
  expect(thumbnailRailBox).not.toBeNull();
  expect(stageBox!.height / visibleBottom).toBeGreaterThanOrEqual(0.54);
  expect(stageBox!.height / visibleBottom).toBeLessThanOrEqual(0.62);
  expect(controlsBox!.y + controlsBox!.height).toBeLessThanOrEqual(
    visibleBottom,
  );
  expect(
    Math.abs(
      thumbnailRailBox!.y +
        thumbnailRailBox!.height -
        (controlsBox!.y + controlsBox!.height),
    ),
  ).toBeLessThanOrEqual(18);
  const railGeometry = await thumbnailRail.evaluate((rail) => ({
    clientHeight: rail.clientHeight,
    scrollHeight: rail.scrollHeight,
  }));
  expect(railGeometry.scrollHeight).toBeLessThanOrEqual(
    railGeometry.clientHeight + 1,
  );
  await page
    .getByRole("button", { name: "Show mandible — dorsal view" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("button", { name: "Show mandible — dorsal view" }),
  ).toBeVisible();

  const geometry = await page
    .locator(".gallery-stage")
    .evaluate(async (stage) => {
      const image = stage.querySelector<SVGSVGElement>(".gallery-image")!;
      await Promise.all(
        image
          .getAnimations()
          .map((animation) => animation.finished.catch(() => undefined)),
      );
      const stageBox = stage.getBoundingClientRect();
      const imageBox = image.getBoundingClientRect();
      return {
        stage: {
          x: stageBox.x,
          y: stageBox.y,
          width: stageBox.width,
          height: stageBox.height,
        },
        image: {
          x: imageBox.x,
          y: imageBox.y,
          width: imageBox.width,
          height: imageBox.height,
        },
      };
    });
  expect(geometry.image.x).toBeGreaterThanOrEqual(geometry.stage.x);
  expect(geometry.image.y).toBeGreaterThanOrEqual(geometry.stage.y);
  expect(geometry.image.y - geometry.stage.y).toBeGreaterThanOrEqual(10);
  expect(geometry.image.y - geometry.stage.y).toBeLessThanOrEqual(16);
  expect(geometry.image.x + geometry.image.width).toBeLessThanOrEqual(
    geometry.stage.x + geometry.stage.width,
  );
  expect(geometry.image.y + geometry.image.height).toBeLessThanOrEqual(
    geometry.stage.y + geometry.stage.height,
  );

  const imageDelivery = await page
    .locator(".gallery-image")
    .evaluate((image: SVGSVGElement) => ({
      href: image.querySelector("image")?.getAttribute("href"),
      viewBox: image.getAttribute("viewBox"),
      preserveAspectRatio: image.getAttribute("preserveAspectRatio"),
    }));
  expect(imageDelivery.href).toMatch(photoMaster("SPEC-0001", "lateral"));
  expect(imageDelivery.viewBox).toBe(outline("SPEC-0001", "lateral"));
  expect(imageDelivery.preserveAspectRatio).toBe("xMidYMid meet");

  await page.getByRole("button", { name: "Show oblique view" }).click();
  const obliqueInset = await page
    .locator(".gallery-stage")
    .evaluate(async (stage) => {
      const stageBox = stage.getBoundingClientRect();
      const image = stage.querySelector<SVGSVGElement>(".gallery-image")!;
      await Promise.all(
        image
          .getAnimations()
          .map((animation) => animation.finished.catch(() => undefined)),
      );
      const imageBox = image.getBoundingClientRect();
      return imageBox.y - stageBox.y;
    });
  expect(obliqueInset).toBeGreaterThanOrEqual(8);
  expect(obliqueInset).toBeLessThanOrEqual(12);
});

test("measurement, age, condition, and additional-record guides disclose the new data model", async ({
  page,
}) => {
  await page.goto(specimenPath);

  await expect(
    page.getByRole("heading", { name: "Measurements" }),
  ).toBeVisible();
  await expect(page.getByText("Size comparison")).toBeVisible();
  await expect(
    page.getByText("Adult human skull", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("~63 mm shorter")).toBeVisible();
  await expect(page.getByText("(0.65×)")).toBeVisible();
  const primaryScale = page.locator(
    '[data-comparison-id="specimen:SPEC-0001"]',
  );
  const humanScale = page.locator(
    '[data-comparison-id="reference:adult-human-skull"]',
  );
  const [primaryScaleBox, humanScaleBox] = await Promise.all([
    primaryScale.boundingBox(),
    humanScale.boundingBox(),
  ]);
  expect(primaryScaleBox).not.toBeNull();
  expect(humanScaleBox).not.toBeNull();
  expect(primaryScaleBox!.width / humanScaleBox!.width).toBeCloseTo(
    119 / 182,
    2,
  );

  await page.getByRole("button", { name: "Compare with…" }).click();
  const comparisonDialog = page.getByRole("dialog", {
    name: "Compare with…",
  });
  await expect(comparisonDialog).toBeVisible();
  await expect(
    comparisonDialog.getByRole("option", {
      name: /Adult human skull — default/,
    }),
  ).toBeVisible();
  await expect(
    comparisonDialog.getByRole("option", { name: /SPEC-0001/ }),
  ).toHaveCount(0);
  await comparisonDialog.getByRole("button", { name: /close/i }).click();

  await page.getByRole("button", { name: "Open measurement guide" }).click();
  const measurementDialog = page.getByRole("dialog", {
    name: "Measurement guide",
  });
  await expect(measurementDialog).toBeVisible();
  await expect(
    measurementDialog.getByRole("link", {
      name: /full illustrated measurement reference/i,
    }),
  ).toHaveAttribute("href", "/methodology");
  await expect(
    measurementDialog.getByText("Condylobasal length"),
  ).toBeVisible();
  await measurementDialog.getByRole("button", { name: /close/i }).click();

  const ageButton = page.getByRole("button", { name: "How age is estimated" });
  await ageButton.click();
  const ageDialog = page.getByRole("dialog", { name: "Age-class guide" });
  await expect(ageDialog.getByText("Old adult")).toBeVisible();
  await expect(
    ageDialog.getByText(/Age classes are estimates based primarily/),
  ).toBeVisible();
  expect(
    await ageDialog
      .getByText(/Age classes are estimates based primarily/)
      .evaluate((note) => getComputedStyle(note).textAlign),
  ).toBe("left");
  await ageDialog.getByRole("button", { name: /close/i }).click();
  await expect(ageButton).toBeFocused();

  await page.getByRole("button", { name: "View condition scale" }).click();
  const conditionDialog = page.getByRole("dialog", {
    name: "Specimen-condition guide",
  });
  await expect(conditionDialog.getByText("2 · Good")).toBeVisible();
  await expect(
    conditionDialog.getByText(/Natural abnormalities, age-related tooth loss/),
  ).toBeVisible();
  const conditionTitle = conditionDialog.getByRole("heading", {
    name: "Specimen-condition guide",
  });
  const conditionTitleBox = await conditionTitle.boundingBox();
  expect(conditionTitleBox).not.toBeNull();
  expect(conditionTitleBox!.height).toBeLessThan(50);
  expect(
    await conditionTitle.evaluate((title) => getComputedStyle(title).textAlign),
  ).toBe("left");
  expect(
    await conditionDialog
      .getByText(/Natural abnormalities, age-related tooth loss/)
      .evaluate((note) => getComputedStyle(note).textAlign),
  ).toBe("left");
  await conditionDialog.getByRole("button", { name: /close/i }).click();

  await page.getByText("Show additional recorded data").click();
  await expect(
    page.getByText("Identification confidence", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByText("Pathology", { exact: true })
      .locator("..")
      .getByText("Not recorded"),
  ).toBeVisible();
  await expect(
    page
      .getByText("Trauma", { exact: true })
      .locator("..")
      .getByText("Not recorded"),
  ).toBeVisible();
  await expect(
    page
      .getByText("Missing teeth", { exact: true })
      .locator("..")
      .getByText("3", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByText("Skeleton", { exact: true })
      .locator("..")
      .getByText("No", { exact: true }),
  ).toBeVisible();
});

test("overlay keeps the same relative dimensions and returns to a horizontal pair", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 696 });
  await page.goto(specimenPath);
  const pair = page.locator(".skull-pair");
  const geometry = () =>
    pair.locator(".scaled-skull-subject").evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return { width: box.width, centre: box.x + box.width / 2 };
      }),
    );
  const [a, b] = await geometry();
  expect(a!.centre).toBeLessThan(b!.centre);
  await page.getByRole("button", { name: "Overlay" }).click();
  const [first, second] = await geometry();
  expect(first!.centre).toBeCloseTo(second!.centre, 0);
  expect(first!.width / second!.width).toBeCloseTo(a!.width / b!.width, 2);
  const slider = page.getByRole("slider", { name: "Blend skulls" });
  await slider.press("End");
  await expect(
    pair.locator(".scaled-skull-primary .scaled-skull-track"),
  ).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Side by side" }).click();
  await expect(slider).toHaveCount(0);
  expect(
    (await page.locator("#comparison").boundingBox())!.height,
  ).toBeLessThan(696);
});

test("narrow records keep their shortcuts, locator and search within the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/species/common-guillemot");
  const jumps = page.getByRole("navigation", { name: "On this page" });
  await jumps.getByRole("link", { name: "Location" }).click();
  await expect(
    page.getByRole("link", { name: "View on map" }),
  ).toBeInViewport();
  await expect(page.locator(".locator svg")).toHaveCount(1);
  await jumps.getByRole("link", { name: "Compare" }).click();
  await page.getByRole("button", { name: "Compare with…" }).click();
  await page.getByLabel("Sort by", { exact: true }).selectOption("longest");
  const input = page.getByRole("combobox", { name: "Search skulls" });
  await input.fill("spaettet sael");
  const matches = page.getByRole("listbox").getByRole("option");
  await expect(matches.first()).toContainText("230 mm");
  await expect(matches.last()).toContainText("170 mm");
  await input.press("ArrowUp");
  await input.press("Enter");
  await expect(page.locator(".scaled-skull-comparison")).toContainText(
    "SPEC-0013",
  );
  await expect(
    page.getByRole("button", { name: "Compare with…" }),
  ).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("double-clicking a compared specimen opens its exact record", async ({
  page,
}) => {
  await page.goto(specimenPath);
  await expect(page.locator("a.scaled-skull-link")).toHaveCount(0);
  await page.getByRole("button", { name: "Compare with…" }).click();

  const comparisonDialog = page.getByRole("dialog", {
    name: "Compare with…",
  });
  const search = comparisonDialog.getByRole("combobox", {
    name: "Search skulls",
  });
  await search.fill("harbour seal");
  await comparisonDialog.getByRole("option", { name: /SPEC-0014$/ }).click();

  const comparedSpecimen = page.locator("a.scaled-skull-link");
  await expect(comparedSpecimen).toHaveAttribute(
    "href",
    "/species/harbour-seal/specimens/SPEC-0014",
  );
  await comparedSpecimen.dblclick();
  await expect(page).toHaveURL("/species/harbour-seal/specimens/SPEC-0014");
});

test("newly measured secondary specimens expose true-scale comparison", async ({
  page,
}) => {
  await page.goto("/species/harbour-seal/specimens/SPEC-0015");
  await expect(page.getByText("Size comparison")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Compare with…" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-comparison-id="specimen:SPEC-0015"]'),
  ).toBeVisible();
  await expect(
    page.getByText(/comparison is unavailable without/i),
  ).toHaveCount(0);
});

test.describe("mobile touch behavior", () => {
  test.use({
    deviceScaleFactor: devices["Pixel 7"].deviceScaleFactor,
    hasTouch: devices["Pixel 7"].hasTouch,
    isMobile: devices["Pixel 7"].isMobile,
    userAgent: devices["Pixel 7"].userAgent,
    viewport: { width: 390, height: 844 },
  });

  test("tap, swipe, double-tap, pinch, and landscape thumbnail navigation all work", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Pinch emulation requires CDP.");
    await page.goto(taxonPath);
    const gallery = page.getByLabel(/Raccoon dog gallery/);
    const browserSession = await page.context().newCDPSession(page);

    await page.getByRole("button", { name: "Show dorsal view" }).tap();
    await expect(page.getByText("4 / 6 · Dorsal")).toBeVisible();
    await page.getByRole("button", { name: /^Next/ }).tap();
    await expect(page.getByText("5 / 6 · Ventral")).toBeVisible();
    await page.getByRole("button", { name: /Previous$/ }).tap();
    await expect(page.getByText("4 / 6 · Dorsal")).toBeVisible();

    await gallery.scrollIntoViewIfNeeded();
    const galleryBox = await gallery.boundingBox();
    expect(galleryBox).not.toBeNull();
    await browserSession.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        {
          x: galleryBox!.x + galleryBox!.width * 0.8,
          y: galleryBox!.y + galleryBox!.height / 2,
          id: 7,
        },
      ],
    });
    await browserSession.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: galleryBox!.x + galleryBox!.width * 0.2,
          y: galleryBox!.y + galleryBox!.height / 2,
          id: 7,
        },
      ],
    });
    await browserSession.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.getByText("5 / 6 · Ventral")).toBeVisible();

    const level = page.getByRole("status", { name: "Zoom level" });
    await gallery.tap({ position: { x: 180, y: 180 } });
    await gallery.tap({ position: { x: 180, y: 180 } });
    await expect(level).toHaveText("250%");
    await expect(page.getByText("5 / 6 · Ventral")).toBeVisible();
    await gallery.tap({ position: { x: 180, y: 180 } });
    await gallery.tap({ position: { x: 180, y: 180 } });
    await expect(level).toHaveText("100%");
    await expect(page.locator("dialog.inspection-dialog")).toHaveCount(0);

    await page.getByRole("button", { name: "Open measurement guide" }).tap();
    const measurementDialog = page.getByRole("dialog", {
      name: "Measurement guide",
    });
    await expect(measurementDialog).toBeVisible();
    await measurementDialog.getByRole("button", { name: /close/i }).tap();

    await page.getByRole("button", { name: "Compare with…" }).tap();
    const comparisonDialog = page.getByRole("dialog", {
      name: "Compare with…",
    });
    await expect(comparisonDialog).toBeVisible();
    await comparisonDialog.getByRole("button", { name: /close/i }).tap();

    await page.getByRole("button", { name: "How age is estimated" }).tap();
    const ageDialog = page.getByRole("dialog", { name: "Age-class guide" });
    await expect(ageDialog).toBeVisible();
    await ageDialog.getByRole("button", { name: /close/i }).tap();

    await page.getByRole("button", { name: "View condition scale" }).tap();
    const conditionDialog = page.getByRole("dialog", {
      name: "Specimen-condition guide",
    });
    await expect(conditionDialog).toBeVisible();
    await conditionDialog.getByRole("button", { name: /close/i }).tap();

    const portraitScaleRatio = await page.evaluate(() => {
      const primary = document.querySelector<HTMLElement>(
        '[data-comparison-id="specimen:SPEC-0001"]',
      )!;
      const human = document.querySelector<HTMLElement>(
        '[data-comparison-id="reference:adult-human-skull"]',
      )!;
      return (
        primary.getBoundingClientRect().width /
        human.getBoundingClientRect().width
      );
    });
    expect(portraitScaleRatio).toBeCloseTo(119 / 182, 2);

    // Pinching the photograph zooms it, not the page.
    await gallery.scrollIntoViewIfNeeded();
    const box = (await gallery.boundingBox())!;
    const centerX = box.x + box.width / 2;
    const centerY = box.y + box.height / 2;
    await browserSession.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: centerX - 40, y: centerY, id: 11 },
        { x: centerX + 40, y: centerY, id: 12 },
      ],
    });
    await browserSession.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { x: centerX - 90, y: centerY, id: 11 },
        { x: centerX + 90, y: centerY, id: 12 },
      ],
    });
    await expect(level).not.toHaveText("100%");
    await browserSession.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(
      1,
    );
    await page.getByRole("button", { name: "Reset zoom" }).tap();
    await expect(level).toHaveText("100%");

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);

    const heroImage = page.locator(".gallery-image");
    const transferSize = await heroImage.evaluate((image: SVGSVGElement) => {
      const href = image.querySelector("image")?.getAttribute("href") ?? "";
      const entry = performance.getEntriesByName(
        new URL(href, location.href).href,
      )[0] as PerformanceResourceTiming | undefined;
      return entry?.transferSize ?? 0;
    });
    expect(transferSize).toBeGreaterThan(0);
    expect(transferSize).toBeLessThanOrEqual(400 * 1024);

    await page.setViewportSize({ width: 844, height: 390 });
    const stageBox = await gallery.boundingBox();
    const thumbnailRailBox = await page
      .locator(".gallery-thumbnails")
      .boundingBox();
    expect(stageBox).not.toBeNull();
    expect(thumbnailRailBox).not.toBeNull();
    expect(thumbnailRailBox!.x).toBeGreaterThan(stageBox!.x + stageBox!.width);

    const landscapeScaleRatio = await page.evaluate(() => {
      const primary = document.querySelector<HTMLElement>(
        '[data-comparison-id="specimen:SPEC-0001"]',
      )!;
      const human = document.querySelector<HTMLElement>(
        '[data-comparison-id="reference:adult-human-skull"]',
      )!;
      return (
        primary.getBoundingClientRect().width /
        human.getBoundingClientRect().width
      );
    });
    expect(landscapeScaleRatio).toBeCloseTo(119 / 182, 2);
  });

  test("pinch zooms the photograph, one finger pans it, and vertical swipes still scroll", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Pinch emulation requires CDP.");
    await page.goto(taxonPath);
    const gallery = page.getByLabel(/Raccoon dog gallery/);
    const picture = page.locator(".gallery-image");
    const level = page.getByRole("status", { name: "Zoom level" });
    await expect(page.getByText("1 / 6 · Lateral")).toBeVisible();
    await expect
      .poll(() =>
        gallery.evaluate((element) => getComputedStyle(element).touchAction),
      )
      .toBe("pan-y");

    const browserSession = await page.context().newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      points: [number, number][],
    ) =>
      browserSession.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map(([x, y], index) => ({ x, y, id: 31 + index })),
      });

    // A vertical swipe at 100% still scrolls the page.
    await gallery.scrollIntoViewIfNeeded();
    let box = (await gallery.boundingBox())!;
    let x = box.x + box.width / 2;
    let y = box.y + box.height / 2;
    const scrollBefore = await page.evaluate(() => scrollY);
    await touch("touchStart", [[x, y + 60]]);
    for (let step = 1; step <= 6; step++)
      await touch("touchMove", [[x, y + 60 - step * 25]]);
    await touch("touchEnd", []);
    await expect
      .poll(() => page.evaluate(() => scrollY))
      .toBeGreaterThan(scrollBefore + 20);
    await expect(level).toHaveText("100%");

    box = (await gallery.boundingBox())!;
    x = box.x + box.width / 2;
    y = box.y + box.height / 2;
    await touch("touchStart", [
      [x - 30, y],
      [x + 30, y],
    ]);
    await touch("touchMove", [
      [x - 80, y],
      [x + 80, y],
    ]);
    await touch("touchEnd", []);
    await expect(level).not.toHaveText("100%");
    await expect(gallery).toHaveAttribute("data-zoomed", "true");
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(
      1,
    );
    await expect
      .poll(() =>
        gallery.evaluate((element) => getComputedStyle(element).touchAction),
      )
      .toBe("none");

    // Once enlarged, one finger pans the picture instead of changing view.
    const beforePan = await picture.getAttribute("viewBox");
    await touch("touchStart", [[x + 60, y]]);
    for (let step = 1; step <= 4; step++)
      await touch("touchMove", [[x + 60 - step * 30, y - step * 10]]);
    await touch("touchEnd", []);
    await expect(picture).not.toHaveAttribute("viewBox", beforePan ?? "");
    await expect(page.getByText("1 / 6 · Lateral")).toBeVisible();
  });
});

test("preparation record links to the complete cited guide", async ({
  page,
}) => {
  await page.goto(specimenPath);
  await page.getByRole("link", { name: /Defleshing/ }).click();
  await expect(page).toHaveURL("/guides/skull-preparation#defleshing");
  await expect(
    page.getByRole("heading", { level: 1, name: "Skull preparation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "The preparation process" }),
  ).toBeVisible();
  await expect(
    page.getByText("© 2026 Rasmus. All rights reserved."),
  ).toBeVisible();
});

test("reduced motion removes gallery animation and core content requests only the site and its photo host", async ({
  page,
}) => {
  const origins = new Set<string>();
  const imageRequests: string[] = [];
  page.on("request", (request) => {
    origins.add(new URL(request.url()).origin);
    if (request.resourceType() === "image") imageRequests.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(taxonPath);
  await page.waitForLoadState("networkidle");

  const animationDuration = await page
    .locator(".gallery-image")
    .evaluate((element) => getComputedStyle(element).animationDuration);
  expect(Number.parseFloat(animationDuration)).toBeLessThanOrEqual(0.00001);
  // Specimen photos are served from the site's own static host (ADR 0021).
  const allowed = new Set<string>([
    new URL(page.url()).origin,
    ...photoHostOrigins,
  ]);
  expect([...origins].filter((origin) => !allowed.has(origin))).toEqual([]);
  // The gallery and the scale comparison share one download of a master; a
  // CORS request for either would fetch the photo a second time.
  expect(
    imageRequests.filter((url, index) => imageRequests.indexOf(url) !== index),
  ).toEqual([]);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("retains identification, all six views, measurements, and collection data", async ({
    page,
  }) => {
    await page.goto(specimenPath);
    await expect(
      page.getByRole("heading", { name: "Raccoon dog" }),
    ).toBeVisible();
    await expect(page.locator(".no-script-gallery > p")).toHaveText(
      "All specimen views (interactive controls require JavaScript):",
    );
    await expect(
      page.getByRole("heading", { name: "Measurements" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Collection record" }),
    ).toBeVisible();
    await expect(page.locator(".no-script-gallery li")).toHaveCount(6);
  });
});

async function expectGalleryImageInsideStage(page: Page) {
  await page.locator(".gallery-image").evaluate(async (image) => {
    await Promise.all(
      image.getAnimations().map((animation) => animation.finished),
    );
  });
  const geometry = await page.locator(".gallery-stage").evaluate((stage) => {
    const stageBox = stage.getBoundingClientRect();
    const imageBox = stage
      .querySelector<SVGSVGElement>(".gallery-image")!
      .getBoundingClientRect();
    return {
      stage: {
        left: stageBox.left,
        top: stageBox.top,
        right: stageBox.right,
        bottom: stageBox.bottom,
      },
      image: {
        left: imageBox.left,
        top: imageBox.top,
        right: imageBox.right,
        bottom: imageBox.bottom,
      },
    };
  });

  expect(geometry.image.left).toBeGreaterThanOrEqual(geometry.stage.left);
  expect(geometry.image.top).toBeGreaterThanOrEqual(geometry.stage.top);
  expect(geometry.image.right).toBeLessThanOrEqual(geometry.stage.right);
  expect(geometry.image.bottom).toBeLessThanOrEqual(geometry.stage.bottom);
}
