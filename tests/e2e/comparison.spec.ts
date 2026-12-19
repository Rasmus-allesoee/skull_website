import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { photoHostOrigins } from "../../src/config/photos";

const defaultRoute = "/compare";

test("default comparison is static, semantic, accessible, and error-free", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(defaultRoute);

  await expect(page).toHaveTitle("Compare skulls | Skull Collection");
  await expect(
    page.getByRole("heading", { level: 1, name: "Compare skulls" }),
  ).toBeVisible();
  await expect(page.locator(".compare-subject-card")).toHaveCount(2);
  await expect(page.locator(".comparison-layer")).toHaveCount(2);
  await expect
    .poll(() =>
      page
        .locator(".comparison-layer img")
        .evaluateAll((images) =>
          images.map((image) => (image as HTMLImageElement).naturalWidth),
        ),
    )
    .toEqual(expect.arrayContaining([3200]));
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("button", { name: "Max length" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Compare", exact: true }).first(),
  ).toHaveAttribute("href", "/compare");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  expect(consoleErrors).toEqual([]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("selected specimen metadata aligns with the card identity stack", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(defaultRoute);

  const firstCard = page.locator(".compare-subject-card").first();
  const identity = firstCard.locator("header > div").first();
  const identityBounds = await identity.boundingBox();
  const metadata = firstCard.locator(".compare-subject-meta");
  const metadataBounds = await metadata.boundingBox();
  expect(identityBounds).not.toBeNull();
  expect(metadataBounds).not.toBeNull();
  await expect(identity.locator(".compare-subject-meta")).toHaveCount(1);
  expect(Math.abs(metadataBounds!.x - identityBounds!.x)).toBeLessThanOrEqual(
    1,
  );
});

test("desktop field keeps page scrolling separate from zoom, precise hits, and controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(defaultRoute);

  const field = page.locator(".comparison-field");
  const fieldBounds = await field.boundingBox();
  expect(fieldBounds).not.toBeNull();

  const firstHit = page.locator(".comparison-layer-hit").first();
  const firstLayer = page.locator(".comparison-layer").first();
  const { subjectBounds, hitBounds, layerBounds } = await firstLayer.evaluate(
    (layer) => ({
      subjectBounds: layer
        .querySelector(".comparison-layer-outline")
        ?.getBoundingClientRect(),
      hitBounds: layer
        .querySelector(".comparison-layer-hit svg")
        ?.getBoundingClientRect(),
      layerBounds: layer.getBoundingClientRect(),
    }),
  );
  expect(subjectBounds).not.toBeNull();
  expect(hitBounds).not.toBeNull();
  expect(layerBounds).not.toBeNull();
  expect(hitBounds!.width).toBeLessThan(layerBounds!.width);
  expect(hitBounds!.height).toBeLessThan(layerBounds!.height);
  expect(Math.abs(hitBounds!.x - subjectBounds!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(hitBounds!.y - subjectBounds!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(hitBounds!.width - subjectBounds!.width)).toBeLessThanOrEqual(
    1,
  );
  expect(
    Math.abs(hitBounds!.height - subjectBounds!.height),
  ).toBeLessThanOrEqual(1);
  const transparentLayerTarget = await page.evaluate(() => {
    return [...document.querySelectorAll<HTMLElement>(".comparison-layer")].map(
      (layer) => {
        const layerBounds = layer.getBoundingClientRect();
        const subjectBounds = layer
          .querySelector<HTMLElement>(".comparison-layer-outline")
          ?.getBoundingClientRect();
        if (!subjectBounds) return { blocked: false };
        for (let x = layerBounds.left + 4; x < layerBounds.right; x += 12) {
          for (let y = layerBounds.top + 4; y < layerBounds.bottom; y += 12) {
            if (
              x >= subjectBounds.left &&
              x <= subjectBounds.right &&
              y >= subjectBounds.top &&
              y <= subjectBounds.bottom
            ) {
              continue;
            }
            const target = document.elementFromPoint(x, y);
            if (target?.closest(".comparison-layer") === layer) {
              return {
                blocked: true,
                target: target.className || target.tagName,
              };
            }
          }
        }
        return { blocked: false };
      },
    );
  });
  expect(transparentLayerTarget.every(({ blocked }) => !blocked)).toBe(true);
  await firstHit.locator("path").click({ force: true });
  await expect(page.locator(".comparison-layer-toolbar")).toHaveCount(1);
  const toolbarBounds = await page.locator(".layer-actions").boundingBox();
  expect(toolbarBounds).not.toBeNull();
  expect(toolbarBounds!.width).toBeLessThan(160);
  expect(toolbarBounds!.height).toBeLessThan(36);
  await page.keyboard.press("Escape");
  await expect(page.locator(".comparison-layer-toolbar")).toHaveCount(0);

  const hitSurface = await firstHit.evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    border: getComputedStyle(element).borderColor,
  }));
  expect(hitSurface).toEqual({
    background: "rgba(0, 0, 0, 0)",
    border: "rgba(0, 0, 0, 0)",
  });
  expect(
    await page
      .locator(".comparison-layer figcaption")
      .first()
      .evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).fontSize),
      ),
  ).toBeLessThan(12);

  const beforeWheel = await field.getAttribute("style");
  const beforePageScroll = await page.evaluate(() => window.scrollY);
  await page.mouse.move(
    fieldBounds!.x + fieldBounds!.width / 2,
    fieldBounds!.y + fieldBounds!.height / 2,
  );
  await page.mouse.wheel(0, 450);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(beforePageScroll);
  expect(await field.getAttribute("style")).toBe(beforeWheel);

  await page.evaluate(() => window.scrollTo(0, 0));
  const beforeModifiedWheel = await field.getAttribute("style");
  const resetFieldBounds = await field.boundingBox();
  await page.mouse.move(
    resetFieldBounds!.x + resetFieldBounds!.width / 2,
    resetFieldBounds!.y + resetFieldBounds!.height / 2,
  );
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 84);
  await page.keyboard.up("Control");
  await expect
    .poll(() => field.getAttribute("style"))
    .not.toBe(beforeModifiedWheel);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  const emptyFieldPoint = {
    x: resetFieldBounds!.x + 8,
    y: resetFieldBounds!.y + 8,
  };
  const beforeUnmodifiedPan = await field.getAttribute("style");
  await page.mouse.move(emptyFieldPoint.x, emptyFieldPoint.y);
  await page.mouse.down();
  await page.mouse.move(emptyFieldPoint.x + 56, emptyFieldPoint.y + 24);
  await page.mouse.up();
  expect(await field.getAttribute("style")).toBe(beforeUnmodifiedPan);

  const beforeModifiedPan = await field.getAttribute("style");
  await page.keyboard.down("Control");
  await page.mouse.move(emptyFieldPoint.x, emptyFieldPoint.y);
  await page.mouse.down();
  await page.mouse.move(emptyFieldPoint.x + 56, emptyFieldPoint.y + 24);
  await page.mouse.up();
  await page.keyboard.up("Control");
  await expect
    .poll(() => field.getAttribute("style"))
    .not.toBe(beforeModifiedPan);

  await page.getByRole("button", { name: "Fit all" }).click();
  const outline = firstLayer.locator(".comparison-layer-outline");
  const outlineBounds = await outline.boundingBox();
  const beforeMove = await firstLayer.evaluate((element) =>
    element.style.getPropertyValue("--layer-x"),
  );
  await page.mouse.move(
    outlineBounds!.x + outlineBounds!.width / 2,
    outlineBounds!.y + outlineBounds!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    outlineBounds!.x + outlineBounds!.width / 2 + 72,
    outlineBounds!.y + outlineBounds!.height / 2 + 12,
  );
  await page.mouse.up();
  const moved = await firstLayer.evaluate((element) =>
    element.style.getPropertyValue("--layer-x"),
  );
  expect(moved).not.toBe(beforeMove);
  await expect(page.locator(".compare-arrangement-control select")).toHaveValue(
    "custom",
  );
  await page
    .locator(".compare-arrangement-control select")
    .selectOption("by-specimen");
  await expect
    .poll(() =>
      firstLayer.evaluate((element) =>
        element.style.getPropertyValue("--layer-x"),
      ),
    )
    .not.toBe(moved);

  await expect(
    page.getByRole("button", { name: "Clear all" }),
  ).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Reset layout" }),
  ).toBeInViewport();
  await page.getByRole("button", { name: "Show 100 mm scale bar" }).click();
  const scaleBar = page.locator(".comparison-scale-bar");
  const scaleBarBounds = await scaleBar.boundingBox();
  expect(scaleBarBounds).not.toBeNull();
  expect(scaleBarBounds!.x).toBeGreaterThanOrEqual(fieldBounds!.x);
  expect(scaleBarBounds!.y).toBeGreaterThanOrEqual(fieldBounds!.y);
  expect(scaleBarBounds!.x + scaleBarBounds!.width).toBeLessThanOrEqual(
    fieldBounds!.x + fieldBounds!.width,
  );
  expect(scaleBarBounds!.y + scaleBarBounds!.height).toBeLessThanOrEqual(
    fieldBounds!.y + fieldBounds!.height,
  );
  await scaleBar.hover();
  const beforeScaleBarMove = await scaleBar.boundingBox();
  await page.mouse.move(
    beforeScaleBarMove!.x + beforeScaleBarMove!.width / 2,
    beforeScaleBarMove!.y + beforeScaleBarMove!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    beforeScaleBarMove!.x + beforeScaleBarMove!.width / 2 + 56,
    beforeScaleBarMove!.y + beforeScaleBarMove!.height / 2 + 18,
  );
  await page.mouse.up();
  const afterScaleBarMove = await scaleBar.boundingBox();
  expect(afterScaleBarMove!.x).toBeGreaterThan(beforeScaleBarMove!.x);
  expect(afterScaleBarMove!.y).toBeGreaterThan(beforeScaleBarMove!.y);

  await field.click({ position: { x: 20, y: 20 } });

  await page.locator(".compare-view-menu summary").first().click();
  await page.getByRole("heading", { name: "Compare skulls" }).click();
  await expect(page.locator(".compare-page details[open]")).toHaveCount(0);

  await page.getByRole("button", { name: "Show view labels" }).click();
  await expect(page.locator(".comparison-layer figcaption")).toHaveCount(0);
});

