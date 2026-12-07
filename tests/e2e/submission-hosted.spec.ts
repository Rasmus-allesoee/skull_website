import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

import {
  expectNoAxeViolations,
  fillValidSubmission,
  goToStep,
} from "./support/submission-form";
import {
  syntheticCutout,
  writeSyntheticPhotos,
} from "./support/submission-photos";

/**
 * The submission form with hosted intake open (submission plan, Gate 5),
 * against a second local server: the store is the ignored local stand-in,
 * the code is shown on the page, and Cloudflare's script is replaced by a
 * stand-in that passes at once, as Cloudflare's test keys do.
 */

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3000);
const hostedPort = Number(process.env.PLAYWRIGHT_HOSTED_PORT ?? port + 100);
test.use({ baseURL: `http://127.0.0.1:${hostedPort}` });

const turnstileStandIn = `window.turnstile = {
  render(element, options) {
    element.textContent = "Bot check (test stand-in)";
    setTimeout(() => options.callback("XXXX.DUMMY.TOKEN.XXXX"), 20);
    return String(Math.random());
  },
  reset() {},
  remove() {},
};`;

let photos: Record<string, string>;

test.beforeAll(async () => {
  photos = await writeSyntheticPhotos({
    "lateral.png": syntheticCutout(11),
    "dorsal.png": syntheticCutout(13),
  });
});

test("a hosted submission confirms the email, uploads its photos and links to its status", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("https://challenges.cloudflare.com/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: turnstileStandIn,
    }),
  );
  await page.goto("/contribute/submit");
  await page.getByRole("button", { name: "Start a submission" }).click();
  await fillValidSubmission(page, photos);

  // Review sends instead of saving, and waits for a confirmed address.
  await expect(
    page.getByRole("heading", { level: 2, name: "Review and send" }),
  ).toBeVisible();
  await expect(
    page.getByText("Confirm your email address in step 7 first."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send the submission" }),
  ).toBeDisabled();

  // Step 7: the code, shown on the page outside production (Q7).
  await goToStep(page, /Credit and rights/);
  await page.getByLabel(/^Email \(private\)/).fill("tester@example.org");
  await page.getByRole("button", { name: "Send code" }).click();
  const code = (await page.getByTestId("shown-code").textContent())!;
  await page
    .getByLabel(/^Code sent to/)
    .fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("That code is not right.")).toBeVisible();
  await page.getByLabel(/^Code sent to/).fill(code);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.locator(".email-verified")).toContainText(
    "Confirmed: tester@example.org",
  );
  await expectNoAxeViolations(page);

  await goToStep(page, /Review and send/);
  await page.getByRole("button", { name: "Send the submission" }).click();
  await expect(page.getByRole("heading", { name: "Sent" })).toBeVisible({
    timeout: 30_000,
  });
  const id = (await page
    .locator(".package-saved strong")
    .first()
    .textContent())!;
  expect(id).toMatch(/^SUB-[0-9A-Z]{10}$/);
  await expectNoAxeViolations(page);

  // Stored with its contact data and photos, waiting for processing.
  const root = path.join(
    process.cwd(),
    ".staging",
    "intake-local",
    "submissions",
    id,
  );
  const payload = JSON.parse(
    readFileSync(path.join(root, "r1", "submission.json"), "utf8"),
  );
  expect(payload).toMatchObject({
    submission_id: id,
    revision: 1,
    mode: "hosted",
    contact: { email: "tester@example.org" },
  });
  for (const view of ["lateral", "dorsal"] as const) {
    const photo = payload.answers.photos[view];
    expect(photo.file).toBe(`submissions/${id}/r1/photos/${view}.png`);
    expect(
      readFileSync(path.join(root, "r1", "photos", `${view}.png`)).length,
    ).toBe(photo.bytes);
  }
  expect(
    JSON.parse(readFileSync(path.join(root, "status.json"), "utf8")),
  ).toMatchObject({ state: "received", record_source: "community" });

  // The status link carries its token in the fragment.
  const link = page.getByRole("link", { name: "Follow its progress" });
  expect(await link.getAttribute("href")).toMatch(
    /\/contribute\/status#v1\.k1\./,
  );
  await link.click();
  await expect(
    page.getByRole("heading", { level: 2, name: `${id}: Received` }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  // A damaged link says so without revealing anything.
  await page.goto("/contribute/status#v1.k1.nonsense.x");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "This status link is not valid.",
  );
});
