import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";

import {
  modelsArtifactPath,
  type ModelRecord,
} from "../../src/domain/models/model";

const models = JSON.parse(
  readFileSync(path.join(process.cwd(), modelsArtifactPath), "utf8"),
) as ModelRecord[];
const model = models.find((m) => m.specimenId === "SPEC-0007");
const marten = models.find((m) => m.specimenId === "SPEC-0008");
const href = "/species/european-hare/specimens/SPEC-0007/3d";

/** Wide panels expand accordion groups; narrow panels select a group tab. */
async function openSettingsGroup(scope: Pick<Page, "getByRole">, name: string) {
  const tab = scope.getByRole("tab", { name, exact: true });
  if (await tab.count()) return tab.click();
  const toggle = scope.getByRole("button", { name, exact: true });
  if ((await toggle.getAttribute("aria-expanded")) !== "true")
    await toggle.click();
}

test("photographic browsing does not start a 3D download and honors draft eligibility", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/model-decoders|\.(glb|gltf|ktx2)(?:\?|$)/.test(r.url()))
      requests.push(r.url());
  });
  await page.goto("/species/european-hare/specimens/SPEC-0007");
  await expect(
    page.getByRole("heading", { name: "European hare", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Explore in 3D/ })).toHaveCount(
    model ? 1 : 0,
  );
  expect(requests).toEqual([]);
  if (!model) expect((await page.goto(href))?.status()).toBe(404);
});