test("custom arrangement keeps manual positions while new views are added alongside", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(defaultRoute);

  const arrangement = page.locator(".compare-arrangement-control select");
  await arrangement.selectOption("custom");
  await expect(arrangement).toHaveValue("custom");

  const firstLayer = page.locator(".comparison-layer").first();
  const firstOutline = firstLayer.locator(".comparison-layer-outline");
  const firstOutlineBounds = await firstOutline.boundingBox();
  expect(firstOutlineBounds).not.toBeNull();
  await page.mouse.move(
    firstOutlineBounds!.x + firstOutlineBounds!.width / 2,
    firstOutlineBounds!.y + firstOutlineBounds!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    firstOutlineBounds!.x + firstOutlineBounds!.width / 2 + 80,
    firstOutlineBounds!.y + firstOutlineBounds!.height / 2 + 24,
  );
  await page.mouse.up();
  const movedPosition = await firstLayer.evaluate((element) => ({
    x: element.style.getPropertyValue("--layer-x"),
    y: element.style.getPropertyValue("--layer-y"),
  }));

  const firstCard = page.locator(".compare-subject-card").first();
  await firstCard.locator(".compare-view-menu summary").click();
  await firstCard
    .getByRole("button", { name: "Frontal Add", exact: true })
    .click();
  await expect(page.locator(".comparison-layer")).toHaveCount(3);
  await expect(firstLayer).toHaveCSS("--layer-x", movedPosition.x);
  await expect(firstLayer).toHaveCSS("--layer-y", movedPosition.y);
  await expect(page.locator(".comparison-field")).toHaveAttribute(
    "data-arrangement",
    "custom",
  );
});

