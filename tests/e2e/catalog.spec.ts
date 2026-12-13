import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const searchLabel = "Search names, taxonomy, or specimen ID";

test("the catalog opens with a full row of photographs and keeps optional family groups", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/species");

  await expect(
    page.getByRole("heading", { level: 1, name: "Species" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Catalog controls" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Collection taxa" }),
  ).toBeVisible();

  await expect(page.getByLabel("Sort")).toHaveValue("common-name");
  await expect(page.locator(".family-gallery-heading")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 696 });
  const firstRow = await page
    .locator(".taxon-card")
    .evaluateAll((cards) =>
      cards.slice(0, 4).map((card) => card.getBoundingClientRect().bottom),
    );
  expect(firstRow).toHaveLength(4);
  expect(Math.max(...firstRow)).toBeLessThan(696);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByLabel("Sort").selectOption("browse");
  const mustelidaeCards = page
    .getByRole("region", { name: "Mustelidae" })
    .locator(".taxon-card");
  await expect(mustelidaeCards).toHaveCount(3);
  const positions = await mustelidaeCards.evaluateAll((cards) =>
    cards.map((card) => {
      const box = card.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y) };
    }),
  );
  expect(new Set(positions.map(({ y }) => y)).size).toBe(1);
  expect(positions[0]!.x).toBeLessThan(positions[1]!.x);
  expect(positions[1]!.x).toBeLessThan(positions[2]!.x);

  const cardGeometry = await mustelidaeCards.evaluateAll((cards) =>
    cards.map((card) => ({
      imageHeight:
        card.querySelector(".collection-card-image")?.getBoundingClientRect()
          .height ?? 0,
      copyHeight:
        card.querySelector(".collection-card-copy")?.getBoundingClientRect()
          .height ?? 0,
    })),
  );
  expect(
    new Set(cardGeometry.map(({ imageHeight }) => Math.round(imageHeight)))
      .size,
  ).toBe(1);
  expect(
    cardGeometry.every(
      ({ imageHeight, copyHeight }) => imageHeight > copyHeight,
    ),
  ).toBe(true);

  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test("the three card sizes reflow both modes, keep every fact and survive reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/species");
  const slider = page.getByRole("slider", { name: "Card size" });
  const cards = page.locator("#catalog-results .collection-card");
  const columns = () =>
    cards.evaluateAll(
      (items) =>
        items.filter(
          (item) =>
            item.getBoundingClientRect().top ===
            items[0]!.getBoundingClientRect().top,
        ).length,
    );
  await expect(slider).toHaveAttribute("aria-valuetext", "Medium");
  expect(await columns()).toBe(4);
  await slider.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuetext", "Small");
  expect(await columns()).toBe(6);
  expect(
    await cards.nth(11).evaluate((item) => item.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(900);
  await page.getByRole("radio", { name: "Specimens" }).check();
  await expect(cards.first().locator("dt")).toHaveCount(6);
  await expect(page).toHaveURL(/size=small/);
  await page.reload();
  await expect(slider).toHaveAttribute("aria-valuetext", "Small");
  expect(await columns()).toBe(6);
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", "Large");
  expect(await columns()).toBe(3);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await columns()).toBe(1);
  await slider.press("Home");
  expect(await columns()).toBe(2);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test("photo selection follows the exact matching specimen, with explicit missing views", async ({
  page,
}) => {
  await page.goto("/species");
  const view = page.getByRole("combobox", { name: "Photograph view" });
  const photos = page.locator(".collection-card-image img");
  await expect(view).toHaveValue("lateral");
  await view.selectOption("dorsal");
  await expect(page).toHaveURL(/view=dorsal/);
  await expect(photos.first()).toHaveAttribute("alt", /dorsal/i);
  await expect(
    page.locator(".collection-card-image").last().locator("img"),
  ).toHaveCount(0);
  await page.locator(".collection-card-image").last().scrollIntoViewIfNeeded();
  await expect(
    page.locator(".collection-card-image").last().locator("img"),
  ).toHaveAttribute("alt", /dorsal/i);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.reload();
  await expect(view).toHaveValue("dorsal");
  await view.selectOption("frontal");
  await expect(page.locator(".card-view-fallback").first()).toHaveText(
    /Frontal unavailable.*Lateral shown/,
  );
  await view.selectOption("ventral");
  await page.getByRole("combobox", { name: searchLabel }).fill("SPEC-0013");
  await expectCatalogCount(page, "1 taxon");
  await expect(photos.first()).toHaveAttribute("alt", /ventral.*SPEC-0013/i);
  await expect(page.locator(".collection-card-link")).toHaveAttribute(
    "href",
    "/species/harbour-seal/specimens/SPEC-0013",
  );
  await expect(page.locator(".collection-card-compare")).toHaveAccessibleName(
    "Compare SPEC-0013",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(view).toHaveValue("ventral");
});

test("catalog card subject images preserve their aspect ratio at tablet widths", async ({
  page,
}) => {
  for (const width of [1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/species");

    for (const name of ["Raccoon dog", "European hare"]) {
      const card = page.locator(".taxon-card").filter({ hasText: name });
      const image = card.locator(".subject-image img");
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          image.evaluate((node) => {
            const candidate = node as HTMLImageElement;
            return candidate.complete && candidate.naturalWidth > 0;
          }),
        )
        .toBe(true);
      const geometry = await card
        .locator(".subject-image")
        .evaluate((element) => {
          const frame = element.getBoundingClientRect();
          const computed = getComputedStyle(element);
          const image = element.querySelector("img");
          const canvas = image?.getBoundingClientRect();
          return {
            frameRatio: frame.width / frame.height,
            expectedFrameRatio: Number.parseFloat(computed.aspectRatio),
            canvasRatio: canvas ? canvas.width / canvas.height : 0,
            sourceRatio: image ? image.naturalWidth / image.naturalHeight : 0,
          };
        });

      expect(geometry.frameRatio).toBeCloseTo(geometry.expectedFrameRatio, 2);
      expect(geometry.canvasRatio).toBeCloseTo(geometry.sourceRatio, 2);
    }
  }
});

test("mobile catalog controls preserve at least three quarters of the viewport for results", async ({
  page,
}) => {
  const viewport = { width: 390, height: 844 };
  await page.setViewportSize(viewport);
  await page.goto("/species?sort=skull-mass&direction=descending");

  const controls = page.getByRole("region", { name: "Catalog controls" });
  await controls.evaluate((element) =>
    element.scrollIntoView({ block: "start" }),
  );
  const controlGeometry = await controls.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return { height: box.height };
  });
  expect(controlGeometry.height).toBeLessThanOrEqual(viewport.height * 0.25);
  expect(viewport.height - controlGeometry.height).toBeGreaterThanOrEqual(
    viewport.height * 0.75,
  );

  const mode = page.getByLabel("Result mode");
  const classFilter = page.getByLabel("Class", { exact: true });
  const sort = page.getByLabel("Sort");
  await expect(mode).toBeVisible();
  await expect(mode).toHaveValue("species");
  await expect(classFilter).toBeVisible();
  await expect(classFilter).toHaveValue("");
  await expect(sort).toBeVisible();
  await expect(sort).toHaveValue("skull-mass");
  await expect(page.getByRole("button", { name: "Filters" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Browse taxonomy" }),
  ).toBeVisible();
  await expect(page.getByRole("radio", { name: "Species" })).not.toBeVisible();

  const filterButton = page.getByRole("button", { name: "Filters" });
  await expect(filterButton).toHaveAttribute("data-tooltip", "Filter skulls");
  await filterButton.focus();
  await expect
    .poll(() =>
      filterButton.evaluate(
        (element) => getComputedStyle(element, "::after").visibility,
      ),
    )
    .toBe("visible");
  await expect(mode).toHaveAttribute("title", "Result mode");
  await expect(classFilter).toHaveAttribute("title", "Filter by class");
  await expect(sort).toHaveAttribute("title", "Sort results");

  const activeStateHeight = await page
    .locator(".catalog-active-state")
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(activeStateHeight).toBeLessThanOrEqual(36);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  await mode.selectOption("specimens");
  await expect(page).toHaveURL(/mode=specimens/);
  await classFilter.selectOption("birds");
  await expect(page).toHaveURL(/class=birds/);
  await expectCatalogCount(page, "6 specimens");

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/species");
  await expect(controls).toHaveCSS("position", "sticky");
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  const narrowSearch = page.getByRole("combobox", { name: searchLabel });
  await narrowSearch.fill("carnivora");
  const surface = page.locator(".catalog-suggestions-surface");
  await expect(surface).toBeVisible();
  const overlayGeometry = await surface.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const x = Math.min(innerWidth - 1, Math.max(0, box.left + 8));
    const y = Math.min(
      innerHeight - 1,
      Math.max(0, box.top + Math.min(120, box.height / 2)),
    );
    const hit = document.elementFromPoint(x, y);
    const control = element.closest(".catalog-control-region");
    return {
      hitWithinSurface: hit ? element.contains(hit) : false,
      surfaceZIndex: getComputedStyle(element).zIndex,
      controlPosition: control ? getComputedStyle(control).position : "",
    };
  });
  expect(overlayGeometry.hitWithinSurface).toBe(true);
  expect(overlayGeometry.surfaceZIndex).toBe("60");
  expect(overlayGeometry.controlPosition).toBe("sticky");

  await narrowSearch.press("Escape");
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight }),
  );
  await expect
    .poll(() =>
      controls.evaluate((element) => element.getBoundingClientRect().top),
    )
    .toBeLessThanOrEqual(1);
});

