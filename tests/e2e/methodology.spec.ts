import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("measurement reference renders canonical content, geometry, and accessible desktop interactions", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/methodology");

  await expect(page).toHaveTitle("Measurements | Skull Collection");
  await expect(
    page.getByRole("heading", { level: 1, name: "Measurement diagrams" }),
  ).toBeVisible();
  await expect(page.getByText("These numbered diagrams define")).toHaveCount(0);
  await expect(
    page.getByText("Brass and bright outlines show interaction state"),
  ).toHaveCount(0);
  await expect(page.locator(".measurement-figure")).toHaveCount(5);
  await expect(page.locator(".measurement-annotation")).toHaveCount(24);
  await expect(
    page.locator(".measurement-reference-table tbody tr"),
  ).toHaveCount(21);
  await expect(page.locator(".measurement-diagram-stage > img")).toHaveCount(5);
  for (const sourceLabel of [
    "ResearchGate",
    "Wiley Online Library",
    "Società Italiana di Scienze Naturali",
  ]) {
    await expect(page.getByText(sourceLabel, { exact: false })).toHaveCount(0);
  }

  const firstOccurrence = page
    .locator('[data-diagram-id="lateral-skull"][data-measurement-number="1"]')
    .first();
  await firstOccurrence.locator(".measurement-number-backdrop").hover();
  await expect(page.getByRole("tooltip")).toContainText("1. Skull length");
  await firstOccurrence.focus();
  await expect(firstOccurrence).toBeFocused();
  await page.keyboard.press("Enter");
  const detailPanel = page.getByRole("dialog", { name: "Skull length" });
  await expect(detailPanel).toBeVisible();
  await expect(detailPanel).toContainText("Greatest straight-line distance");
  await expect(detailPanel.getByText("Measurement 1")).toHaveCount(0);
  const panelGeometry = await detailPanel.evaluate((element) => ({
    position: getComputedStyle(element).position,
    obsoleteModal: document.querySelector(".measurement-detail-dialog"),
    viewportShare: element.getBoundingClientRect().height / innerHeight,
  }));
  expect(panelGeometry.position).toBe("fixed");
  expect(panelGeometry.obsoleteModal).toBeNull();
  expect(panelGeometry.viewportShare).toBeLessThan(0.5);
  await expect(
    page.locator('[data-measurement-number="1"][data-selected="true"]'),
  ).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(detailPanel).not.toBeVisible();
  await expect(firstOccurrence).toBeFocused();

  const dorsalTwelve = page.locator(
    '[data-diagram-id="dorsal-skull"][data-measurement-number="12"]',
  );
  const dorsalRing = dorsalTwelve.locator(".measurement-number-backdrop");
  await dorsalRing.hover();
  const dorsalTooltip = page.locator("#measurement-tooltip-dorsal-skull-12");
  await expect(dorsalTooltip).toBeVisible();
  const tooltipGeometry = await dorsalTooltip.evaluate((element) => {
    const tooltip = element.getBoundingClientRect();
    const anchor = document
      .querySelector(
        '[data-diagram-id="dorsal-skull"][data-measurement-number="12"] .measurement-number-backdrop',
      )!
      .getBoundingClientRect();
    return {
      placement: element.getAttribute("data-placement"),
      aboveOrBeside:
        tooltip.bottom <= anchor.top || tooltip.left >= anchor.right,
      withinViewport:
        tooltip.top >= 0 &&
        tooltip.left >= 0 &&
        tooltip.right <= innerWidth &&
        tooltip.bottom <= innerHeight,
    };
  });
  expect(tooltipGeometry.placement).not.toBe("below");
  expect(tooltipGeometry.aboveOrBeside).toBe(true);
  expect(tooltipGeometry.withinViewport).toBe(true);
  await expect(dorsalRing).toHaveAttribute("r", "112");

  await page
    .getByRole("button", {
      name: "Show measurement 21: Mandibular canine length on its reference diagram",
    })
    .click();
  const preview = page.locator(".measurement-preview-dialog");
  await expect(preview).toBeVisible();
  await expect(preview.getByRole("img")).toHaveAccessibleName(/Canine lengths/);
  await expect(preview.locator(".measurement-diagram-figure-line")).toHaveCount(
    1,
  );
  await preview.getByRole("button", { name: "Next →" }).click();
  await expect(preview).toHaveAccessibleName("01 · Skull length");
  await expect(preview.getByRole("img")).toHaveAccessibleName(/Lateral skull/);
  await preview.getByRole("button", { name: "Dorsal skull" }).click();
  await expect(preview.getByRole("img")).toHaveAccessibleName(/Dorsal skull/);
  await page.keyboard.press("ArrowRight");
  await expect(preview).toHaveAccessibleName("02 · Condylobasal length");
  await expect(
    preview.locator(".measurement-diagram-figure-extension"),
  ).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(
    page.locator('[data-measurement-row="21"] button'),
  ).toBeFocused();

  const overlayGeometry = await page
    .locator('[data-diagram-id="lateral-skull"][data-measurement-number="1"]')
    .evaluate((element) => {
      const marker = element.closest("svg")!.querySelector("marker")!;
      const circle = element.querySelector(".measurement-number-backdrop")!;
      const text = element.querySelector(".measurement-number")!;
      return {
        markerUnits: marker.getAttribute("markerUnits"),
        markerWidth: marker.getAttribute("markerWidth"),
        ringRadius: circle.getAttribute("r"),
        textSize: getComputedStyle(text).fontSize,
        touchAction: getComputedStyle(
          element.closest(".measurement-diagram-scroll")!,
        ).touchAction,
      };
    });
  expect(overlayGeometry).toMatchObject({
    markerUnits: "strokeWidth",
    markerWidth: "6.5",
    ringRadius: "135",
    textSize: "142px",
  });
  expect(["manipulation", "pan-x pan-y pinch-zoom"]).toContain(
    overlayGeometry.touchAction,
  );

  const layout = await page.locator(".measurement-board").evaluate(() => {
    const box = (id: string) =>
      document
        .getElementById(`measurement-figure-${id}`)!
        .getBoundingClientRect();
    const dorsal = box("dorsal-skull");
    const ventral = box("ventral-skull");
    const lateral = box("lateral-skull");
    const mandible = box("mandible-lateral");
    const canine = box("canine-lengths");
    return {
      dorsalTop: dorsal.top,
      ventralTop: ventral.top,
      lateralTop: lateral.top,
      mandibleTop: mandible.top,
      canineTop: canine.top,
      dorsalHeight: dorsal.height,
      lateralHeight: lateral.height,
    };
  });
  expect(Math.abs(layout.dorsalTop - layout.ventralTop)).toBeLessThan(2);
  expect(layout.lateralTop).toBeGreaterThan(layout.dorsalTop);
  expect(Math.abs(layout.mandibleTop - layout.canineTop)).toBeLessThan(2);
  expect(layout.dorsalHeight).toBeGreaterThan(layout.lateralHeight * 0.75);

  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("touch uses preview before details and narrow layouts contain scrolling diagrams without page overflow", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/methodology");
  const firstOccurrence = page
    .locator('[data-diagram-id="lateral-skull"][data-measurement-number="1"]')
    .first();
  await firstOccurrence.locator(".measurement-number-backdrop").tap();
  await expect(page.getByRole("tooltip")).toContainText("Skull length");
  await expect(
    page.getByRole("button", { name: "1. Skull length", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "View details" })).toHaveCount(
    0,
  );
  await expect(
    page.getByText("choose View details", { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.evaluate(() => {
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        pointerId: 40,
        isPrimary: true,
        pointerType: "touch",
        clientX: 24,
        clientY: 300,
      }),
    );
    document.body.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        pointerId: 40,
        isPrimary: true,
        pointerType: "touch",
        clientX: 24,
        clientY: 430,
      }),
    );
  });
  await expect(page.locator(".measurement-tooltip--touch")).toBeVisible();
  const previewLayout = await page
    .locator(".measurement-tooltip--touch")
    .evaluate((element) => {
      const style = getComputedStyle(element);
      const figure = element
        .closest(".measurement-figure")!
        .getBoundingClientRect();
      return {
        position: style.position,
        borderColor: style.borderTopColor,
        compact: element.getBoundingClientRect().width < figure.width * 0.9,
        leftPadding: Number.parseFloat(style.paddingLeft),
        withinViewport:
          element.getBoundingClientRect().top >= 0 &&
          element.getBoundingClientRect().bottom <= innerHeight,
      };
    });
  expect(previewLayout.position).toBe("absolute");
  expect(previewLayout.compact).toBe(true);
  expect(previewLayout.leftPadding).toBeGreaterThanOrEqual(12);
  expect(previewLayout.withinViewport).toBe(true);
  await firstOccurrence.locator(".measurement-number-backdrop").tap();
  await expect(
    page.getByRole("dialog", { name: "Skull length" }),
  ).toBeVisible();
  await expect(page.locator(".measurement-tooltip--touch")).toHaveCount(0);
  await page.evaluate(() => {
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        pointerId: 41,
        isPrimary: true,
        pointerType: "touch",
        clientX: 24,
        clientY: 300,
      }),
    );
    document.body.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        pointerId: 41,
        isPrimary: true,
        pointerType: "touch",
        clientX: 24,
        clientY: 430,
      }),
    );
  });
  await expect(firstOccurrence).toHaveAttribute("data-selected", "true");
  await expect(
    page.getByRole("dialog", { name: "Skull length" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close measurement details" }).tap();
  await expect(page.locator(".measurement-tooltip--touch")).toBeVisible();
  await expect(page.locator(".measurement-tooltip--hover:visible")).toHaveCount(
    0,
  );
  await page
    .getByRole("button", { name: "1. Skull length", exact: true })
    .tap();
  await expect(
    page.getByRole("dialog", { name: "Skull length" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close measurement details" }).tap();
  await expect(page.locator(".measurement-tooltip--touch")).toBeVisible();

  await page.reload();
  const dorsalTwelve = page.locator(
    '[data-diagram-id="dorsal-skull"][data-measurement-number="12"]',
  );
  await dorsalTwelve.locator(".measurement-number-backdrop").tap();
  await expect(page.getByRole("tooltip")).toContainText("Zygomatic width");
  const dorsalPreviewBounds = await page
    .locator(".measurement-tooltip--touch")
    .evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, viewport: innerHeight };
    });
  expect(dorsalPreviewBounds.top).toBeGreaterThanOrEqual(0);
  expect(dorsalPreviewBounds.bottom).toBeLessThanOrEqual(
    dorsalPreviewBounds.viewport,
  );

  const geometry = await page.locator("body").evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    boardWidth: document
      .querySelector(".measurement-board")!
      .getBoundingClientRect().width,
    figureWidths: Array.from(
      document.querySelectorAll(".measurement-figure"),
    ).map((element) => element.getBoundingClientRect().width),
    diagramTouchActions: Array.from(
      document.querySelectorAll(".measurement-diagram-scroll"),
    ).map((element) => getComputedStyle(element).touchAction),
  }));
  expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewportWidth);
  expect(
    geometry.figureWidths.every((width) => width <= geometry.boardWidth),
  ).toBe(true);
  expect(
    geometry.diagramTouchActions.every((value) =>
      ["manipulation", "pan-x pan-y pinch-zoom"].includes(value),
    ),
  ).toBe(true);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.reload();
  const narrowGeometry = await page.locator("body").evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    figuresInsideViewport: Array.from(
      document.querySelectorAll(".measurement-figure"),
    ).every((element) => {
      const box = element.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    }),
  }));
  expect(narrowGeometry.overflow).toBeLessThanOrEqual(0);
  expect(narrowGeometry.figuresInsideViewport).toBe(true);

  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await context.close();
});