test("multi-view field enforces limits and preserves directed table semantics", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(defaultRoute);

  const firstCard = page.locator(".compare-subject-card").first();
  await firstCard.locator(".compare-view-menu summary").click();
  for (const view of [
    "Frontal Add",
    "Dorsal Add",
    "Ventral Add",
    "Mandible — dorsal Add",
  ]) {
    await firstCard.getByRole("button", { name: view, exact: true }).click();
    if (view !== "Mandible — dorsal Add") {
      await firstCard.locator(".compare-view-menu summary").click();
    }
  }
  await expect(page.locator(".comparison-layer")).toHaveCount(6);

  await page.getByRole("button", { name: "Add skull" }).click();
  const picker = page.getByRole("dialog", { name: "Add a skull" });
  await picker
    .getByRole("combobox", { name: "Search skulls" })
    .fill("razorbill");
  await picker.getByRole("option", { name: /SPEC-0002$/ }).click();
  const birdCard = page.locator(".compare-subject-card").nth(2);
  await birdCard.locator(".compare-view-menu summary").click();
  for (const view of ["Dorsal Add", "Ventral Add", "Mandible — dorsal Add"]) {
    await birdCard.getByRole("button", { name: view, exact: true }).click();
    if (view !== "Mandible — dorsal Add") {
      await birdCard.locator(".compare-view-menu summary").click();
    }
  }

  await expect(page.locator(".comparison-layer")).toHaveCount(10);
  await expect(page.locator(".compare-add-skull")).toBeDisabled();
  await expect(page.locator(".compare-add-skull")).toContainText(
    "10-view field limit reached",
  );

  const firstOutline = page.locator(".comparison-layer-outline").first();
  const firstLayer = page.locator(".comparison-layer").first();
  const before = await firstLayer.evaluate((layer) =>
    layer.style.getPropertyValue("--layer-x"),
  );
  const bounds = await firstOutline.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(
    bounds!.x + bounds!.width / 2,
    bounds!.y + bounds!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds!.x + bounds!.width / 2 + 60,
    bounds!.y + bounds!.height / 2 + 30,
  );
  await page.mouse.up();
  const after = await firstLayer.evaluate((layer) =>
    layer.style.getPropertyValue("--layer-x"),
  );
  expect(after).not.toBe(before);

  await page.getByLabel("Subtract skull").selectOption("specimen:SPEC-0002");
  await expect(page.locator(".comparison-difference-heading small")).toHaveText(
    "S1 − S3",
  );
  await expect(page.locator(".comparison-cross-class-note")).toContainText(
    "not claims of anatomical homology",
  );
  await expect(page.locator(".comparison-table tbody tr")).toHaveCount(6);

  await firstCard.getByRole("button", { name: "Lateral", exact: true }).click();
  await page.getByRole("button", { name: /Edit image/ }).click();
  await page.getByRole("slider", { name: "Opacity" }).fill("0");
  await expect(
    page.locator('.comparison-layer[data-hidden="true"]'),
  ).toHaveCount(1);
  await expect(page).toHaveURL(
    /difference=specimen%3ASPEC-0001%2Cspecimen%3ASPEC-0002/,
  );
});