test("medium catalog breakpoint keeps compact controls in one horizontal row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/species?sort=skull-mass&direction=descending");

  const controls = page.getByRole("region", { name: "Catalog controls" });
  await expect(controls).toHaveCSS("position", "sticky");
  await expect(page.getByRole("radio", { name: "Species" })).toBeVisible();
  await expect(page.locator(".catalog-class-presets")).toHaveCSS(
    "display",
    "none",
  );
  await expect(page.getByLabel("Class", { exact: true })).toBeVisible();

  const rowGeometry = await page
    .locator(".catalog-secondary-controls")
    .evaluate((element) => {
      const context = element.querySelector(".catalog-mobile-context-controls");
      const actions = element.querySelector(".catalog-action-controls");
      const contextBox = context?.getBoundingClientRect();
      const actionBox = actions?.getBoundingClientRect();
      return {
        contextTop: contextBox?.top ?? 0,
        actionTop: actionBox?.top ?? 0,
        contextHeight: contextBox?.height ?? 0,
        actionHeight: actionBox?.height ?? 0,
      };
    });
  expect(Math.abs(rowGeometry.contextTop - rowGeometry.actionTop)).toBeLessThan(
    1,
  );
  expect(rowGeometry.contextHeight).toBeLessThanOrEqual(48);
  expect(rowGeometry.actionHeight).toBeLessThanOrEqual(48);

  for (const name of ["Filters", "Browse taxonomy"]) {
    await expect(page.getByRole("button", { name })).toHaveCSS("width", "44px");
  }
  await expect(
    page.getByRole("button", { name: /Reverse result order/ }),
  ).toHaveCSS("width", "44px");
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test("multilingual, alias, scientific-name, and misspelling searches rank the canonical taxon", async ({
  page,
}) => {
  await page.goto("/species");
  const search = page.getByRole("combobox", { name: searchLabel });

  for (const query of [
    "Nyctereutes procyonoides",
    "Mårhund",
    "Marhund",
    "Racoon dog",
  ]) {
    await search.fill(query);
    await expectCatalogCount(page, "1 taxon");
    await expect(
      page
        .getByRole("region", { name: `Results for “${query}”` })
        .getByRole("link", { name: /Raccoon dog/i }),
    ).toHaveAttribute("href", "/species/raccoon-dog");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("q"))
      .toBe(query);
  }

  await search.fill("Stone marten");
  await expectCatalogCount(page, "1 taxon");
  await expect(
    page.getByRole("region", { name: /Results for/ }).getByText("Beech marten"),
  ).toBeVisible();
});

