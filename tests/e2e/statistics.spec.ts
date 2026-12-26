import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("skull statistics compare a specimen with both sexes and cite each source", async ({
  page,
}) => {
  await page.goto("/species/red-fox/specimens/SPEC-0018");
  const panel = page.locator("#statistics");
  await panel.scrollIntoViewIfNeeded();
  await expect(
    panel.getByRole("img", { name: /SPEC-0018 is 155 by 88 mm/ }),
  ).toBeVisible();
  const row = panel.getByRole("region", { name: "Condylobasal length" });
  await expect(row.getByText("Adult males")).toBeVisible();
  await expect(row.getByText("Adult females")).toBeVisible();

  // Tooltips answer at once, for areas as well as for lanes.
  const tip = panel.locator(".chart-tip");
  const legend = panel.getByRole("list", { name: "Show or hide regions" });
  const nearest = panel.locator(".scatter-oval.is-female.is-nearest");
  await nearest.hover();
  await expect(tip).toContainText("Adult females");
  const place = legend.getByRole("button", { name: /nearest/ });
  await nearest.click();
  await expect(nearest).toHaveCount(0);
  await expect(tip).toHaveCount(0);
  await expect(place).toHaveAttribute("aria-pressed", "false");
  await place.focus();
  await page.keyboard.press("Enter");
  await expect(nearest).toBeVisible();
  await row.locator(".lane-track").first().hover();
  await expect(tip).toContainText("Typical range");
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);

  await panel.getByText("All reference values and sources").click();
  const status = panel.getByRole("status");
  const all = (await status.textContent())!;
  await panel.getByLabel("Sex").selectOption("male");
  await expect(status).toContainText(" of ");
  await expect(panel.locator('td[data-column="sex"]').first()).toHaveText(
    "Male",
  );
  await panel.getByRole("button", { name: "Clear filters" }).click();
  await expect(status).toHaveText(all);
  const link = panel.locator("table a").first();
  const target = (await link.getAttribute("href"))!;
  await link.click();
  await expect(panel.locator(target)).toBeInViewport();

  const result = await new AxeBuilder({ page })
    .include("#statistics")
    .analyze();
  expect(result.violations).toEqual([]);
});

test("skull statistics fit a narrow phone and explain missing references", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/species/least-weasel/specimens/SPEC-0012");
  await page
    .getByRole("navigation", { name: "On this page" })
    .getByRole("link", { name: "Stats" })
    .click();
  await expect(
    page.getByRole("heading", { name: /Skull statistics/ }),
  ).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await page.goto("/species/gavia-sp");
  await expect(page.locator("#statistics")).toContainText(
    "identified only to genus",
  );
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("a first tap on an oval explains it and a second one hides its region", async ({
    page,
  }) => {
    await page.goto("/species/raccoon-dog/specimens/SPEC-0001");
    const panel = page.locator("#statistics");
    const ovals = panel.locator(".scatter-oval");
    const all = await ovals.count();
    const distant = panel.locator(".scatter-oval:not(.is-nearest)").first();
    await distant.scrollIntoViewIfNeeded();
    // The lower left corner of the distant oval, away from every other one.
    const box = (await distant.boundingBox())!;
    const tap = () =>
      page.touchscreen.tap(box.x + box.width * 0.25, box.y + box.height * 0.75);
    const tip = panel.locator(".chart-tip");
    await tap();
    await expect(tip).toContainText("Tap again to hide");
    await expect(ovals).toHaveCount(all);
    await tap();
    await expect(tip).toHaveCount(0);
    await expect(ovals).toHaveCount(all - 1);
  });
});