test("invalid shared state recovers valid entries and browser history restores state", async ({
  page,
}) => {
  await page.goto(
    "/compare?v=99&subjects=specimen%3ASPEC-0001%2Cspecimen%3AUNKNOWN&views=specimen%3ASPEC-0001%40lateral%2Boblique",
  );
  await expect(
    page.getByRole("complementary", { name: "Comparison link recovery" }),
  ).toContainText("Unknown comparison-link version 99");
  await expect(page.locator(".compare-subject-card")).toHaveCount(1);
  await expect(page.locator(".comparison-layer")).toHaveCount(1);

  await page.getByRole("button", { name: "Add skull" }).click();
  const picker = page.getByRole("dialog", { name: "Add a skull" });
  await picker.getByRole("combobox", { name: "Search skulls" }).fill("human");
  await picker.getByRole("option", { name: /Adult human skull/ }).click();
  await expect(page.locator(".compare-subject-card")).toHaveCount(2);
  await page.goBack();
  await expect(page.locator(".compare-subject-card")).toHaveCount(1);
  await page.goForward();
  await expect(page.locator(".compare-subject-card")).toHaveCount(2);
});

test("mobile comparison keeps a compact, scrollable table with a frozen measurement column", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(defaultRoute);
  await expect(page.locator(".comparison-field")).toBeVisible();
  const wrap = page.locator(".comparison-table-wrap");
  const table = wrap.locator("table");
  const firstHeading = table.locator("thead th").first();
  const firstRow = table.locator("tbody tr").first();
  await expect(table.locator("thead")).toBeVisible();
  await expect(firstRow).toHaveCSS("display", "table-row");
  await expect(
    table.locator(".comparison-table-heading-separator").first(),
  ).toBeHidden();
  await expect(table.locator("thead th:nth-child(2) strong")).toBeVisible();
  expect(await wrap.evaluate((element) => element.scrollWidth)).toBeGreaterThan(
    await wrap.evaluate((element) => element.clientWidth),
  );
  const leftBefore = (await firstHeading.boundingBox())!.x;
  await wrap.evaluate((element) => {
    element.scrollLeft = 200;
  });
  await expect
    .poll(() => wrap.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  expect(
    Math.abs((await firstHeading.boundingBox())!.x - leftBefore),
  ).toBeLessThanOrEqual(1);
  expect(await firstRow.locator("td").count()).toBe(3);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.goto(
    "/compare?subjects=specimen%3ASPEC-0001%2Cspecimen%3ASPEC-0002%2Cspecimen%3ASPEC-0003%2Cspecimen%3ASPEC-0004%2Cspecimen%3ASPEC-0005&views=specimen%3ASPEC-0001%40lateral%3Bspecimen%3ASPEC-0002%40lateral%3Bspecimen%3ASPEC-0003%40lateral%3Bspecimen%3ASPEC-0004%40lateral%3Bspecimen%3ASPEC-0005%40lateral",
  );
  await expect(page.locator(".comparison-table thead th")).toHaveCount(7);
  const fiveSubjectWrap = page.locator(".comparison-table-wrap");
  await fiveSubjectWrap.scrollIntoViewIfNeeded();
  await fiveSubjectWrap.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  await expect(page.locator(".comparison-difference-heading")).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test("mobile selected cards and field controls remain reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(defaultRoute);
  const strip = page.locator(".compare-subject-strip");
  const cards = strip.locator(".compare-subject-card");
  const stripBounds = await strip.boundingBox();
  const firstBounds = await cards.nth(0).boundingBox();
  const secondBounds = await cards.nth(1).boundingBox();
  expect(stripBounds && firstBounds && secondBounds).toBeTruthy();
  expect(firstBounds!.width).toBeLessThanOrEqual(165);
  expect(secondBounds!.x + secondBounds!.width).toBeLessThanOrEqual(
    stripBounds!.x + stripBounds!.width + 1,
  );
  await expect(page.getByRole("button", { name: "100%" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Fit all" })).toBeInViewport();
  const sliderBounds = await page.getByLabel("Field zoom").boundingBox();
  expect(sliderBounds!.width).toBeGreaterThan(120);

  await cards.nth(0).locator(".compare-view-menu summary").click();
  const menu = cards.nth(0).locator(".compare-view-menu > div");
  await expect(menu).toBeInViewport();
  await page.getByRole("button", { name: "Frontal Add" }).click();
  await expect(menu).toBeHidden();

  await page.setViewportSize({ width: 320, height: 700 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test("medium-width skull menus open below their controls over the field", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 720 });
  const ids = [1, 2, 3, 4, 5].map(
    (number) => `specimen:SPEC-${String(number).padStart(4, "0")}`,
  );
  const query = new URLSearchParams({
    subjects: ids.join(","),
    views: ids.map((id) => `${id}@lateral`).join(";"),
  });
  await page.goto(`/compare?${query}`);
  const cards = page.locator(".compare-subject-card");
  await expect(cards).toHaveCount(5);
  const rail = page.locator(".compare-subject-rail");
  await expect(rail).toHaveCSS("overflow-y", "visible");

  async function expectMenuBelowControl(
    summary: import("@playwright/test").Locator,
    panel: import("@playwright/test").Locator,
  ) {
    await summary.click();
    await expect(panel).toBeVisible();
    const geometry = await panel.evaluate((element) => {
      const panelBounds = element.getBoundingClientRect();
      const summaryBounds = element
        .parentElement!.querySelector("summary")!
        .getBoundingClientRect();
      const target = document.elementFromPoint(
        panelBounds.left + 20,
        panelBounds.top + 20,
      );
      return {
        top: panelBounds.top,
        bottom: panelBounds.bottom,
        summaryBottom: summaryBounds.bottom,
        hit: element.contains(target),
      };
    });
    expect(geometry.top).toBeGreaterThanOrEqual(geometry.summaryBottom);
    expect(geometry.bottom).toBeLessThanOrEqual(721);
    expect(geometry.hit).toBe(true);
    await page.mouse.click(5, 5);
    await expect(panel).toBeHidden();
  }

  for (let index = 0; index < 5; index += 1) {
    await expectMenuBelowControl(
      cards.nth(index).locator(".compare-view-menu summary"),
      cards.nth(index).locator(".compare-view-menu > div"),
    );
  }
  await expect(
    page.getByRole("button", { name: "Smallest vs largest" }),
  ).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test("field guidance stays collapsed until opened and the scale bar has no box", async ({
  page,
}) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(defaultRoute);
    const help = page.locator(".comparison-field-help");
    await expect(help).toHaveJSProperty("open", false);
    await expect(help.locator("p").first()).toBeHidden();
    await help.locator("summary").click();
    await expect(help.locator("p").first()).toBeVisible();
    await expect(help.locator("p").last()).toContainText(
      "monitor is not calibrated",
    );

    await page.getByRole("button", { name: "Show 100 mm scale bar" }).click();
    await page.mouse.click(5, 5);
    await expect(help).toHaveJSProperty("open", true);
    const scaleBar = page.locator(".comparison-scale-bar");
    await expect(scaleBar).toHaveText("100 mm");
    const appearance = await scaleBar.evaluate((element) => {
      const style = getComputedStyle(element);
      const footer = document.querySelector(".comparison-field-footer")!;
      const paragraph = document.querySelector(".comparison-field-help p")!;
      return {
        borderWidth: style.borderTopWidth,
        background: style.backgroundColor,
        footerFits: footer.scrollHeight <= footer.clientHeight + 1,
        whiteSpace: getComputedStyle(paragraph).whiteSpace,
        textOverflow: getComputedStyle(paragraph).textOverflow,
      };
    });
    expect(appearance.borderWidth).toBe("0px");
    expect(appearance.background).toBe("rgba(0, 0, 0, 0)");
    expect(appearance.footerFits).toBe(true);
    expect(appearance.whiteSpace).toBe("normal");
    expect(appearance.textOverflow).not.toBe("ellipsis");
  }
});

test("mixed-class tables keep mapped shared rows and reveal the full measurement set", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(
    "/compare?subjects=specimen%3ASPEC-0001%2Cspecimen%3ASPEC-0003%2Cspecimen%3ASPEC-0006&views=specimen%3ASPEC-0001%40lateral%3Bspecimen%3ASPEC-0003%40lateral%3Bspecimen%3ASPEC-0006%40lateral",
  );

  await expect(page.locator(".comparison-table tbody tr")).toHaveCount(6);
  for (const label of ["Width (orbital ↔ max)", "Height (cranium ↔ skull)"]) {
    const row = page.locator(".comparison-table tbody tr").filter({
      hasText: label,
    });
    await expect(row).toHaveCount(1);
    await expect(row).not.toContainText("Not applicable");
  }

  await page.getByRole("button", { name: /Show all measurements/ }).click();
  await expect
    .poll(() => page.locator(".comparison-table tbody tr").count())
    .toBeGreaterThan(6);
  const allRows = await page.locator(".comparison-table tbody tr").count();
  expect(allRows).toBeGreaterThan(6);
  await expect(page.locator(".comparison-table tbody tr")).toHaveCount(allRows);
  await expect(
    page
      .locator(".comparison-table tbody tr")
      .filter({ hasText: "Bill length" }),
  ).toHaveCount(1);
  await expect(
    page
      .locator(".comparison-table thead th")
      .filter({ hasText: "Raccoon dog" }),
  ).toHaveCount(1);
  await expect(
    page
      .locator(".comparison-table thead th")
      .filter({ hasText: "Domestic cat" }),
  ).toHaveCount(1);
});

test("five-subject rail stays bounded and supports card and table-column reordering", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(
    "/compare?subjects=specimen%3ASPEC-0001%2Cspecimen%3ASPEC-0002%2Cspecimen%3ASPEC-0003%2Cspecimen%3ASPEC-0004%2Cspecimen%3ASPEC-0005&views=specimen%3ASPEC-0001%40lateral%3Bspecimen%3ASPEC-0002%40lateral%3Bspecimen%3ASPEC-0003%40lateral%3Bspecimen%3ASPEC-0004%40lateral%3Bspecimen%3ASPEC-0005%40lateral",
  );

  const rail = page.locator(".compare-subject-rail");
  const fieldPanel = page.locator(".compare-field-panel");
  const railBounds = await rail.boundingBox();
  const panelBounds = await fieldPanel.boundingBox();
  expect(railBounds).not.toBeNull();
  expect(panelBounds).not.toBeNull();
  expect(Math.abs(railBounds!.height - panelBounds!.height)).toBeLessThan(2);

  const lastCard = page.locator(".compare-subject-card").last();
  await lastCard.locator(".compare-view-menu summary").click();
  await expect(
    lastCard.getByRole("button", { name: "Mandible — dorsal Add" }),
  ).toBeVisible();

  const secondCard = page.locator(".compare-subject-card").nth(1);
  const secondName = await secondCard.locator("h2").innerText();
  const firstSlot = page.getByLabel("First skull", { exact: true });
  const secondSlot = page.getByLabel("Subtract skull");
  await expect(firstSlot.locator("option")).toHaveCount(5);
  await expect(secondSlot.locator("option")).toHaveCount(5);
  const initialDifferenceText = await page
    .locator(".comparison-difference")
    .first()
    .innerText();
  await expect(firstSlot).toHaveValue("specimen:SPEC-0001");
  await expect(secondSlot).toHaveValue("specimen:SPEC-0002");
  await secondCard
    .getByRole("button", { name: "Move Skull 2 before Skull 1" })
    .click();
  await expect(
    page.locator(".compare-subject-card").first().locator("h2"),
  ).toHaveText(secondName);
  await expect(firstSlot).toHaveValue("specimen:SPEC-0002");
  await expect(secondSlot).toHaveValue("specimen:SPEC-0001");
  await expect(page.locator(".comparison-difference-heading small")).toHaveText(
    "S1 − S2",
  );
  await expect
    .poll(() => page.locator(".comparison-difference").first().innerText())
    .not.toBe(initialDifferenceText);

  await firstSlot.selectOption("specimen:SPEC-0001");
  await expect(secondSlot).toHaveValue("specimen:SPEC-0002");
  await secondSlot.selectOption("specimen:SPEC-0003");
  await expect(firstSlot).toHaveValue("specimen:SPEC-0001");
  await expect(secondSlot).toHaveValue("specimen:SPEC-0003");
  await expect(page.locator(".comparison-difference-heading small")).toHaveText(
    "S2 − S3",
  );

  const headers = page.locator(".comparison-table thead th[draggable='true']");
  const firstHeader = await headers.nth(0).locator("strong").innerText();
  const secondHeader = await headers.nth(1).locator("strong").innerText();
  await headers.nth(0).dragTo(headers.nth(1));
  await expect(headers.nth(0).locator("strong")).toHaveText(secondHeader);
  await expect(headers.nth(1).locator("strong")).toHaveText(firstHeader);
  await expect(firstSlot).toHaveValue("specimen:SPEC-0002");
  await expect(secondSlot).toHaveValue("specimen:SPEC-0003");
  await expect(page.locator(".comparison-difference-heading small")).toHaveText(
    "S2 − S3",
  );

  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto("/compare");
  const mediumRailBounds = await page
    .locator(".compare-subject-rail")
    .boundingBox();
  const mediumPanelBounds = await page
    .locator(".compare-field-panel")
    .boundingBox();
  expect(mediumRailBounds).not.toBeNull();
  expect(mediumPanelBounds).not.toBeNull();
  expect(
    Math.abs(mediumRailBounds!.height - mediumPanelBounds!.height),
  ).toBeLessThan(2);
  await expect(page.locator(".compare-field-toolbar")).toHaveCSS(
    "flex-wrap",
    "nowrap",
  );
});

test("selected skull cards use an isolated card-sized drag preview", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(defaultRoute);

  const firstCard = page.locator(".compare-subject-card").first();
  const cardBounds = await firstCard.boundingBox();
  expect(cardBounds).not.toBeNull();

  await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>(".compare-subject-card");
    if (!card) throw new Error("Selected skull card was not rendered.");
    const bounds = card.getBoundingClientRect();
    const dataTransfer = new DataTransfer();
    card.dispatchEvent(
      new DragEvent("dragstart", {
        bubbles: true,
        cancelable: true,
        clientX: bounds.left + bounds.width / 3,
        clientY: bounds.top + bounds.height / 3,
        dataTransfer,
      }),
    );
  });

  const preview = page.locator("[data-comparison-card-drag-preview]");
  await expect(preview).toHaveCount(1);
  const previewDetails = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>(".compare-subject-card");
    const preview = document.querySelector<HTMLElement>(
      "[data-comparison-card-drag-preview]",
    );
    const rail = document.querySelector<HTMLElement>(".compare-subject-rail");
    if (!card || !preview || !rail) {
      throw new Error("Card drag preview did not render.");
    }
    const cardBounds = card.getBoundingClientRect();
    const previewBounds = preview.getBoundingClientRect();
    return {
      card: { width: cardBounds.width, height: cardBounds.height },
      preview: { width: previewBounds.width, height: previewBounds.height },
      isInRail: rail.contains(preview),
      isAriaHidden: preview.getAttribute("aria-hidden"),
    };
  });
  expect(
    Math.abs(previewDetails.preview.width - cardBounds!.width),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(previewDetails.preview.height - cardBounds!.height),
  ).toBeLessThanOrEqual(1);
  expect(previewDetails.isInRail).toBe(false);
  expect(previewDetails.isAriaHidden).toBe("true");

  await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>(".compare-subject-card");
    if (!card) throw new Error("Selected skull card was not rendered.");
    card.dispatchEvent(
      new DragEvent("dragend", { bubbles: true, cancelable: true }),
    );
  });
  await expect(preview).toHaveCount(0);
});