test("fuzzy search rejects unrelated lineages and keeps exact identifiers strict", async ({
  page,
}) => {
  await page.goto("/species");
  const search = page.getByRole("combobox", { name: searchLabel });
  const listbox = page.getByRole("listbox", { name: "Search suggestions" });

  await search.fill("Canidae");
  await expect(listbox).toBeVisible();
  await expect(listbox.locator(".catalog-suggestion-image").first()).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(listbox.getByText("Laridae", { exact: true })).not.toBeVisible();
  await expect(listbox.getByText("Gull", { exact: true })).not.toBeVisible();
  await expectCatalogCount(page, "2 taxa");
  await expect(page.getByText("Gull", { exact: true })).not.toBeVisible();

  for (const query of ["fox", "ræv", "red fox", "rød ræb"]) {
    await search.fill(query);
    await expectCatalogCount(page, "1 taxon");
    await expect(
      page
        .getByRole("region", { name: `Results for “${query}”` })
        .getByRole("link", { name: /Red fox/i }),
    ).toBeVisible();
    await expect(
      page.getByText("Razorbill", { exact: true }),
    ).not.toBeVisible();
  }

  await search.fill("SPEC-0013");
  await expectCatalogCount(page, "1 taxon");
  await page.getByRole("radio", { name: "Specimens" }).check();
  await expectCatalogCount(page, "1 specimen");
  await search.click();
  const specimenOptions = listbox
    .getByRole("group", { name: "Physical specimens" })
    .getByRole("option");
  await expect(specimenOptions).toHaveCount(1);
  await expect(specimenOptions.first()).toHaveAccessibleName(
    /SPEC-0013.*Physical specimen/i,
  );
});