test("the collection page moves, filters and explains every skull", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("link", { name: "Statistics" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Skull statistics" }),
  ).toBeVisible();

  const stage = page.locator(".skull-stage");
  const onStage = stage.locator("li:not([data-hidden])");
  const seal = stage.locator('[data-skull="SPEC-0014"]');
  const row = page.locator('tr[data-skull="SPEC-0014"]');
  // The seal stands beyond the typical range, to the right of the red fox.
  await expect(seal).toContainText("all 113");
  await expect(async () => {
    const fox = await stage.locator('[data-skull="SPEC-0018"]').boundingBox();
    expect((await seal.boundingBox())!.x).toBeGreaterThan(fox!.x + fox!.width);
  }).toPass();
  await expect(page.locator("tbody tr").first()).toContainText("SPEC-0014");

  // Pointing at a skull explains it and marks its row, and the other way round.
  await seal.getByRole("link").hover();
  await expect(page.locator(".chart-tip")).toContainText("Adult males");
  await expect(row).toHaveAttribute("data-current", "true");
  await row.locator(".cell-standing").first().hover();
  await expect(seal).toHaveAttribute("data-current", "true");

  const questions = page.getByRole("group", { name: "Question" });
  const compared = await onStage.count();
  await questions.getByRole("button", { name: /True size/ }).click();
  await expect(page).toHaveURL(/show=size/);
  expect(await onStage.count()).toBeGreaterThan(compared);
  // Photographs share one scale: 230 mm against 36 mm.
  await expect(async () => {
    const mole = await stage.locator('[data-skull="SPEC-0016"]').boundingBox();
    const ratio = (await seal.boundingBox())!.width / mole!.width;
    expect(ratio).toBeGreaterThan(6.1);
    expect(ratio).toBeLessThan(6.7);
  }).toPass();
  // Birds and mammals have a usual weight of their own, which the note explains.
  await expect(
    page.locator('tr[data-skull="SPEC-0002"] [data-column="trend"]'),
  ).toContainText(/% (heavier|lighter).*birds usually/);
  await page
    .getByRole("button", { name: "About weight for its length" })
    .hover();
  await expect(page.getByText("Birds are compared only with")).toBeVisible();
  await page.goBack();
  await expect(
    questions.getByRole("button", { name: /For its species/ }),
  ).toHaveAttribute("aria-pressed", "true");

  // Filters reach the picture and the table alike.
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("checkbox", { name: /^Male,/ }).check();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/sex=male/);
  expect(await page.locator("tbody tr").count()).toBe(await onStage.count());
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(onStage).toHaveCount(compared);

  const axe = await new AxeBuilder({ page }).include("main").analyze();
  expect(axe.violations).toEqual([]);

  await seal.getByRole("link").click();
  await expect(page).toHaveURL(/SPEC-0014#statistics$/);
  await page.getByRole("link", { name: /Compare with the collection/ }).click();
  await expect(seal).toHaveAttribute("data-current", "true");
  expect(errors).toEqual([]);
});

test("a visitor's own skull joins the picture and stays on the page", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.goto("/statistics");
  await page.getByRole("button", { name: "Add your own skull" }).click();
  const own = page.locator(".visitor-row");
  await expect(own.getByRole("combobox")).toBeFocused();
  await own.getByRole("combobox").selectOption({ label: "Harbour seal" });
  page.on("request", (request) => requests.push(request.url()));
  await own.getByLabel("Skull length of your skull in millimetres").fill("205");
  await expect(own).toContainText(/larger than ≈\d+%/);
  const stage = page.locator(".skull-stage");
  await expect(stage.getByRole("img", { name: /Your skull/ })).toBeVisible();
  expect(requests.filter((url) => url.includes("205"))).toEqual([]);
  expect(page.url()).not.toContain("205");
});

test.describe("collection page by touch", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 740 } });

  test("a first tap names a skull and a second one opens it", async ({
    page,
  }) => {
    await page.goto("/statistics");
    const stage = page.locator(".skull-stage");
    await expect(stage).toHaveAttribute("data-unnamed", "true");
    const fox = stage.locator('[data-skull="SPEC-0018"]');
    await fox.scrollIntoViewIfNeeded();
    // Wait until the photographs have settled into the phone layout.
    await expect(async () => {
      const first = await fox.boundingBox();
      await page.waitForTimeout(150);
      expect(await fox.boundingBox()).toEqual(first);
    }).toPass();
    await fox.getByRole("link").tap();
    await expect(page.locator(".chart-tip")).toContainText("Red fox");
    await expect(page).toHaveURL(/\/statistics$/);
    // One measurement at a time fits without scrolling sideways.
    await expect(page.locator("thead th:visible")).toHaveCount(2);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    await fox.getByRole("link").tap();
    await expect(page).toHaveURL(/SPEC-0018#statistics$/);
  });
});