test("two-finger touch pans and zooms the field camera", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Touch injection requires CDP.");
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(defaultRoute);
  const field = page.locator(".comparison-field");
  await field.scrollIntoViewIfNeeded();
  const box = await field.boundingBox();
  expect(box).not.toBeNull();
  const initialZoom = Number(await page.getByLabel("Field zoom").inputValue());
  const session = await context.newCDPSession(page);
  const centerX = box!.x + box!.width / 2;
  const startY = box!.y + 24;
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: centerX - 30, y: startY, id: 51 },
      { x: centerX + 30, y: startY, id: 52 },
    ],
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: centerX - 90, y: startY + 24, id: 51 },
      { x: centerX + 90, y: startY + 24, id: 52 },
    ],
  });
  await expect
    .poll(() => page.getByLabel("Field zoom").inputValue())
    .not.toBe(String(initialZoom));
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.locator(".comparison-field-status")).toContainText(
    "Field pan and zoom updated",
  );
  await context.close();
});

test("vertical and diagonal touches move a skull without scrolling the page", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Touch injection requires CDP.");
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(defaultRoute);
  const field = page.locator(".comparison-field");
  const layer = page.locator(".comparison-layer").first();
  await field.scrollIntoViewIfNeeded();
  const session = await context.newCDPSession(page);

  async function dragSkull(deltaX: number, deltaY: number, id: number) {
    const start = await page.evaluate(() => {
      const path = document.querySelector<SVGPathElement>(
        ".comparison-layer-hit path",
      );
      if (!path) return null;
      const bounds = path.getBoundingClientRect();
      for (let y = bounds.top + 8; y < bounds.bottom - 8; y += 8) {
        for (let x = bounds.left + 8; x < bounds.right - 8; x += 8) {
          if (document.elementFromPoint(x, y) === path) return { x, y };
        }
      }
      return null;
    });
    expect(start).not.toBeNull();
    const before = await layer.evaluate((element) => ({
      x: Number.parseFloat(element.style.getPropertyValue("--layer-x")),
      y: Number.parseFloat(element.style.getPropertyValue("--layer-y")),
    }));
    const scrollY = await page.evaluate(() => window.scrollY);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: start!.x, y: start!.y, id }],
    });
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: start!.x + deltaX * fraction,
            y: start!.y + deltaY * fraction,
            id,
          },
        ],
      });
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(() =>
        layer.evaluate((element) => ({
          x: Number.parseFloat(element.style.getPropertyValue("--layer-x")),
          y: Number.parseFloat(element.style.getPropertyValue("--layer-y")),
        })),
      )
      .not.toEqual(before);
    const after = await layer.evaluate((element) => ({
      x: Number.parseFloat(element.style.getPropertyValue("--layer-x")),
      y: Number.parseFloat(element.style.getPropertyValue("--layer-y")),
    }));
    expect(Math.abs(after.x - before.x)).toBeGreaterThan(
      Math.abs(deltaX) > 0 ? 5 : -1,
    );
    expect(Math.abs(after.y - before.y)).toBeGreaterThan(5);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  }

  await dragSkull(0, 64, 71);
  await dragSkull(40, 48, 72);
  await context.close();
});