test("autocomplete suggestions follow result mode and disclose additional specimens", async ({
  page,
}) => {
  await page.goto("/species");
  const search = page.getByRole("combobox", { name: searchLabel });
  await search.fill("Carnivora");
  const listbox = page.getByRole("listbox", { name: "Search suggestions" });
  await expect(listbox).toBeVisible();

  const taxaGroup = listbox.getByRole("group", { name: "Taxa" });
  await expect(taxaGroup).toBeVisible();
  await expect(
    listbox.getByRole("group", { name: "Physical specimens" }),
  ).not.toBeVisible();
  await expect(
    taxaGroup.getByRole("option", {
      name: /European badger.*SPEC-0010.*Default specimen/i,
    }),
  ).toBeVisible();

  await taxaGroup
    .getByRole("button", {
      name: "Show 1 other specimens for European badger",
    })
    .click();
  await expect(
    taxaGroup.getByRole("option", {
      name: /SPEC-0009.*Physical specimen/i,
    }),
  ).toBeVisible();

  await page.getByRole("radio", { name: "Specimens" }).check();
  await search.click();
  await expect(listbox.getByRole("group", { name: "Taxa" })).not.toBeVisible();
  const specimenGroup = listbox.getByRole("group", {
    name: "Physical specimens",
  });
  await expect(specimenGroup).toBeVisible();
  await expect(specimenGroup.getByRole("option")).toHaveCount(10);
});

test("autocomplete listbox fits the viewport and hands scroll back to the page", async ({
  page,
}) => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/species");
    await page.evaluate(() => window.scrollTo(0, 0));
    const search = page.getByRole("combobox", { name: searchLabel });
    await search.fill("a");
    const listbox = page.getByRole("listbox", { name: "Search suggestions" });
    await expect(listbox).toBeVisible();
    const surface = page.locator(".catalog-suggestions-surface");
    await expect(surface).toBeVisible();

    const geometry = await surface.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
      };
    });
    expect(geometry.top).toBeGreaterThanOrEqual(0);
    expect(geometry.bottom).toBeLessThanOrEqual(viewport.height);
    expect(geometry.scrollHeight).toBeGreaterThan(geometry.clientHeight);
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/species");
  await page.evaluate(() => window.scrollTo(0, 0));
  const search = page.getByRole("combobox", { name: searchLabel });
  await search.fill("a");
  const listbox = page.getByRole("listbox", { name: "Search suggestions" });
  await expect(listbox).toBeVisible();
  const surface = page.locator(".catalog-suggestions-surface");
  await surface.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const surfaceBox = await surface.boundingBox();
  expect(surfaceBox).not.toBeNull();
  await page.mouse.move(
    surfaceBox!.x + surfaceBox!.width / 2,
    surfaceBox!.y + surfaceBox!.height / 2,
  );
  const pageScrollBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() => page.evaluate(() => window.scrollY), { timeout: 1000 })
    .toBeGreaterThan(pageScrollBefore);
});