test("measurement reference reflows at effective 200% width and respects reduced motion and forced colors", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 720, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
  await page.goto("/methodology");
  const geometry = await page.locator("body").evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    columns: getComputedStyle(document.querySelector(".measurement-board")!)
      .gridTemplateColumns,
    transition: getComputedStyle(
      document.querySelector(".measurement-annotation")!,
    ).transitionDuration,
  }));
  expect(geometry.overflow).toBeLessThanOrEqual(0);
  expect(geometry.columns.trim().split(/\s+/)).toHaveLength(1);
  expect(Number.parseFloat(geometry.transition)).toBeLessThanOrEqual(0.00001);

  if (browserName !== "chromium") return;

  await page
    .locator(
      '[data-diagram-id="lateral-skull"][data-measurement-number="1"] .measurement-number-backdrop',
    )
    .click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  await expect(page.locator(".measurement-detail-panel")).toHaveCSS(
    "position",
    "fixed",
  );
  const zoomedPanel = await page
    .locator(".measurement-detail-panel")
    .evaluate((element) => {
      const viewport = window.visualViewport!;
      const panel = element.getBoundingClientRect();
      return {
        panelLeft: panel.left,
        panelRight: panel.right,
        viewportLeft: viewport.offsetLeft,
        viewportRight: viewport.offsetLeft + viewport.width,
        scale: viewport.scale,
      };
    });
  expect(zoomedPanel.scale).toBe(2);
  expect(zoomedPanel.panelLeft).toBeGreaterThanOrEqual(
    zoomedPanel.viewportLeft,
  );
  await expect
    .poll(async () => {
      const panel = await page
        .locator(".measurement-detail-panel")
        .evaluate((element) => {
          const viewport = window.visualViewport!;
          const box = element.getBoundingClientRect();
          return box.right - (viewport.offsetLeft + viewport.width);
        });
      return panel;
    })
    .toBeLessThanOrEqual(0.5);
});