test("one-finger touch on the field remains available for page scrolling", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Touch injection requires CDP.");
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(defaultRoute);
  const field = page.locator(".comparison-field");
  await field.scrollIntoViewIfNeeded();
  const box = await field.boundingBox();
  expect(box).not.toBeNull();
  const startX = box!.x + box!.width / 2;
  const startY = box!.y + 220;
  const initialScrollY = await page.evaluate(() => window.scrollY);
  const session = await context.newCDPSession(page);
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: startX, y: startY, id: 61 }],
  });
  for (const y of [startY - 40, startY - 90, startY - 140, startY - 190]) {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: startX, y, id: 61 }],
    });
  }
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(initialScrollY);
  await context.close();
});

test("site entry points create explicit shareable comparison destinations", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("region", { name: "Explore the museum" })
    .getByRole("link", { name: /^Compare skulls\b/ })
    .click();
  await expect(page).toHaveURL("/compare");

  await page.goto("/species/raccoon-dog/specimens/SPEC-0001");
  const fullComparison = page.getByRole("link", {
    name: "Open full comparison →",
  });
  await expect(fullComparison).toHaveAttribute(
    "href",
    /subjects=specimen%3ASPEC-0001%2Creference%3Aadult-human-skull/,
  );

  await page.goto("/species?mode=specimens");
  const catalogAction = page
    .getByRole("link", { name: "Compare SPEC-0001" })
    .first();
  await expect(catalogAction).toHaveAttribute(
    "href",
    /subjects=specimen%3ASPEC-0001/,
  );
});