test("lists eligible scans with their own records and defers graphics on catalog routes", async ({
  page,
}) => {
  const catalog = models.filter(({ poster }) => poster !== null);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (/model-decoders|\.(glb|gltf|ktx2)(?:\?|$)/.test(request.url()))
      requests.push(request.url());
  });
  await page.goto("/");
  const directory = page.getByRole("region", { name: "Explore the museum" });
  const homeEntry = directory.getByRole("link", { name: /^3D models\b/ });
  await expect(homeEntry).toHaveCount(catalog.length ? 1 : 0);
  if (!catalog.length) {
    const empty = await page.goto("/3d");
    expect(empty?.status()).toBe(200);
    await expect(
      page.getByRole("heading", {
        name: "There are no published 3D models yet.",
      }),
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    expect((await page.goto("/3d/MODEL-0001"))?.status()).toBe(404);
    return;
  }

  await homeEntry.hover();
  await expect(
    homeEntry.getByRole("heading", { name: "3D models" }),
  ).toBeVisible();
  await expect(homeEntry.getByText(/Turn a scan/)).toBeVisible();
  const preview = homeEntry.locator(".hub-picture");
  await expect(preview).toHaveCSS("opacity", "1");
  await expect(preview.locator("img")).toHaveAttribute(
    "src",
    /3d-models-thumbnail/,
  );
  const comparison = directory
    .getByRole("link", { name: /^Compare skulls\b/ })
    .locator(".hub-picture");
  expect((await preview.boundingBox())!.height).toBe(
    (await comparison.boundingBox())!.height,
  );
  await homeEntry.click();
  await expect(page).toHaveURL(/\/3d$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const cards = page.locator(".model-catalog-card");
  await expect(cards).toHaveCount(catalog.length);
  if (model?.poster)
    await expect(
      cards
        .filter({ hasText: "European hare" })
        .locator("a.collection-card-link img"),
    ).toHaveAttribute("src", model.poster);
  expect(
    (await page.request.get("/3d")).headers()["content-security-policy"],
  ).not.toContain("wasm-unsafe-eval");
  expect(
    (await new AxeBuilder({ page }).include("main").analyze()).violations,
  ).toEqual([]);

  const standalone = catalog.find(
    ({ modelId, specimenId }) => modelId === "MODEL-0002" && !specimenId,
  );
  if (standalone) {
    const search = page.getByRole("combobox", {
      name: "Search names, taxonomy, or ID",
    });
    await search.fill("Mårhund");
    await expect(page).toHaveURL(/q=/);
    await expect(cards).toHaveCount(1);
    await expect(
      page.getByRole("option", { name: /Raccoon dog/ }),
    ).toBeVisible();
    await search.press("Escape");
    await expect(search).toHaveValue("Mårhund");
    const link = cards.locator("a.collection-card-link");
    await expect(link).toHaveAccessibleName(/Raccoon dog/);
    await expect(link).toHaveAttribute("href", standalone.href);
    await expect(cards.getByText("Specimen record pending")).toBeVisible();
    await expect(cards.getByText("Not recorded", { exact: true })).toHaveCount(
      6,
    );
    await expect(cards.getByRole("link", { name: /compare/i })).toHaveCount(0);
    // A scan without its specimen record has no recorded facts to match.
    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filter 3D models" });
    await filters.getByRole("checkbox", { name: /^Adult/ }).check();
    await expect(cards).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.goBack();
    await expect(cards).toHaveCount(1);
    await page.reload();
    await expect(search).toHaveValue("Mårhund");
    const entered = page.waitForResponse(
      (response) =>
        response.request().isNavigationRequest() &&
        new URL(response.url()).pathname === standalone.href,
    );
    await link.click();
    expect((await entered).headers()["content-security-policy"]).toContain(
      "wasm-unsafe-eval",
    );
    await expect(
      page.getByRole("button", { name: /Load 3D model/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Back to specimen/ }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Model Info", exact: true }).click();
    await expect(page.getByText("Not verified", { exact: true })).toBeVisible();
  }
  expect(requests).toEqual([]);
});

test("the marten's lit photographic surface responds to roughness", async ({
  page,
}) => {
  test.skip(!marten?.poster, "Requires the prepared beech marten scan.");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 700, height: 920 });
  await page.goto(marten!.href);
  await page.getByRole("button", { name: /Load 3D model/ }).click();
  await expect(page.locator("[data-model-phase]")).toHaveAttribute(
    "data-model-phase",
    "ready",
    { timeout: 60_000 },
  );
  const canvas = page.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const readPixels = async () =>
    sharp(await canvas.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer();
  const matte = await readPixels();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const roughness = page.getByRole("slider", { name: "Roughness" });
  await roughness.press("Home");
  await expect(roughness).toHaveValue("0.1");
  await page.getByRole("button", { name: "Close settings" }).click();
  const shiny = await readPixels();
  expect(shiny.length).toBe(matte.length);
  let changed = 0;
  for (let i = 0; i < matte.length; i += 3) {
    if (Math.abs(matte[i]! - shiny[i]!) > 6) changed++;
  }
  expect(changed / (matte.length / 3)).toBeGreaterThan(0.01);
});

test("model cards turn their poster by hover, keyboard and horizontal touch", async ({
  page,
}) => {
  const turning = models.filter((m) => m.poster && m.turntable);
  test.skip(turning.length < 2, "Requires two eligible turntable sheets.");
  const sheets: string[] = [];
  const heavy: string[] = [];
  page.on("request", (request) => {
    if (/-turntable\.webp/.test(request.url())) sheets.push(request.url());
    if (/model-decoders|\.(glb|gltf|ktx2)(?:\?|$)/.test(request.url()))
      heavy.push(request.url());
  });
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto("/3d");
  const previews = page.locator(".model-turntable");
  const first = previews.first();
  await expect(first).toHaveAttribute("data-turntable", "idle");
  await page.waitForTimeout(400);
  expect(sheets).toEqual([]);

  // Mouse: rest, then scrub a quarter of the width = a quarter turn.
  const box = (await first.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.3, y);
  await expect(first).toHaveAttribute("data-turntable", "ready");
  await expect(first).toHaveAttribute("data-turntable-frame", "poster");
  await page.mouse.move(box.x + box.width * 0.55, y, { steps: 6 });
  await expect(first).toHaveAttribute("data-turntable-frame", "turned");
  const lit = await first.locator("canvas").evaluate((canvas) => {
    const c = canvas as HTMLCanvasElement;
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let bright = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! > 120) bright++;
    return bright / (data.length / 4);
  });
  expect(lit).toBeGreaterThan(0.05);
  expect(sheets).toHaveLength(1);
  expect(sheets[0]).toMatch(/\?v=[a-f0-9]{12}$/);
  await page.mouse.move(box.x + box.width / 2, box.y - 40);
  await expect(first).toHaveAttribute("data-turntable-frame", "poster");

  // Keyboard on the focused card link; Escape returns to the poster.
  const second = previews.nth(1);
  const link = second.locator("xpath=ancestor::a[1]");
  await link.focus();
  await link.press("ArrowRight");
  await expect(second).toHaveAttribute("data-turntable", "ready");
  await expect(second).toHaveAttribute("data-turntable-frame", "turned");
  await link.press("Escape");
  await expect(second).toHaveAttribute("data-turntable-frame", "poster");

  // Touch: a horizontal swipe turns the card and does not follow the link.
  const url = page.url();
  await second.evaluate(async (element) => {
    const rect = element.getBoundingClientRect();
    const at = (type: string, x: number) =>
      element.dispatchEvent(
        new PointerEvent(type, {
          pointerType: "touch",
          pointerId: 7,
          isPrimary: true,
          bubbles: true,
          clientX: rect.left + x,
          clientY: rect.top + rect.height / 2,
        }),
      );
    at("pointerdown", rect.width * 0.2);
    for (let step = 1; step <= 6; step++)
      at("pointermove", rect.width * (0.2 + step * 0.05));
    at("pointerup", rect.width * 0.5);
    (element as HTMLElement).click();
  });
  await expect(second).toHaveAttribute("data-turntable-frame", "turned");
  expect(page.url()).toBe(url);
  expect(heavy).toEqual([]);
});

