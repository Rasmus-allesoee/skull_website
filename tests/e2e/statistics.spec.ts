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