test("print mode keeps credits and removes interactive controls", async ({
  page,
}) => {
  await page.goto(defaultRoute);
  await page.emulateMedia({ media: "print" });

  await expect(page.locator(".comparison-print-credits")).toBeVisible();
  await expect(page.locator(".comparison-print-credits")).toContainText(
    "Photograph:",
  );
  await expect(page.locator(".compare-field-controls")).toBeHidden();
  await expect(page.getByRole("table")).toBeVisible();
});

test("compact and assistive display modes survive failed comparison images", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
  // Specimen photos come from their host (ADR 0021); the human reference
  // skull is one of the site's own images.
  for (const origin of photoHostOrigins) {
    await page.route(`${origin}/**`, (route) => route.abort());
  }
  await page.route("**/media/**", (route) => route.abort());
  await page.goto(defaultRoute);

  await expect(page.locator(".comparison-layer-image-fallback")).toHaveCount(2);
  await expect(page.locator(".compare-subject-card")).toHaveCount(2);
  await expect(page.getByRole("table")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test("default comparison remains useful without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(defaultRoute);
  await expect(
    page.getByRole("heading", { level: 1, name: "Compare skulls" }),
  ).toBeVisible();
  await expect(page.locator(".compare-subject-card")).toHaveCount(2);
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByText("119 mm", { exact: true })).toBeVisible();
  await context.close();
});

