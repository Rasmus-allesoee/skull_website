import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

import type { ModelRecord } from "../../src/domain/models/model";

const models = JSON.parse(
  readFileSync(path.join(process.cwd(), ".generated/models-v1.json"), "utf8"),
) as ModelRecord[];
const model = models.find((m) => m.specimenId === "SPEC-0007");
const href = "/species/european-hare/specimens/SPEC-0007/3d";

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
    await page.goto("/species/european-hare/specimens/SPEC-0007");
    const navigation = page.waitForResponse(
      (response) =>
        response.request().isNavigationRequest() &&
        new URL(response.url()).pathname === href,
    );
    await page.getByRole("link", { name: /Explore in 3D/ }).click();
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
      await page.getByRole("button", { name: "Zoom in", exact: true }).click();
      await expect
        .poll(async () =>
          Number(await canvas.getAttribute("data-camera-distance")),
        )
        .toBeLessThan(before);
      await page
        .getByRole("button", { name: "Reset view", exact: true })
        .click();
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
    await page.getByRole("button", { name: "Texture on", exact: true }).click();
    await expect(
      page.getByLabel("Surface display", { exact: true }),
    ).toHaveValue("surface");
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
    await page.getByText("Lighting", { exact: true }).click();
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
    await page.getByText("Effects", { exact: true }).click();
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
    await page.getByText("Display", { exact: true }).click();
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
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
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
    await page.getByText("Lighting", { exact: true }).click();
    await page.getByText("Effects", { exact: true }).click();
    await page.getByText("Display", { exact: true }).click();
    await page
      .getByLabel("Anatomical view", { exact: true })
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

  test("recovers from a failed download and retains photographs after context loss", async ({
    page,
  }) => {
    await page.route(model!.assetUrl, (route) => route.abort());
    await page.goto(href);
    await page.getByRole("button", { name: /Load 3D model/ }).click();
    await expect(
      page.getByRole("button", { name: "Try again", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByAltText(/Preview photograph/)).toBeVisible();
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
    await expect(page.getByAltText(/Preview photograph/)).toBeVisible();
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
    await page.getByText("Display", { exact: true }).click();
    await expect(
      page.getByLabel("Rotate automatically", { exact: true }),
    ).toBeDisabled();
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
    await expect(page.getByAltText(/Preview photograph/)).toBeVisible();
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
