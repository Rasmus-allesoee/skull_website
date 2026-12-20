import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const route = "/guides/skull-preparation";

test("preparation guide exposes all methods, sources and working workflow links", async ({
  page,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(route);
  await expect(page).toHaveTitle("Skull preparation guide | Skull Collection");
  await expect(page.locator(".prep-workflow > ol > li")).toHaveCount(5);
  await expect(page.locator(".prep-table table")).toHaveCount(6);
  await expect(page.locator(".references li")).toHaveCount(22);
  await expect(page.locator(".prep-figure")).toHaveCount(7);
  await expect(page.locator(".prep-condition-thumbnail")).toHaveCount(6);
  await page.getByRole("checkbox", { name: "Full guide" }).check();
  await page.locator('.prep-row-link[href="#maceration"]').click();
  await expect(page.locator("#maceration")).toHaveAttribute("open", "");
  await page.locator("#maceration-troubleshooting > summary").click();
  await expect(
    page.locator("#maceration-troubleshooting details[open]"),
  ).toHaveCount(0);
  await page
    .locator("#maceration-troubleshooting details")
    .filter({ hasText: "White, waxy material" })
    .locator("summary")
    .click();
  await page
    .locator("#maceration-troubleshooting details")
    .filter({ hasText: "Dark or strangely coloured bone" })
    .locator("summary")
    .click();
  await expect(page.locator(".prep-image-link")).toHaveCount(3);
  await expect(page.locator(".prep-image-thumbnail-link")).toHaveCount(2);
  await expect(
    page.getByRole("link", {
      name: "Show image: soft white or grey mass inside the cranium",
    }),
  ).toHaveAttribute("href", /brain-gunk\.webp\?v=\d+$/);
  await expect(
    page.getByRole("link", {
      name: "Show image: almost black",
    }),
  ).toHaveAttribute("href", /discolored-skull\.webp\?v=\d+$/);
  await expect(
    page.getByRole("link", { name: "Show image: mummification" }),
  ).toHaveAttribute("href", /mummification\.webp\?v=\d+$/);
  await expect(
    page.getByRole("link", {
      name: "Show image: Dark or strangely coloured bone",
    }),
  ).toHaveAttribute("href", /discolored-skull\.webp\?v=\d+$/);
  await expect(
    page.getByRole("link", {
      name: "Show image: White, waxy material — adipocere",
    }),
  ).toHaveAttribute("href", /adipocere\.webp\?v=\d+$/);
  const caseLayout = await page
    .locator("#maceration-troubleshooting")
    .evaluate((element) => {
      const details = [...element.querySelectorAll(".prep-details")];
      return {
        summaryHeights: details.map((detail) =>
          Math.round(
            detail.querySelector("summary")!.getBoundingClientRect().height,
          ),
        ),
        thumbnailRows: details
          .map((detail) => {
            const thumbnail = detail.parentElement?.querySelector(
              ".prep-image-thumbnail-link",
            );
            if (!thumbnail) return null;
            const summary = detail
              .querySelector("summary")!
              .getBoundingClientRect();
            const detailBox = detail.getBoundingClientRect();
            const thumbnailBox = thumbnail.getBoundingClientRect();
            return {
              thumbnailRight: thumbnailBox.right,
              detailLeft: detailBox.left,
              thumbnailHeight: thumbnailBox.height,
              summaryHeight: summary.height,
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null),
      };
    });
  expect(new Set(caseLayout.summaryHeights)).toEqual(new Set([68]));
  expect(
    caseLayout.thumbnailRows.every(
      (row) =>
        row.thumbnailRight < row.detailLeft &&
        row.thumbnailHeight < row.summaryHeight,
    ),
  ).toBe(true);
  for (const title of [
    "What it is",
    "Why it forms",
    "How I try to prevent it",
    "How to remove it",
  ])
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  const subheadingStyles = await page
    .getByRole("heading", { name: "What it is", exact: true })
    .evaluate((heading) => {
      const style = getComputedStyle(heading);
      const body = getComputedStyle(heading.closest(".prep-details")!);
      return {
        fontFamily: style.fontFamily,
        fontSize: Number.parseFloat(style.fontSize),
        color: style.color,
        bodyFontSize: Number.parseFloat(body.fontSize),
      };
    });
  expect(subheadingStyles.fontFamily).toContain("IBM Plex Sans");
  expect(subheadingStyles.fontSize).toBeLessThan(subheadingStyles.bodyFontSize);
  expect(subheadingStyles.color).not.toBe("rgb(183, 154, 104)");
  await expect(
    page.locator(
      'a.prep-condition-thumbnail[href*="condition-partly-decomposed-head.webp?v="]',
    ),
  ).toHaveCount(1);
  await expect(
    page.getByRole("columnheader", { name: "Key watch-out" }),
  ).toBeVisible();
  await expect(page.locator(".prep-condition-cell").first()).toContainText(
    "Fresh animal body",
  );
  await expect(page.locator('.prep-table a[href="#separation"]')).toHaveCount(
    1,
  );
  await expect(page.locator('.prep-table a[href="#assembly"]')).toHaveCount(1);
  await expect(
    page.getByText("clear, colourless hand-dish detergent bath", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.locator(".prep-image-label")).toHaveText("AI illustration");
  expect(
    await page
      .locator('a[href^="#"]')
      .evaluateAll((links) =>
        links
          .map((link) => link.getAttribute("href")!)
          .filter((href) => !document.getElementById(href.slice(1))),
      ),
  ).toEqual([]);
  await page.locator('.prep-rail > nav a[href="#beetles"]').click();
  await expect(page).toHaveURL(`${route}#beetles`);
  await expect(page.locator("#beetles")).toHaveAttribute("open", "");
  for (const id of ["beetles", "burial", "heat", "detergent"]) {
    const methodList = page.locator(`#${id} ol`);
    await expect(methodList).toHaveCount(1);
    expect(
      await methodList.evaluate((element) => ({
        listStyleType: getComputedStyle(element).listStyleType,
        paddingLeft: getComputedStyle(element).paddingLeft,
      })),
    ).toEqual({ listStyleType: "decimal", paddingLeft: "24px" });
  }
  await expect
    .poll(() =>
      page.locator("#beetles").evaluate((e) => e.getBoundingClientRect().top),
    )
    .toBeGreaterThan(0);
  await page.locator(".prep-top").click();
  await expect(page).toHaveURL(`${route}#workflow`);
  await page.goBack();
  await expect(page).toHaveURL(`${route}#beetles`);
  await page.getByRole("button", { name: "Show reference 11" }).first().click();
  const citation = page.locator(".prep-citation-popover:popover-open");
  await expect(citation).toContainText("American Museum of Natural History");
  await expect(
    citation.getByRole("link", { name: /Open source/ }),
  ).toBeVisible();
  expect(
    requests.filter((url) =>
      /catalog-search|maplibre|openfreemap|agent_context/.test(url),
    ),
  ).toEqual([]);
  expect(errors).toEqual([]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("descriptive image links open native lightboxes and restore focus", async ({
  page,
}) => {
  await page.goto(route);
  await page.getByRole("checkbox", { name: "Full guide" }).check();
  await page.locator('.prep-row-link[href="#maceration"]').click();
  await expect(page.locator("#maceration")).toHaveAttribute("open", "");
  const brainLink = page.getByRole("link", {
    name: "Show image: soft white or grey mass inside the cranium",
  });
  await brainLink.click();
  const brainDialog = page.locator(".prep-image-lightbox[open]");
  await expect(brainDialog).toBeVisible();
  await expect(brainDialog).toContainText(
    "Owner photograph showing soft brain material",
  );
  await brainDialog.getByRole("button", { name: "Close image" }).click();
  await expect(brainDialog).not.toBeVisible();
  await expect(brainLink).toBeFocused();

  await page.locator("#maceration-troubleshooting > summary").click();
  await expect(
    page.locator("#maceration-troubleshooting details[open]"),
  ).toHaveCount(0);
  const adipocereThumbnail = page.locator(
    'a.prep-image-thumbnail-link[aria-label="Show image: White, waxy material — adipocere"]',
  );
  await expect(adipocereThumbnail).toBeVisible();
  await adipocereThumbnail.click();
  const adipocereDialog = page.locator(".prep-image-lightbox[open]");
  await expect(adipocereDialog).toContainText("Owner photograph of adipocere");
  await adipocereDialog.getByRole("button", { name: "Close image" }).click();
  await expect(adipocereDialog).not.toBeVisible();
  await expect(adipocereThumbnail).toBeFocused();
  await expect(
    page.locator("#maceration-troubleshooting details[open]"),
  ).toHaveCount(0);

  await page
    .locator("#maceration-troubleshooting details")
    .filter({ hasText: "White, waxy material" })
    .locator("summary")
    .click();
  const darkThumbnail = page.locator(
    'a.prep-image-thumbnail-link[aria-label="Show image: Dark or strangely coloured bone"]',
  );
  await page
    .locator("#maceration-troubleshooting details")
    .filter({ hasText: "Dark or strangely coloured bone" })
    .locator("summary")
    .click();
  await darkThumbnail.click();
  const darkDialog = page.locator(".prep-image-lightbox[open]");
  await expect(darkDialog).toContainText(
    "Owner photograph of a dark, stained skull",
  );
  await darkDialog.getByRole("button", { name: "Close image" }).click();
  await expect(darkDialog).not.toBeVisible();
  await expect(darkThumbnail).toBeFocused();
  const discoloredLink = page.getByRole("link", {
    name: "Show image: almost black",
  });
  await discoloredLink.click();
  await expect(page.locator(".prep-image-lightbox[open]")).toContainText(
    "Owner photograph of a dark, stained skull",
  );
  await page
    .locator(".prep-image-lightbox[open]")
    .getByRole("button", { name: "Close image" })
    .click();
  await expect(discoloredLink).toBeFocused();

  const mummificationLink = page.getByRole("link", {
    name: "Show image: mummification",
  });
  await mummificationLink.click();
  await expect(page.locator(".prep-image-lightbox[open]")).toContainText(
    "Owner photograph showing a mummified badger",
  );
  await page
    .locator(".prep-image-lightbox[open]")
    .getByRole("button", { name: "Close image" })
    .click();
  await expect(mummificationLink).toBeFocused();
});

test("condition thumbnails progressively enhance to a focus-restoring quick preview", async ({
  page,
}) => {
  await page.goto(route);
  await page.setViewportSize({ width: 1440, height: 660 });
  const trigger = page.locator("a.prep-condition-thumbnail").first();
  await trigger.click();
  const dialog = page.locator(".prep-condition-lightbox[open]");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("AI-generated condition illustration");
  await expect(dialog.getByRole("link", { name: /Full size/ })).toHaveAttribute(
    "href",
    /condition-fresh-body.webp/,
  );
  expect(
    await dialog.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(1);
  await page.mouse.click(4, 4);
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close image" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("contents drawer traps focus, restores it on Escape and focuses selected headings", async ({
  page,
}) => {
  await page.goto(route);
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = page.getByRole("button", {
    name: "Before you begin – Contents",
    exact: true,
  });
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: "Guide contents" });
  await expect(drawer).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Close guide contents" }),
  ).toBeFocused();
  await drawer.getByRole("link", { name: "References", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Close guide contents" }),
  ).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await drawer.getByRole("link", { name: "Teeth", exact: true }).click();
  await expect(page).toHaveURL(`${route}#teeth`);
  await expect(page.locator("#teeth")).toBeFocused();
  await expect(drawer).not.toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.overflow))
    .toBe("");
});

test("mobile guide reflows, retains touch navigation and usable disclosures", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(route);
  for (const width of [390, 360, 320, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Show reference 10" }).first().tap();
  const source = page.locator(".prep-citation-popover:popover-open");
  await expect(source).toBeInViewport();
  await page.locator("#before-you-begin").tap();
  await expect(source).toBeHidden();
  await page.locator('.prep-stage[href="#defleshing"]').tap();
  await page.locator('.prep-row-link[href="#maceration"]').tap();
  await expect(page).toHaveURL(`${route}#maceration`);
  await expect(page.locator("#maceration")).toHaveAttribute("open", "");
  await expect(
    page.locator("#maceration-troubleshooting > summary"),
  ).toBeVisible();
  await page.locator("#maceration-troubleshooting > summary").tap();
  await expect(
    page.getByText("Colour alone does not mean the skull is ruined", {
      exact: false,
    }),
  ).not.toBeVisible();
  await page
    .locator("#maceration-troubleshooting details")
    .first()
    .locator("summary")
    .tap();
  await expect(
    page.getByText("Colour alone does not mean the skull is ruined", {
      exact: false,
    }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = "maceration-troubleshooting";
  });
  await expect(page).toHaveURL(`${route}#maceration-troubleshooting`);
  await expect(page.locator("#maceration-troubleshooting")).toHaveAttribute(
    "open",
    "",
  );
  await page
    .getByRole("button", { name: "Deflesh – Contents", exact: true })
    .tap();
  await page.locator('.prep-drawer a[href="#degreaser-comparison"]').tap();
  await expect(page.locator("#degreaser-comparison")).toBeInViewport();
  await expect(page.locator(".prep-nav-bar")).toBeInViewport();
  expect(
    await page
      .locator(".prep-nav-bar")
      .evaluate((e) => e.getBoundingClientRect().height),
  ).toBeLessThan(100);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await context.close();
});

test("static guide works without JavaScript and every table retains semantic content", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(route);
  await page.locator(".prep-static-contents summary").click();
  await page
    .getByRole("navigation", { name: "Guide contents" })
    .getByRole("link", { name: "3. Burial", exact: true })
    .click();
  await expect(page).toHaveURL(`${route}#burial`);
  await page.waitForLoadState("networkidle");
  const burialSummary = page.locator("#burial > summary");
  await expect(burialSummary).toBeVisible();
  await burialSummary.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#burial")).toHaveAttribute("open", "");
  await expect(page.locator(".prep-table table")).toHaveCount(6);
  await expect(page.locator("a.prep-condition-thumbnail")).toHaveCount(6);
  await expect(page.locator(".prep-image-link")).toHaveCount(3);
  await expect(
    page.locator("a.prep-condition-thumbnail").first(),
  ).toHaveAttribute(
    "href",
    /^\/media\/preparation\/condition-fresh-body\.webp\?v=\d+$/,
  );
  expect(
    await page
      .locator(".prep-article .prep-note > ol")
      .first()
      .evaluate((element) => getComputedStyle(element).listStyleType),
  ).toBe("decimal");
  await expect(
    page.getByText("Burial needs little attention once set up", {
      exact: false,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await context.close();
});

test("deep links, reduced motion, forced colors and failed images preserve guide access", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/_img/**", (request) => request.abort());
  await page.goto(`${route}#whitening`);
  await expect(page.locator("#whitening")).toBeInViewport();
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe("auto");
  await page.emulateMedia({ forcedColors: "active" });
  await page.locator('.prep-rail > nav a[href="#assembly"]').click();
  await page.locator('.prep-rail > nav a[href="#storage"]').click();
  await expect(page.locator("#storage")).toBeFocused();
  await expect(page.locator("#storage")).toBeInViewport();
  expect(
    await page.locator(".prep-figure-degreasing img").getAttribute("alt"),
  ).toContain("Illustration");
});

test("step navigation, related trimming, repeat links and browser history", async ({
  page,
}) => {
  await page.goto(route);
  await expect(page.locator(".prep-rail")).toBeVisible();
  await expect(page.locator("#before-you-begin")).toBeVisible();
  await expect(page.locator("#defleshing")).toBeHidden();
  await page.locator('.prep-stage[href="#defleshing"]').click();
  await expect(page.locator("#defleshing")).toBeInViewport();
  await expect(page.locator("#before-you-begin")).toBeHidden();
  await page.locator('.prep-row-link[href="#burial"]').click();
  await expect(page.locator("#burial")).toHaveAttribute("open", "");
  await page.locator("#burial .prep-pair").click();
  await expect(page.locator("#prep-burial")).toHaveAttribute("open", "");
  await expect(page.locator("#prep-burial")).toBeInViewport();
  await page.goBack();
  await expect(page.locator("#burial")).toBeInViewport();
  await page.locator("#burial summary").click();
  await page.locator('.prep-rail > nav a[href="#burial"]').click();
  await expect(page.locator("#burial")).toHaveAttribute("open", "");
  await page.goBack();
  await page.goBack();
  await expect(page.locator("#before-you-begin")).toBeVisible();
  await page.goForward();
  await expect(page.locator("#defleshing")).toBeInViewport();
  const full = page.getByRole("checkbox", { name: "Full guide" });
  await full.check();
  await expect(page.locator("#assembly")).toBeVisible();
  await expect(page.locator("#defleshing")).toBeInViewport();
  await full.uncheck();
  await expect(page.locator("#assembly")).toBeHidden();
  await expect(page.locator("#defleshing")).toBeInViewport();
});

test("search reaches the exact passage inside a collapsed troubleshooting case", async ({
  page,
}) => {
  await page.goto(route);
  await page.getByRole("button", { name: "Search guide" }).click();
  const search = page.getByRole("searchbox");
  await search.fill("xyzunknown");
  await expect(page.getByRole("status")).toContainText("No matches");
  await search.fill("scrape off the rough");
  await expect(page.locator(".prep-search mark")).toHaveCount(1);
  await search.press("Enter");
  await expect(page.locator(".prep-search")).toBeHidden();
  await expect(page.locator("#maceration-troubleshooting")).toHaveAttribute(
    "open",
    "",
  );
  const match = page
    .locator(".prep-details li")
    .filter({ hasText: "Scrape off the rough" });
  await expect(match).toBeFocused();
  await expect(match).toBeInViewport();
  await page.reload();
  await expect(match).toBeVisible();
});

test("citation previews stay beside their trigger and fit the phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto(route);
  await expect(page.locator(".prep-nav-bar")).toBeVisible();
  const trigger = page
    .getByRole("button", { name: "Show reference 10" })
    .first();
  const popover = page.locator(".prep-citation-popover:popover-open");
  await trigger.hover();
  await expect(popover).toBeVisible();
  const bounds = (await popover.boundingBox())!;
  const button = (await trigger.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(360);
  expect(
    Math.min(
      Math.abs(bounds.y + bounds.height - button.y),
      Math.abs(button.y + button.height - bounds.y),
    ),
  ).toBeLessThan(12);
  await popover.getByRole("link").hover();
  await expect(popover).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover).not.toBeVisible();
  await trigger.focus();
  await trigger.press("Enter");
  await expect(popover).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(popover.getByRole("link")).toBeFocused();
});
