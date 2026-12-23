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
  await panel.locator(".scatter-oval.is-female").hover();
  await expect(tip).toContainText("Adult females");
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