test("measurement board keeps paired figures until the narrow layout breakpoint", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/methodology");
  const pairedLayout = await page
    .locator(".measurement-board")
    .evaluate((board) => {
      const styles = getComputedStyle(board);
      const dorsal = document
        .querySelector(".measurement-figure--dorsal-skull")!
        .getBoundingClientRect();
      const ventral = document
        .querySelector(".measurement-figure--ventral-skull")!
        .getBoundingClientRect();
      return {
        columns: styles.gridTemplateColumns.trim().split(/\s+/).length,
        paired: Math.abs(dorsal.top - ventral.top) < 2,
      };
    });
  expect(pairedLayout.columns).toBe(12);
  expect(pairedLayout.paired).toBe(true);

  await page.setViewportSize({ width: 819, height: 800 });
  await page.reload();
  const narrowLayout = await page
    .locator(".measurement-board")
    .evaluate((board) => ({
      columns: getComputedStyle(board).gridTemplateColumns.trim().split(/\s+/)
        .length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
  expect(narrowLayout.columns).toBe(1);
  expect(narrowLayout.overflow).toBeLessThanOrEqual(0);
});

test("table previews preserve the row, viewport and keyboard focus", async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/methodology");
    const trigger = page.locator('[data-measurement-row="8"] button');
    await trigger.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    const y = await page.evaluate(() => scrollY);
    await trigger.click();
    const modal = page.getByRole("dialog", { name: /08 · Nasal length/ });
    await expect(modal).toBeVisible();
    await expect(modal.getByRole("img")).toHaveAccessibleName(/Dorsal skull/);
    expect(await page.evaluate(() => scrollY)).toBe(y);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.mouse.click(3, 3);
    await expect(modal).not.toBeVisible();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(y);
  }
});