test("custom placement and independent image edits survive a copied link", async ({
  page,
}) => {
  await page.goto(defaultRoute);
  const hit = page.locator(".comparison-layer-hit").first();
  await hit.focus();
  await hit.press("ArrowRight");
  await expect(page.locator(".comparison-field")).toHaveAttribute(
    "data-arrangement",
    "custom",
  );
  const first = page.locator(".comparison-layer").first();
  const x = await first.evaluate((e) =>
    getComputedStyle(e).getPropertyValue("--layer-x"),
  );
  await page.getByRole("button", { name: /Edit image/ }).click();
  await page.getByLabel("Rotation", { exact: true }).fill("45");
  await page.getByLabel("Exposure", { exact: true }).fill("0.5");
  await page.getByLabel("Opacity", { exact: true }).fill("40");
  const contrast = page.getByRole("slider", { name: "Contrast" });
  await contrast.fill("130");
  await contrast.dblclick({ position: { x: 10, y: 6 } });
  await expect(contrast).toHaveValue("100");
  await expect(page.getByLabel("Rotation", { exact: true })).toHaveValue("45");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page).toHaveURL(/field=/);
  await page.reload();
  await expect(first).toHaveCSS("--layer-opacity", "0.4");
  expect(
    parseFloat(
      await first.evaluate((e) =>
        getComputedStyle(e).getPropertyValue("--layer-x"),
      ),
    ),
  ).toBeCloseTo(parseFloat(x), 1);
  await expect(first.locator(".comparison-layer-image")).toHaveAttribute(
    "style",
    /rotate\(45deg\)/,
  );
  await expect(page.locator(".comparison-layer").nth(1)).toHaveCSS(
    "--layer-opacity",
    "1",
  );
  await page.getByText("PNG", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Pure black background" }).click();
  expect((await download).suggestedFilename()).toContain("black.png");
});

test("mobile image controls leave the skull visible and reset independently", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(defaultRoute);
  await page.getByRole("button", { name: "Smallest vs largest" }).click();
  const first = page.locator(".compare-subject-card").first();
  await expect(first).toContainText("European mole");
  await first.getByRole("button", { name: "Lateral", exact: true }).click();
  await page.getByRole("button", { name: /Edit image/ }).click();
  const editor = page.locator(".layer-editor");
  // Read both rectangles in the same frame while the editor scrolls into view.
  const gap = await editor.evaluate(
    (element) =>
      element.getBoundingClientRect().top -
      document.querySelector(".comparison-field")!.getBoundingClientRect()
        .bottom,
  );
  expect(gap).toBeGreaterThanOrEqual(-1);
  await page.getByLabel("White balance").fill("-40");
  await page.getByRole("button", { name: "Reset edits" }).click();
  await expect(page.getByLabel("White balance")).toHaveValue("0");
});

test("measurement previews use the available classes regardless of pair order", async ({
  page,
}) => {
  await page.goto("/compare?subjects=specimen:SPEC-0002,specimen:SPEC-0001");
  const width = page.getByRole("button", { name: "Width (orbital ↔ max)" });
  await width.hover();
  const preview = page.locator(".method-preview");
  await expect(preview.getByRole("button", { name: "Mammal" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(preview.locator(".measurement-diagram-figure-line")).toHaveCount(
    1,
  );
  await width.click();
  await preview.getByRole("button", { name: "Bird" }).click();
  await expect(preview).toContainText("postorbital processes");
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  await page
    .getByRole("button", { name: "Prepared skull mass" })
    .press("Enter");
  await expect(preview).toContainText("prepared skull");
  await expect(preview.getByRole("img")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/compare?subjects=specimen:SPEC-0002,specimen:SPEC-0004");
  await expect(page.getByRole("button", { name: "Bill length" })).toBeVisible();
  await page.getByRole("button", { name: "Max length" }).click();
  await expect(preview).toContainText("upper bill");
  await expect(preview.locator(".method-classes")).not.toContainText("Mammal");
  await expect(preview).toBeInViewport({ ratio: 1 });
  await preview.getByRole("button", { name: "Close preview" }).click();
  await expect(preview).toHaveCount(0);
});