test("combobox keyboard selection filters a higher rank and opens an exact specimen", async ({
  page,
}) => {
  await page.goto("/species");
  const search = page.getByRole("combobox", { name: searchLabel });

  await search.fill("Mustelidae");
  const listbox = page.getByRole("listbox", { name: "Search suggestions" });
  await expect(listbox).toBeVisible();
  await expect(
    listbox.getByRole("option", {
      name: /Mustelidae.*family.*Filter catalog/i,
    }),
  ).toBeVisible();
  await search.press("ArrowDown");
  await search.press("Enter");

  await expect(page).toHaveURL(/scope=family%3Amustelidae/);
  await expectCatalogCount(page, "3 taxa");
  await expect(
    page.getByRole("link", { name: "Open family page" }),
  ).toHaveCount(0);

  await search.fill("SPEC-0013");
  await expect(listbox).toBeVisible();
  await expect(
    listbox.getByRole("option", {
      name: /SPEC-0013.*Physical specimen/i,
    }),
  ).toBeVisible();
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(page).toHaveURL("/species/harbour-seal/specimens/SPEC-0013");
  await expect(page.getByText("Exact specimen record")).toBeVisible();
});

test("feature and numeric facets filter physical records without treating unknown measurements as zero", async ({
  page,
}) => {
  await page.goto("/species");
  // Start-anchored: the open panel's "About these filters" and "Close
  // filters" buttons also contain the word.
  const filterButton = page.getByRole("button", { name: /^Filters\b/ });
  await filterButton.click();
  const dialog = page.getByRole("dialog", { name: "Filter skulls" });
  await expect(dialog).toBeVisible();
  // A compact panel dropped from its button, not a centred page-wide modal.
  const dialogBox = await dialog.boundingBox();
  const buttonBox = await filterButton.boundingBox();
  const viewportSize = page.viewportSize();
  expect(dialogBox!.y).toBeGreaterThan(buttonBox!.y + buttonBox!.height);
  expect(dialogBox!.y - (buttonBox!.y + buttonBox!.height)).toBeLessThan(12);
  expect(dialogBox!.width).toBeLessThanOrEqual(34 * 16 + 1);
  expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(
    viewportSize!.width,
  );
  expect(dialogBox!.y + dialogBox!.height).toBeLessThanOrEqual(
    viewportSize!.height,
  );
  // Explanations wait behind the ⓘ button.
  await expect(dialog.getByText(/never counts as zero/)).toBeHidden();
  await dialog.getByRole("button", { name: "About these filters" }).click();
  await expect(dialog.getByText(/never counts as zero/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();

  // Choices apply live; the panel counts results and the other choices.
  const male = dialog.getByRole("checkbox", { name: /^Male, 3 skulls/ });
  await male.check();
  await expect(page).toHaveURL(/sex=male/);
  await expect(dialog.locator("output")).toHaveText("3 taxa");
  // Other groups count only male skulls; Sex itself keeps its totals.
  await expect(
    dialog.getByRole("checkbox", { name: /^Juvenile, 0 skulls/ }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("checkbox", { name: /^Female, 1 skull$/ }),
  ).toBeVisible();
  await expect(filterButton).toHaveAccessibleName("Filters, 1 active");
  await dialog.getByRole("button", { name: "Clear sex" }).click();
  await expect(male).not.toBeChecked();
  await expect(page).not.toHaveURL(/sex=/);

  await dialog.getByLabel("Minimum length").fill("200");
  await expect(page).toHaveURL(/lengthMin=200/);
  await expect(dialog.locator("output")).toHaveText("2 taxa");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(filterButton).toBeFocused();
  // The harbour seals (205 and 230 mm) and the harbour porpoise (218 mm).
  await expectCatalogCount(page, "2 taxa");
  const sealCard = page.locator(".taxon-card", { hasText: "Harbour seal" });
  await expect(sealCard).toBeVisible();
  await expect(
    sealCard.getByText(/2 of 3 specimens match.*length 205–230 mm/),
  ).toBeVisible();
  await expect(page.getByText("European mole")).not.toBeVisible();

  await page.getByRole("radio", { name: "Specimens" }).check();
  await expectCatalogCount(page, "3 specimens");
  await page.getByLabel("Sort").selectOption("skull-length");
  await expect(page).toHaveURL(/mode=specimens/);
  await expect(page).toHaveURL(/sort=skull-length/);
  expect(await specimenIds(page)).toEqual([
    "SPEC-0015",
    "SPEC-0019",
    "SPEC-0014",
  ]);
  await page
    .getByRole("button", {
      name: /Reverse result order.*Current direction: Low–high/i,
    })
    .click();
  await expect(page).toHaveURL(/direction=descending/);
  expect(await specimenIds(page)).toEqual([
    "SPEC-0014",
    "SPEC-0019",
    "SPEC-0015",
  ]);

  await page.goto("/species?scope=family%3Atalpidae&massMin=1");
  await expect(
    page.getByRole("heading", {
      level: 3,
      name: "No skulls match your search and filters.",
    }),
  ).toBeVisible();
  await expectCatalogCount(page, "0 taxa");
  await page.getByRole("button", { name: "Clear filters and search" }).click();
  await expectCatalogCount(page, "16 taxa");
});

test("measurement sorting works in Species mode and Family groups works in Specimens mode", async ({
  page,
}) => {
  await page.goto("/species");
  const sort = page.getByLabel("Sort");

  await sort.selectOption("skull-length");
  await expect(sort).toHaveValue("skull-length");
  await expect(page).toHaveURL(/sort=skull-length/);
  await page
    .getByRole("button", {
      name: /Reverse result order.*Current direction: Low–high/i,
    })
    .click();
  await expect(page).toHaveURL(/direction=descending/);
  const firstTaxonCard = page.locator(".taxon-card").first();
  await expect(firstTaxonCard.getByRole("heading", { level: 3 })).toHaveText(
    "Harbour seal",
  );
  await expect(firstTaxonCard.getByText("Skull length")).toBeVisible();
  await expect(
    firstTaxonCard.locator(".taxon-card-facts").getByText("230 mm"),
  ).toBeVisible();
  await expect(firstTaxonCard.getByText("Skull mass")).toBeVisible();
  const lengthFact = firstTaxonCard.locator(".taxon-card-facts > div").first();
  await lengthFact.hover();
  await expect(
    firstTaxonCard.getByRole("tooltip", { name: "SPEC-0014" }).first(),
  ).toHaveCSS("opacity", "1");
  await expect(firstTaxonCard.getByRole("link").first()).toHaveAttribute(
    "href",
    "/species/harbour-seal/specimens/SPEC-0014",
  );

  await sort.selectOption("browse");
  await page.getByRole("radio", { name: "Specimens" }).check();
  await expect(sort).toHaveValue("browse");
  await expect(
    page.getByRole("button", { name: /Reverse result order.*Z–A families/ }),
  ).toBeVisible();
  const headingsDescending = await page
    .locator(".family-gallery-heading h3")
    .allTextContents();
  expect(headingsDescending.length).toBeGreaterThan(2);
  expect(headingsDescending).toEqual(
    [...headingsDescending].sort((first, second) =>
      second.localeCompare(first, "en"),
    ),
  );
  await expect(
    page.getByRole("region", { name: "Phocidae" }).locator(".specimen-card"),
  ).toHaveCount(3);
});

test("mode, class, sort, reload, and browser history restore the same URL-backed catalog state", async ({
  page,
}) => {
  await page.goto("/species?mode=specimens&class=birds&sort=skull-length");
  await expect(page.getByRole("radio", { name: "Specimens" })).toBeChecked();
  await expect(page.getByRole("button", { name: /Aves/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expectCatalogCount(page, "6 specimens");
  await page.reload();
  await expect(page.getByRole("radio", { name: "Specimens" })).toBeChecked();
  await expect(page.getByLabel("Sort")).toHaveValue("skull-length");
  await expectCatalogCount(page, "6 specimens");

  await page.getByRole("button", { name: /Mammalia/ }).click();
  await expect(page).toHaveURL(/class=mammals/);
  await expectCatalogCount(page, "13 specimens");
  await page.goBack();
  await expect(page).toHaveURL(/class=birds/);
  await expectCatalogCount(page, "6 specimens");
  await page.goForward();
  await expect(page).toHaveURL(/class=mammals/);
  await expectCatalogCount(page, "13 specimens");
});

test("the one canonical taxonomy drawer filters the grid, preserves route parity, and restores focus", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/species");
  const opener = page.getByRole("button", { name: "Browse taxonomy" });
  await opener.click();
  const drawer = page.getByRole("dialog", { name: "Browse taxonomy" });
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByRole("button", { name: "Collapse Mammalia" }),
  ).toBeVisible();

  await drawer.getByRole("button", { name: "Reset" }).click();
  await expect(
    drawer.getByRole("button", { name: "Expand Aves" }),
  ).toBeVisible();
  await expect(
    drawer.getByRole("button", { name: "Expand Mammalia" }),
  ).toBeVisible();
  await expect(
    drawer.getByRole("button", { name: "Expand Carnivora" }),
  ).not.toBeVisible();

  await page.evaluate(() => window.scrollTo(0, 600));
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  const stickyGeometry = await page.evaluate(() => {
    const control = document.querySelector<HTMLElement>(
      ".catalog-control-region",
    );
    const taxonomy = document.querySelector<HTMLElement>(
      ".catalog-taxonomy-drawer",
    );
    if (!control || !taxonomy) return null;
    const controlBox = control.getBoundingClientRect();
    const taxonomyBox = taxonomy.getBoundingClientRect();
    return {
      controlTop: controlBox.top,
      controlBottom: controlBox.bottom,
      taxonomyTop: taxonomyBox.top,
    };
  });
  expect(stickyGeometry).not.toBeNull();
  if (browserName === "chromium") {
    expect(stickyGeometry!.controlTop).toBeLessThanOrEqual(1);
  } else {
    expect(stickyGeometry!.controlTop).toBeGreaterThanOrEqual(0);
  }
  expect(stickyGeometry!.taxonomyTop).toBeGreaterThanOrEqual(
    stickyGeometry!.controlBottom - 1,
  );

  await page.evaluate(() => window.scrollTo(0, 0));
  await drawer.getByRole("button", { name: "Expand Mammalia" }).click();
  await expect(
    drawer.getByRole("button", { name: "Collapse Mammalia" }),
  ).toBeVisible();
  await drawer.getByRole("button", { name: "Expand Carnivora" }).click();
  await expect(
    drawer.getByRole("button", { name: "Collapse Carnivora" }),
  ).toBeVisible();
  await drawer.getByRole("button", { name: "Mustelidae 3 taxa" }).click();
  await expect(page).toHaveURL(/scope=family%3Amustelidae/);
  await expectCatalogCount(page, "3 taxa");
  await expect(
    drawer.getByRole("link", { name: "Open Mustelidae family page" }),
  ).toHaveCount(0);

  await expect(
    drawer.getByRole("button", { name: "Mustelidae 3 taxa" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();
  await expect(opener).toBeFocused();
});

test("taxonomic breadcrumbs open the filtered catalog and reveal the group in the tree", async ({
  page,
}) => {
  await page.goto("/species/raccoon-dog/specimens/SPEC-0001");
  const path = page.getByRole("navigation", { name: "Taxonomic breadcrumb" });
  await expect(path.getByRole("link", { name: "Mammalia" })).toHaveAttribute(
    "href",
    "/species?class=mammals",
  );
  await path.getByRole("link", { name: "Canidae" }).click();
  await expect(page).toHaveURL(/scope=family%3Acanidae/);
  await expectCatalogCount(page, "2 taxa");
  await page.getByRole("button", { name: "Browse taxonomy" }).click();
  const panel = page.getByRole("dialog", { name: "Browse taxonomy" });
  await expect(
    panel.getByRole("button", { name: "Canidae 2 taxa" }),
  ).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "Canidae 2 taxa" }).click();
  await expect(page).toHaveURL("/species");
});

test("mobile, effective 200 percent reflow, reduced motion, forced colors, and transient panels remain accessible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
  await page.goto("/species");

  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  const firstCards = page.locator(".taxon-card").first();
  await expect(firstCards).toBeVisible();

  const opener = page.getByRole("button", { name: "Browse taxonomy" });
  await opener.click();
  const drawer = page.getByRole("dialog", { name: "Browse taxonomy" });
  await expect(drawer).toBeVisible();
  const drawerBox = await drawer.boundingBox();
  expect(drawerBox).not.toBeNull();
  expect(drawerBox!.x).toBe(0);
  expect(drawerBox!.x + drawerBox!.width).toBeLessThanOrEqual(390);
  await expect(
    drawer.getByRole("button", { name: "Close taxonomy drawer" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(drawer.getByRole("button", { name: "Reset" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();

  await page.getByRole("button", { name: "Filters" }).click();
  const dialog = page.getByRole("dialog", { name: "Filter skulls" });
  await expect(dialog).toBeVisible();
  // A bottom sheet on phones, closed by its "Show …" button.
  const sheet = await dialog.boundingBox();
  expect(sheet!.x).toBe(0);
  // Headed Chromium can reserve part of the viewport for a scrollbar.
  expect(sheet!.width).toBe(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
  expect(Math.round(sheet!.y + sheet!.height)).toBe(844);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await dialog.getByRole("button", { name: "Show 16 taxa" }).click();
  await expect(dialog).toBeHidden();

  await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "none" });
  const scan = await new AxeBuilder({ page }).analyze();
  expect(scan.violations).toEqual([]);

  await page.setViewportSize({ width: 720, height: 900 });
  await page.goto("/species");
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await expect(page.locator(".taxon-card").first()).toBeVisible();
});

test("catalog HTML keeps published cards and complete taxonomy links when JavaScript is unavailable", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/species");

  await expectCatalogCount(page, "16 taxa");
  await expect(
    page.getByRole("link", { name: /Raccoon dog/i }),
  ).toHaveAttribute("href", "/species/raccoon-dog");
  const taxonomyDetails = page.locator("details.catalog-no-script-taxonomy");
  await expect(taxonomyDetails.locator("summary")).toBeVisible();
  await taxonomyDetails.locator("summary").click();
  const fallback = page.getByRole("navigation", {
    name: "Complete no-JavaScript taxonomy",
  });
  await expect(fallback).toBeVisible();
  await expect(
    fallback.getByRole("link", { name: /Mustelidae/ }),
  ).toHaveAttribute("href", "/taxonomy/family/mustelidae");
  await expect(
    fallback.getByRole("link", { name: "Harbour seal" }),
  ).toHaveAttribute("href", "/species/harbour-seal");

  await page.goto("/species/raccoon-dog");
  await expect(
    page
      .getByRole("navigation", { name: "Taxonomic breadcrumb" })
      .getByRole("link", { name: "Canidae" }),
  ).toHaveAttribute("href", "/taxonomy/family/canidae");
  await context.close();
});

async function expectCatalogCount(page: Page, expected: string) {
  await expect(
    page.locator(".catalog-active-state").getByText(expected, { exact: true }),
  ).toBeVisible();
}

async function specimenIds(page: Page): Promise<string[]> {
  return page
    .locator(".specimen-card .card-overline-split > span:last-child")
    .allTextContents();
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
}

test("3D models share the density slider, taxonomy filters and URL restoration", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/3d");
  const slider = page.getByRole("slider", { name: "Card size" });
  await expect(slider).toHaveAttribute("aria-valuetext", "Medium");
  await slider.press("Home");
  await expect(page).toHaveURL(/size=small/);
  await page.getByRole("button", { name: "Browse taxonomy" }).click();
  await page.getByRole("button", { name: /^Carnivora/ }).click();
  await expect(
    page.locator(".model-catalog-card", { hasText: "European hare" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(slider).toHaveAttribute("aria-valuetext", "Small");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(
    page.locator(".model-catalog-card", { hasText: "European hare" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test("primary tools align with the wordmark and deeper records share a trail", async ({
  page,
}) => {
  test.setTimeout(90000);
  for (const path of [
    "/species",
    "/3d",
    "/compare",
    "/methodology",
    "/guides/skull-preparation",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("navigation", { name: /breadcrumb/i }),
    ).toHaveCount(0);
    const left = await page
      .locator(".wordmark")
      .evaluate((e) => e.getBoundingClientRect().left);
    expect(
      await page
        .locator("h1")
        .first()
        .evaluate((e) => e.getBoundingClientRect().left),
    ).toBeCloseTo(left, 0);
    if (path.startsWith("/guides"))
      expect(
        await page
          .locator(".prep-workflow")
          .evaluate((e) => e.getBoundingClientRect().left),
      ).toBeCloseTo(left, 0);
  }
  await page.goto("/species/european-hare/specimens/SPEC-0007");
  await expect(page.locator(".site-breadcrumb [aria-current]")).toHaveText(
    "SPEC-0007",
  );
  await expect(
    page.locator(".related-taxa .collection-card-actions .card-facts").first(),
  ).toBeVisible();
});