test("an articulated skull hides parts and opens the jaw about its hinge", async ({
  page,
}) => {
  const articulated = models.find((m) => m.articulation);
  test.skip(!articulated, "Requires an eligible articulated model.");
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(articulated!.href);
  await page.getByRole("button", { name: /Load 3D model/ }).click();
  await expect(page.locator("[data-model-phase]")).toHaveAttribute(
    "data-model-phase",
    "ready",
    { timeout: 120_000 },
  );
  const canvas = page.locator("canvas");
  // The canvas reports parts and jaw angle only in the local preview build;
  // published builds are checked through the rendered pixels and controls.
  const expectCanvas = async (name: string, value: string) => {
    if (articulated!.preview) await expect(canvas).toHaveAttribute(name, value);
  };
  await expectCanvas("data-visible-parts", "skull mandible");
  await expectCanvas("data-jaw-open", "0");
  const closed = await canvas.screenshot();
  // Scrolled to, the stage and toolbar fill the screen below the subtitle line.
  const stage = (await page.locator(".model-stage").boundingBox())!;
  const toolbar = (await page.locator(".model-toolbar").boundingBox())!;
  expect(stage.height).toBeCloseTo(900 - 8.5 * 16, 0);
  expect(stage.height + toolbar.height).toBeLessThan(900 - 40);

  // The toolbar toggles between the lit photographic texture and the original texture.
  const original = page.getByRole("button", {
    name: "Original texture",
    exact: true,
  });
  await expect(original).toHaveAttribute("aria-pressed", "false");
  await original.click();
  await expect(original).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("complementary", { name: "Model settings" });
  await expect(
    settings.getByLabel("Surface display", { exact: true }),
  ).toHaveValue("unlit");
  await expect(
    settings.getByRole("button", { name: "Reset appearance" }),
  ).toHaveAttribute("data-modified", "true");
  await original.click();
  await expect(
    settings.getByLabel("Surface display", { exact: true }),
  ).toHaveValue("photographic");
  await expect(
    settings.getByRole("button", { name: "Reset appearance" }),
  ).not.toHaveAttribute("data-modified");

  // Explanations open on hover, stay pinned on click, and Escape closes only them.
  const hintButton = settings.getByRole("button", {
    name: "About jaw opening",
  });
  const hint = page.getByText(/turns about the axis through both/);
  await expect(hint).toBeHidden();
  await hintButton.hover();
  await expect(hint).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(hint).toBeHidden();
  await hintButton.hover();
  await hintButton.click();
  await page.mouse.move(5, 5);
  await expect(hint).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hint).toBeHidden();
  await expect(settings).toBeVisible();

  // Skull parts opens by default for an articulated model.
  const jaw = page.getByRole("slider", { name: "Jaw opening" });
  await jaw.press("End");
  await expect(jaw).toHaveValue(
    String(articulated!.articulation!.maxOpenDegrees),
  );
  await expectCanvas(
    "data-jaw-open",
    String(articulated!.articulation!.maxOpenDegrees),
  );
  await expect
    .poll(async () => (await canvas.screenshot()).equals(closed))
    .toBe(false);

  await page.getByRole("checkbox", { name: "Show skull" }).uncheck();
  await expectCanvas("data-visible-parts", "mandible");
  await page.getByRole("checkbox", { name: "Show mandible" }).uncheck();
  await expect(jaw).toBeDisabled();
  await expectCanvas("data-visible-parts", "");

  const resetParts = page.getByRole("button", { name: "Reset skull parts" });
  await expect(resetParts).toHaveAttribute("data-modified", "true");
  await resetParts.click();
  await expect(resetParts).not.toHaveAttribute("data-modified");
  await expectCanvas("data-visible-parts", "skull mandible");
  await expectCanvas("data-jaw-open", "0");
  const accessibility = await new AxeBuilder({ page })
    .include(".model-controls")
    .analyze();
  expect(accessibility.violations).toEqual([]);
});