test("mammal numbers centre on each dimension and the method stays beside the selected drawing", async ({
  page,
}) => {
  await page.goto("/methodology");
  const positions = await page
    .locator(".measurement-annotation")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const line = node.querySelector(".measurement-hit-line")!;
        const circle = node.querySelector(".measurement-number-backdrop")!;
        return ["x", "y"].every(
          (axis) =>
            Number(circle.getAttribute("c" + axis)) ===
            (Number(line.getAttribute(axis + "1")) +
              Number(line.getAttribute(axis + "2"))) /
              2,
        );
      }),
    );
  expect(positions).toEqual(Array(24).fill(true));
  const nasal = page.locator(
    '[data-diagram-id="dorsal-skull"][data-measurement-number="8"]',
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 760 });
    const circle = nasal.locator(".measurement-number-backdrop");
    await circle.evaluate((el) =>
      el.scrollIntoView({ behavior: "instant", block: "center" }),
    );
    await circle.click();
    await expect(nasal).toHaveCSS("outline-style", "none");
    const dialog = page.getByRole("dialog", { name: "Nasal length" });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    const badge = (await circle.boundingBox())!;
    const drawing = (await nasal.locator(".measurement-line").boundingBox())!;
    expect(
      box.x >= drawing.x + drawing.width ||
        box.x + box.width <= drawing.x ||
        box.y >= drawing.y + drawing.height ||
        box.y + box.height <= drawing.y,
    ).toBeTruthy();
    expect(
      Math.max(
        box.x - badge.x - badge.width,
        badge.x - box.x - box.width,
        box.y - badge.y - badge.height,
        badge.y - box.y - box.height,
      ),
    ).toBeLessThan(150);
    await dialog.getByRole("button", { name: /View this measurement/ }).click();
    await expect(page.locator(".measurement-preview-dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nasal).toBeFocused();
  }
  const toggle = page.getByRole("button", {
    name: "Photo only for Dorsal skull",
  });
  await toggle.click();
  await expect(nasal).toHaveCount(0);
  await toggle.click();
  await expect(nasal).toBeVisible();
  await page
    .getByRole("combobox", { name: "Find a measurement" })
    .selectOption("12");
  await expect(
    page.getByRole("dialog", { name: /Zygomatic width/ }),
  ).toBeVisible();
});

test("measurement definitions and figures remain useful without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/methodology");
  await expect(
    page.getByRole("heading", { level: 1, name: "Measurement diagrams" }),
  ).toBeVisible();
  await expect(page.locator(".measurement-figure")).toHaveCount(5);
  await expect(page.locator(".measurement-annotation")).toHaveCount(24);
  await expect(
    page.locator(".measurement-reference-table tbody tr"),
  ).toHaveCount(21);
  await expect(
    page.getByText("Maxillary canine length", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Birds", exact: true }).click();
  await expect(page.locator(".measurement-figure")).toHaveCount(3);
  await expect(
    page.locator(".measurement-reference-table tbody tr"),
  ).toHaveCount(9);
  await context.close();
});

test("bird measurements share numbers between views and link back to mammals", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/methodology");
  const classes = page.getByRole("navigation", { name: "Measurement class" });
  await classes.getByText("Birds").click();
  await expect(classes.getByText("Birds")).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator(".measurement-annotation")).toHaveCount(12);
  await expect(
    page.locator('.measurement-diagram-stage > img[src*="SPEC-0004"]'),
  ).toHaveCount(3);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.locator('[data-measurement-row="9"] button').click();
  const preview = page.locator(".measurement-preview-dialog");
  await expect(preview.getByRole("img")).toHaveAccessibleName(
    /Lateral skull and mandible/,
  );
  await preview.getByRole("button", { name: "Mandible (dorsal view)" }).click();
  await expect(preview.getByRole("img")).toHaveAccessibleName(
    /Mandible \(dorsal view\)/,
  );
  await page.keyboard.press("Escape");
  const orbital = page.locator(
    '[data-diagram-id="dorsal-skull"][data-measurement-number="5"]',
  );
  await expect(orbital.locator(".measurement-extension")).toHaveCount(1);
  await orbital.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Orbital width" }),
  ).toContainText("postorbital processes");
  await expect(orbital.locator(".measurement-extension")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await classes.getByText("Mammals").click();
  await expect(page.locator(".measurement-annotation")).toHaveCount(24);
});