test.describe("full-quality local/published 3D pilot", () => {
  test.skip(
    !model,
    "Pilot remains draft until external asset publication; use the documented local preview build for the full model gate.",
  );
  test.setTimeout(120_000);

  test("activates explicitly, preserves geometry, and supports inspection and expanded-view controls", async ({
    page,
  }) => {
    // This exercises every GPU/material option on the real 3-million-triangle
    // model. Software WebGL completed all assertions but exceeded four minutes
    // including teardown in the recorded trace. This is functional acceptance;
    // hardware-rendered performance is measured separately in the plan.
    test.setTimeout(360_000);
    await page.setViewportSize({ width: 1440, height: 696 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/model-decoders/") || r.url() === model!.assetUrl)
        requests.push(r.url());
    });
    await page.goto("/species?models=1");
    await expect(
      page.getByRole("button", { name: "Only show 3D models", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const navigation = page.waitForResponse(
      (response) =>
        response.request().isNavigationRequest() &&
        new URL(response.url()).pathname === href,
    );
    await page
      .locator(".model-catalog-card", { hasText: "European hare" })
      .locator("a.collection-card-link")
      .click();
    const response = await navigation;
    const policy = response?.headers()["content-security-policy"] ?? "";
    expect(policy).toContain("'wasm-unsafe-eval'");
    expect(policy).toContain("blob:");
    await expect(
      page.getByRole("button", { name: /Load 3D model/ }),
    ).toBeVisible();
    expect(requests).toEqual([]);
    await page.getByRole("button", { name: "Model Info", exact: true }).click();
    await expect(
      page
        .getByRole("dialog", { name: "Model information", exact: true })
        .getByText("214", { exact: true }),
    ).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).include(".model-dialog[open]").analyze())
        .violations,
    ).toEqual([]);
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "Viewer help", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Viewer controls", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    expect(requests).toEqual([]);
    await page.getByRole("button", { name: /Load 3D model/ }).click();
    const workspace = page.locator("[data-model-phase]");
    await expect(workspace).toHaveAttribute("data-model-phase", "ready", {
      timeout: 60_000,
    });
    const stageBounds = await page.locator(".model-stage").boundingBox();
    // Feedback 1 deliberately enlarges the stage instead of constraining it
    // to the old short laptop frame. Controls remain directly below it.
    expect(stageBounds!.height).toBeGreaterThanOrEqual(400);
    await page
      .getByRole("button", { name: "Reset view", exact: true })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "output/playwright/hare-full-quality-laptop.png",
    });
    const canvas = page.locator("canvas");
    if (model!.preview) {
      await expect(canvas).toHaveAttribute("data-triangles", "2999496");
      const before = Number(await canvas.getAttribute("data-camera-distance"));
      await page.locator(".model-stage").press("+");
      await expect
        .poll(async () =>
          Number(await canvas.getAttribute("data-camera-distance")),
        )
        .toBeLessThan(before);
      const zoomed = Number(await canvas.getAttribute("data-camera-distance"));
      await page
        .getByRole("button", { name: "Reset view", exact: true })
        .click();
      await expect
        .poll(async () =>
          Number(await canvas.getAttribute("data-camera-distance")),
        )
        .toBeGreaterThan(zoomed);
      const distance = Number(
        await canvas.getAttribute("data-camera-distance"),
      );
      await page.locator(".model-stage").focus();
      await page.keyboard.press("+");
      await expect
        .poll(async () =>
          Number(await canvas.getAttribute("data-camera-distance")),
        )
        .toBeLessThan(distance);
      const wheelStart = Number(
        await canvas.getAttribute("data-camera-distance"),
      );
      const canvasBounds = (await canvas.boundingBox())!;
      await page.mouse.move(
        canvasBounds.x + canvasBounds.width / 2,
        canvasBounds.y + canvasBounds.height / 2,
      );
      await page.mouse.wheel(0, -100);
      await expect
        .poll(async () =>
          Number(await canvas.getAttribute("data-camera-distance")),
        )
        .toBeLessThan(wheelStart);
    }
    await expect(
      page.getByRole("complementary", { name: "Model settings", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page
      .getByRole("button", { name: "Original texture", exact: true })
      .click();
    await expect(
      page.getByLabel("Surface display", { exact: true }),
    ).toHaveValue("unlit");
    await page
      .getByLabel("Surface display", { exact: true })
      .selectOption("surface");
    await page
      .getByLabel("Surface display", { exact: true })
      .selectOption("matcap");
    await page
      .getByLabel("Surface display", { exact: true })
      .selectOption("normals");
    await page
      .getByLabel("Surface display", { exact: true })
      .selectOption("uv");
    await page
      .getByLabel("Surface display", { exact: true })
      .selectOption("unlit");
    await page
      .getByLabel("Surface display", { exact: true })
      .selectOption("photographic");
    await openSettingsGroup(page, "Camera");
    const fov = page.getByRole("slider", {
      name: "Field of view",
      exact: true,
    });
    await fov.focus();
    await page.keyboard.press("Home");
    if (model!.preview)
      await expect(canvas).toHaveAttribute("data-camera-fov", "1");
    await page.keyboard.press("End");
    if (model!.preview)
      await expect(canvas).toHaveAttribute("data-camera-fov", "179");
    await fov.dblclick();
    await expect(fov).toHaveValue("35");
    await page
      .getByLabel("Camera projection", { exact: true })
      .selectOption("orthographic");
    if (model!.preview)
      await expect(canvas).toHaveAttribute("data-projection", "orthographic");
    await expect(fov).toBeDisabled();
    await page
      .getByRole("button", { name: "Reset camera", exact: true })
      .click();
    await expect(
      page.getByLabel("Camera projection", { exact: true }),
    ).toHaveValue("perspective");
    if (model!.preview) {
      await expect(canvas).toHaveAttribute("data-bounds-max", /.+/);
      await expect
        .poll(async () => Number(await canvas.getAttribute("data-bounds-max")))
        .toBeLessThan(1);
    }
    await openSettingsGroup(page, "Lighting");
    await page
      .getByLabel("Lighting preset", { exact: true })
      .selectOption("Raking");
    await page.getByRole("slider", { name: "Exposure", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByLabel("Lighting preset", { exact: true }),
    ).toHaveValue("Custom");
    await page
      .getByRole("slider", { name: "Exposure", exact: true })
      .dblclick();
    await expect(
      page.getByRole("slider", { name: "Exposure", exact: true }),
    ).toHaveValue("1");
    await page
      .getByRole("button", { name: "Reset lighting", exact: true })
      .click();
    await expect(
      page.getByLabel("Lighting preset", { exact: true }),
    ).toHaveValue("Neutral");
    await openSettingsGroup(page, "Effects");
    for (const name of [
      "Ambient occlusion",
      "Contrast",
      "Saturation",
      "Sharpening",
      "Bloom",
      "Vignette",
    ]) {
      await page.getByRole("slider", { name, exact: true }).focus();
      await page.keyboard.press("ArrowRight");
    }
    await expect(workspace).toHaveAttribute("data-model-phase", "ready");
    await page
      .getByRole("button", { name: "Reset effects", exact: true })
      .click();
    await openSettingsGroup(page, "Display");
    await page
      .getByLabel("Background preset", { exact: true })
      .selectOption("Light");
    await expect(
      page.getByLabel("Background colour", { exact: true }),
    ).toHaveValue("#f2efe7");
    await page
      .getByLabel("Background preset", { exact: true })
      .selectOption("Museum dark");
    for (const name of [
      "Triangle wireframe",
      "Reference grid",
      "Reference axes",
    ]) {
      await page.getByLabel(name, { exact: true }).check();
      await page.getByLabel(name, { exact: true }).uncheck();
    }
    await page.getByLabel("Rotate automatically", { exact: true }).check();
    await page.locator(".model-stage").press("-");
    await expect(
      page.getByLabel("Rotate automatically", { exact: true }),
    ).not.toBeChecked();
    await page
      .getByLabel("Anatomical view", { exact: true })
      .selectOption("ventral");
    await page.getByRole("button", { name: "Fullscreen", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: /expanded viewer/ }),
    ).toBeVisible();
    await expect(page.locator(".model-expanded")).toHaveCSS(
      "position",
      "fixed",
    );
    await expect(
      page.getByRole("complementary", { name: "Model settings", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    for (const group of ["Camera", "Lighting", "Effects", "Display"])
      await openSettingsGroup(page, group);
    await page
      .getByRole("slider", { name: "Resolution", exact: true })
      .scrollIntoViewIfNeeded();
    expect(
      await page.locator(".model-settings").evaluate((node) => node.scrollTop),
    ).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Model Info", exact: true }).click();
    const info = page.getByRole("dialog", {
      name: "Model information",
      exact: true,
    });
    await expect(info.getByText("2,999,496", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(info).not.toBeVisible();
    await expect(page.locator(".model-expanded")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("complementary", { name: "Model settings", exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".model-expanded")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: /expanded viewer/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Fullscreen", exact: true }),
    ).toBeFocused();
    const axe = await new AxeBuilder({ page })
      .include(".model-workspace")
      .analyze();
    expect(axe.violations).toEqual([]);
    expect(errors).toEqual([]);
    const returning = page.waitForResponse(
      (response) =>
        response.request().isNavigationRequest() &&
        new URL(response.url()).pathname === "/",
    );
    await page
      .getByRole("banner")
      .getByRole("link", { name: "Skull Collection", exact: true })
      .click();
    const ordinaryPolicy =
      (await returning).headers()["content-security-policy"] ?? "";
    expect(ordinaryPolicy).toContain("worker-src 'none'");
    expect(ordinaryPolicy).not.toContain("wasm-unsafe-eval");
  });

  test("honors the first gallery 3D click while page scripts are still loading", async ({
    page,
  }) => {
    let releaseScripts!: () => void;
    const scriptsReady = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
      await scriptsReady;
      await route.continue();
    });
    const frame = page.frameLocator(".gallery-model-stage iframe");
    try {
      await page.goto(href.slice(0, -3), { waitUntil: "commit" });
      await page.getByRole("link", { name: /Show 3D model/ }).click();
      await expect(page).toHaveURL(/#specimen-3d$/);
      await expect(page.locator(".gallery-model-stage iframe")).toHaveCount(0);
    } finally {
      releaseScripts();
    }
    // The preserved selection shows the turntable preview; loading stays explicit.
    const load = page.getByRole("button", { name: /^Load 3D model/ });
    await expect(load).toBeVisible();
    await expect(page.locator(".gallery-model-stage iframe")).toHaveCount(0);
    await expect(page.getByText(/^2 \/ \d+ · 3D model$/)).toBeVisible();
    await load.click();
    await expect(frame.locator("[data-model-phase]")).toHaveAttribute(
      "data-model-phase",
      "ready",
      { timeout: 60_000 },
    );
    await expect(
      page.getByRole("link", { name: /Show 3D model/ }),
    ).toHaveAttribute("aria-current", "true");
    await page
      .getByRole("button", { name: "Show lateral view", exact: true })
      .click();
    await expect(page).toHaveURL(href.slice(0, -3));
    await expect(page.locator(".gallery-stage")).toBeVisible();
  });

  test("discovers model records and loads an isolated carousel viewer only on selection", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    const downloads: string[] = [];
    const errors: string[] = [];
    page.on("request", (request) => {
      if (/model-decoders|\.(glb|gltf)(?:\?|$)/.test(request.url()))
        downloads.push(request.url());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto("/species");
    const policy = response!.headers()["content-security-policy"]!;
    expect(policy).toContain("worker-src 'none'");
    expect(policy).toContain("frame-src 'self'");
    expect(policy).not.toContain("wasm-unsafe-eval");
    await page
      .getByRole("button", { name: "Only show 3D models", exact: true })
      .click();
    await expect(page).toHaveURL(/models=1/);
    await expect(page.locator("#catalog-results .collection-card")).toHaveCount(
      new Set(
        models
          .filter((entry) => entry.specimenId && entry.poster)
          .map((entry) => entry.taxonId),
      ).size,
    );
    await page.getByRole("radio", { name: "Specimens", exact: true }).check();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Only show 3D models", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("radio", { name: "Specimens", exact: true }),
    ).toBeChecked();
    const card = page
      .locator("#catalog-results .model-catalog-card")
      .filter({ hasText: "European hare" });
    await expect(card.locator("a.collection-card-link")).toHaveAttribute(
      "href",
      href,
    );
    await page
      .getByRole("button", { name: "Only show 3D models", exact: true })
      .click();
    await page
      .locator(
        `#catalog-results .collection-card-link[href="${href.slice(0, -3)}"]`,
      )
      .click();
    await expect(page).toHaveURL(/\/specimens\/SPEC-0007$/);
    await expect(page.locator(".gallery-model-stage iframe")).toHaveCount(0);
    expect(downloads).toEqual([]);
    // The 3D view directly follows the lateral photograph.
    await expect(
      page.locator(".gallery-thumbnails > *").nth(1),
    ).toHaveAccessibleName(/Show 3D model/);
    await page.getByRole("link", { name: /Show 3D model/ }).click();
    const preview = page.locator(".gallery-model-preview .model-turntable");
    await expect(preview).toBeVisible();
    // Hovering turns the scan from its sheet; still no model download.
    const previewBox = (await preview.boundingBox())!;
    await page.mouse.move(previewBox.x + 40, previewBox.y + 100);
    await expect(preview).toHaveAttribute("data-turntable", "ready");
    await page.mouse.move(
      previewBox.x + previewBox.width * 0.6,
      previewBox.y + 100,
      { steps: 6 },
    );
    await expect(preview).toHaveAttribute("data-turntable-frame", "turned");
    expect(downloads).toEqual([]);
    await expect(page.locator(".gallery-model-stage iframe")).toHaveCount(0);
    await page.mouse.click(
      previewBox.x + previewBox.width * 0.6,
      previewBox.y + 100,
    );
    const frame = page.frameLocator(".gallery-model-stage iframe");
    await expect(frame.locator("[data-model-phase]")).toHaveAttribute(
      "data-model-phase",
      "ready",
      { timeout: 60_000 },
    );
    if (model!.preview)
      await expect(frame.locator("canvas")).toHaveAttribute(
        "data-triangles",
        "2999496",
      );
    await expect(
      frame.getByRole("link", { name: /View in detail/ }),
    ).toHaveCount(0);
    const detailedViewer = page.getByRole("link", {
      name: "Explore in 3D",
      exact: true,
    });
    await expect(detailedViewer).toHaveAttribute("href", href);
    const settings = frame.getByRole("complementary", {
      name: "Model settings",
      exact: true,
    });
    const settingsButton = frame.getByRole("button", {
      name: "Settings",
      exact: true,
    });
    await expect(settingsButton).toHaveAttribute("aria-expanded", "false");
    await expect(settings).toHaveCount(0);
    for (const name of ["Auto Depth", "Viewer help", "Model Info"]) {
      await expect(
        frame.getByRole("button", { name, exact: true }),
      ).toBeEnabled();
    }
    await settingsButton.click();
    await expect(settings).toBeVisible();
    await openSettingsGroup(settings, "Camera");
    await expect(
      settings.getByRole("button", { name: "Zoom in" }),
    ).toBeEnabled();
    await expect(
      settings.getByRole("button", { name: "Zoom out" }),
    ).toBeEnabled();
    const projection = settings.getByLabel("Camera projection", {
      exact: true,
    });
    await projection.selectOption("orthographic");
    if (model!.preview)
      await expect(frame.locator("canvas")).toHaveAttribute(
        "data-projection",
        "orthographic",
      );
    await settings
      .getByRole("button", { name: "Close settings" })
      .press("Escape");
    await expect(settingsButton).toBeFocused();
    await expect(settings).toHaveCount(0);
    // A fallback in a child document must expand its parent host as well.
    await frame.locator(".model-workspace").evaluate(() =>
      Object.defineProperty(Element.prototype, "requestFullscreen", {
        configurable: true,
        value: undefined,
      }),
    );
    await frame
      .getByRole("button", { name: "Fullscreen", exact: true })
      .click();
    await expect(page.locator(".gallery-model-expanded")).toHaveCSS(
      "position",
      "fixed",
    );
    await expect(frame.locator(".model-expanded")).toBeVisible();
    expect(
      await page
        .locator(".exhibit-intro")
        .evaluate((node) => !!node.closest("[inert]")),
    ).toBe(true);
    await frame
      .getByRole("button", { name: "Exit expanded view", exact: true })
      .click();
    // Full-resolution software WebGL can block a resize/host-message round trip
    // beyond five seconds; the retained trace shows the correct collapsed view.
    await expect(page.locator(".gallery-model-expanded")).toHaveCount(0, {
      timeout: 15_000,
    });
    await page
      .getByRole("button", { name: "Show lateral view", exact: true })
      .click();
    await expect(page.locator(".gallery-model-stage iframe")).toHaveCount(0);
    await expect(page.locator(".gallery-stage")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const photoHeight = (await page.locator(".gallery-stage").boundingBox())!
      .height;
    await page.getByRole("link", { name: /Show 3D model/ }).click();
    await expect(frame.locator("[data-model-phase]")).toHaveAttribute(
      "data-model-phase",
      "ready",
      { timeout: 60_000 },
    );
    const mobileStage = frame.locator(".model-stage");
    await expect
      .poll(async () =>
        Math.abs((await mobileStage.boundingBox())!.height - (photoHeight - 2)),
      )
      .toBeLessThan(1);
    const toolbar = frame.getByRole("group", { name: "3D viewer controls" });
    const toolbarButtons = await toolbar.getByRole("button").all();
    expect(toolbarButtons).toHaveLength(7);
    const buttonRows = await Promise.all(
      toolbarButtons.map(async (button) => (await button.boundingBox())!.y),
    );
    expect(new Set(buttonRows).size).toBe(1);
    await frame
      .getByRole("button", { name: "Reset view", exact: true })
      .click();
    await settingsButton.click();
    await expect
      .poll(async () =>
        Math.abs((await mobileStage.boundingBox())!.height - (photoHeight - 2)),
      )
      .toBeLessThan(1);
    expect((await settings.boundingBox())!.y).toBeGreaterThan(
      (await toolbar.boundingBox())!.y,
    );
    // Narrow settings select one group at a time from a single row of tabs.
    const groupTabs = await settings.getByRole("tab").all();
    expect(groupTabs.length).toBeGreaterThanOrEqual(5);
    const tabRows = await Promise.all(
      groupTabs.map(async (tab) => (await tab.boundingBox())!.y),
    );
    expect(new Set(tabRows).size).toBe(1);
    const displayTab = settings.getByRole("tab", { name: "Display" });
    await displayTab.click();
    await expect(displayTab).toHaveAttribute("aria-selected", "true");
    const resolution = settings.getByRole("slider", { name: "Resolution" });
    await resolution.scrollIntoViewIfNeeded();
    await expect(resolution).toBeInViewport();
    await settings.getByRole("button", { name: "Close settings" }).click();
    if (model!.preview)
      await expect
        .poll(async () =>
          Number(await frame.locator("canvas").getAttribute("data-bounds-max")),
        )
        .toBeLessThan(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await frame.locator(".model-workspace").evaluate(() =>
      Object.defineProperty(Element.prototype, "requestFullscreen", {
        configurable: true,
        value: undefined,
      }),
    );
    await frame
      .getByRole("button", { name: "Fullscreen", exact: true })
      .click();
    await expect(page.locator(".gallery-model-expanded")).toHaveCSS(
      "height",
      "844px",
    );
    if (model!.preview)
      await expect
        .poll(async () =>
          Number(await frame.locator("canvas").getAttribute("data-bounds-max")),
        )
        .toBeLessThan(1);
    await frame
      .getByRole("button", { name: "Exit expanded view", exact: true })
      .click();
    const entering = page.waitForResponse(
      (result) =>
        result.request().isNavigationRequest() &&
        new URL(result.url()).pathname === href,
    );
    await detailedViewer.click();
    expect((await entering).headers()["content-security-policy"]).toContain(
      "wasm-unsafe-eval",
    );
    await expect(page).toHaveURL(href);
    await expect(
      page.getByRole("button", { name: /Load 3D model/ }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("preserves the selected point through off-centre orbit, scroll and touch", async ({
    browser,
    browserName,
    baseURL,
  }) => {
    test.skip(
      !model?.preview || browserName !== "chromium",
      "Uses local camera diagnostics and Chromium touch input.",
    );
    const context = await browser.newContext({
      baseURL,
      hasTouch: true,
      viewport: { width: 1100, height: 850 },
    });
    try {
      const page = await context.newPage();
      await page.goto(href);
      await page.getByRole("button", { name: /Load 3D model/ }).click();
      const canvas = page.locator("canvas");
      await expect(canvas).toHaveAttribute("data-spatial-index", "bvh", {
        timeout: 60_000,
      });
      await expect(canvas).toHaveAttribute("data-camera-pose", /.+/);
      const autoDepth = page.getByRole("button", { name: "Auto Depth" });
      await expect(autoDepth).toHaveAttribute("aria-pressed", "false");
      await expect(canvas).toHaveAttribute("data-navigation-mode", "orbit");
      const pose = () => canvas.getAttribute("data-camera-pose");
      const fittedPose = await pose();
      await autoDepth.click();
      await expect(autoDepth).toHaveAttribute("aria-pressed", "true");
      await expect(canvas).toHaveAttribute(
        "data-navigation-mode",
        "auto-depth",
      );
      expect(await pose()).toBe(fittedPose);
      await canvas.scrollIntoViewIfNeeded();
      const bounds = (await canvas.boundingBox())!;
      const x = Math.round(bounds.x + bounds.width / 2);
      const y = Math.round(bounds.y + bounds.height / 2);
      const shift = Math.round(bounds.width * 0.13);
      const detail = x - shift;
      await page.mouse.move(x, y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(detail, y);
      await page.mouse.up({ button: "right" });

      const beforeDrag = await pose();
      await page.mouse.move(detail, y);
      await page.mouse.down();
      expect(await pose()).toBe(beforeDrag);
      await page.mouse.move(detail + 32, y + 13);
      await page.mouse.up();
      await expect.poll(pose).not.toBe(beforeDrag);
      await expect(canvas).toHaveAttribute("data-pick-kind", "surface");
      const pivot = await canvas.getAttribute("data-pivot-world");
      const screen = async () =>
        (await canvas.getAttribute("data-pivot-screen"))!
          .split(",")
          .map(Number);
      const expectedX = (2 * (detail - bounds.x)) / bounds.width - 1;
      const expectedY = 1 - (2 * (y - bounds.y)) / bounds.height;
      expect((await screen())[0]).toBeCloseTo(expectedX, 2);
      expect((await screen())[1]).toBeCloseTo(expectedY, 2);

      const background = Math.round(bounds.x + bounds.width * 0.85);
      await page.mouse.move(background, y);
      await page.mouse.down();
      await page.mouse.move(background + 16, y);
      await page.mouse.up();
      await expect(canvas).toHaveAttribute("data-pick-kind", "background");
      expect(await canvas.getAttribute("data-pivot-world")).toBe(pivot);
      const distance = async () =>
        Number(await canvas.getAttribute("data-camera-distance"));
      const beforeZoom = await distance();
      await page.mouse.move(detail, y);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, -100);
      await page.keyboard.up("Control");
      await expect.poll(distance).toBeLessThan(beforeZoom);
      expect((await screen())[0]).toBeCloseTo(expectedX, 2);
      expect((await screen())[1]).toBeCloseTo(expectedY, 2);

      await page
        .getByRole("button", { name: "Reset view", exact: true })
        .click();
      await page.setViewportSize({ width: 390, height: 844 });
      await canvas.scrollIntoViewIfNeeded();
      const mobile = (await canvas.boundingBox())!;
      const cx = Math.round(mobile.x + mobile.width / 2);
      const cy = Math.round(mobile.y + mobile.height / 2);
      const client = await context.newCDPSession(page);
      const touch = (
        type: "touchStart" | "touchMove" | "touchEnd",
        points: { x: number; y: number; id: number }[],
      ) =>
        client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      const mobilePose = await pose();
      await touch("touchStart", [{ x: cx, y: cy, id: 1 }]);
      expect(await pose()).toBe(mobilePose);
      await touch("touchMove", [{ x: cx + 18, y: cy + 8, id: 1 }]);
      await touch("touchEnd", []);
      await expect.poll(pose).not.toBe(mobilePose);
      await expect(canvas).toHaveAttribute("data-pick-kind", "surface");

      const pinchStart = [
        { x: cx - 28, y: cy, id: 1 },
        { x: cx + 28, y: cy, id: 2 },
      ];
      await touch("touchStart", pinchStart);
      const beforePinch = await distance();
      await touch("touchMove", [
        { x: cx - 48, y: cy + 10, id: 1 },
        { x: cx + 48, y: cy + 10, id: 2 },
      ]);
      await touch("touchEnd", []);
      await expect.poll(distance).toBeLessThan(beforePinch);
      expect((await screen())[1]).toBeCloseTo(
        1 - (2 * (cy + 10 - mobile.y)) / mobile.height,
        2,
      );
      const closeUp = await pose();
      await autoDepth.click();
      await expect(canvas).toHaveAttribute("data-navigation-mode", "orbit");
      expect(await pose()).toBe(closeUp);
    } finally {
      await context.close();
    }
  });

  test("recovers from a failed download and retains photographs after context loss", async ({
    page,
  }) => {
    await page.route(model!.assetUrl, (route) => route.abort());
    await page.goto(href);
    await page.getByRole("button", { name: /Load 3D model/ }).click();
    await expect(
      page.getByRole("button", { name: "Try again", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByAltText(/Rendered preview/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Back to specimen/ }),
    ).toBeVisible();
    await page.unroute(model!.assetUrl);
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.locator("[data-model-phase]")).toHaveAttribute(
      "data-model-phase",
      "ready",
      { timeout: 60_000 },
    );
    await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      canvas
        .getContext("webgl2")!
        .getExtension("WEBGL_lose_context")!
        .loseContext();
    });
    await expect(page.getByAltText(/Rendered preview/)).toBeVisible();
    await expect(
      page.getByText(/Graphics context was interrupted/),
    ).toBeVisible();
  });

  test("mobile controls reflow and honor reduced motion", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(href);
    await page.getByRole("button", { name: /Load 3D model/ }).click();
    await expect(page.locator("[data-model-phase]")).toHaveAttribute(
      "data-model-phase",
      "ready",
      { timeout: 60_000 },
    );
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await openSettingsGroup(page, "Display");
    await expect(
      page.getByLabel("Rotate automatically", { exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "About automatic rotation" })
      .click();
    await expect(page.getByText(/respect your reduced-motion/)).toBeVisible();
    await page.keyboard.press("Escape");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => {
      Object.defineProperty(Element.prototype, "requestFullscreen", {
        configurable: true,
        value: undefined,
      });
    });
    await page.getByRole("button", { name: "Fullscreen", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: /expanded viewer/ }),
    ).toBeVisible();
    await expect(page.locator(".model-expanded")).toHaveCSS(
      "position",
      "fixed",
    );
    await expect(
      page.getByRole("complementary", { name: "Model settings", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: /expanded viewer/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Fullscreen", exact: true }),
    ).toBeFocused();
  });

  test("unsupported WebGL retains a useful photographic fallback", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        ...args
      ) {
        if (args[0] === "webgl2") return null;
        return getContext.apply(this, args as Parameters<typeof getContext>);
      } as typeof getContext;
    });
    await page.goto(href);
    await page.getByRole("button", { name: /Load 3D model/ }).click();
    await expect(page.getByAltText(/Rendered preview/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Try again", exact: true }),
    ).toBeVisible();
  });

  test("server HTML remains useful without JavaScript", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      baseURL,
    });
    const page = await context.newPage();
    await page.goto(href);
    await expect(
      page.getByRole("heading", { name: "European hare", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/Enable JavaScript for interactive 3D/),
    ).toBeVisible();
    await expect(
      page.getByRole("link", {
        name: /View photographs and recorded measurements/,
      }),
    ).toBeVisible();
    await context.close();
  });
});
