import { readFileSync, writeFileSync } from "node:fs";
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

test("the contribution page reflects server availability", async ({ page }) => {
  await page.goto("/contribute");
  await expect(page.locator(".intake-note")).toContainText(
    "Public submissions are open.",
  );
  await page.route("**/api/submissions/intake", (route) =>
    route.fulfill({ json: { access: "owner" } }),
  );
  await page.reload();
  await expect(page.locator(".intake-note")).toContainText(
    "Public submissions are paused.",
  );
  await page.route("**/api/submissions/intake", (route) => route.abort());
  await page.reload();
  await expect(page.locator(".intake-note")).toContainText("Prepare a draft");
});

let photos: Record<string, string>;

test.beforeAll(async () => {
  photos = await writeSyntheticPhotos({
    "lateral.png": syntheticCutout(11),
    "dorsal.png": syntheticCutout(13),
  });
});

test("a hosted submission confirms the email, uploads its photos, links to its status, and can be revised and withdrawn", async ({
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
  const email = `tester-${crypto.randomUUID()}@example.org`;
  await page.getByLabel(/^Email \(private\)/).fill(email);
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
    `Confirmed: ${email}`,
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
    contact: { email },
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

  const statusUrl = page.url();

  // The curator asks for changes (the review workflow's move, made here on
  // the local store), and the status page offers the revision.
  const statusFile = path.join(root, "status.json");
  const stored = JSON.parse(readFileSync(statusFile, "utf8"));
  writeFileSync(
    statusFile,
    JSON.stringify({
      ...stored,
      state: "changes_requested",
      message: "Please give the photographer's full name.",
      history: [
        ...stored.history,
        {
          event: "request_changes",
          from: "in_review",
          to: "changes_requested",
          at: new Date().toISOString(),
        },
      ],
    }),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 2, name: `${id}: Changes requested` }),
  ).toBeVisible();
  await expect(page.locator(".submission-status-message")).toHaveText(
    "Please give the photographer's full name.",
  );
  await expectNoAxeViolations(page);
  await page.getByRole("link", { name: "Revise the submission" }).click();

  // The form opens the same draft on Review, with the message, and keeps
  // the token out of the address bar.
  await expect(page.locator(".revision-banner")).toContainText(
    `Changes requested for ${id}.`,
  );
  await expect(page.locator(".revision-banner blockquote")).toHaveText(
    "Please give the photographer's full name.",
  );
  expect(new URL(page.url()).hash).toBe("");
  await expect(
    page.getByRole("heading", { level: 3, name: "Send the changes" }),
  ).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Send the changes" }).click();
  await expect(page.getByRole("heading", { name: "Sent" })).toBeVisible({
    timeout: 30_000,
  });

  // Revision 2 is stored; the unchanged photos were not uploaded again.
  const revised = JSON.parse(
    readFileSync(path.join(root, "r2", "submission.json"), "utf8"),
  );
  expect(revised).toMatchObject({ submission_id: id, revision: 2 });
  expect(revised.answers.photos.lateral.file).toBe(
    `submissions/${id}/r1/photos/lateral.png`,
  );
  expect(JSON.parse(readFileSync(statusFile, "utf8"))).toMatchObject({
    state: "processing",
    revision: 2,
    message: null,
  });

  // Withdrawing asks first, then the status says so.
  await page.goto(statusUrl);
  await expect(
    page.getByRole("heading", { level: 2, name: `${id}: Checking` }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Withdraw this submission" }).click();
  await expect(page.getByRole("button", { name: "Withdraw" })).toBeFocused();
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(
    page.getByRole("button", { name: "Withdraw this submission" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Withdraw this submission" }).click();
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: `${id}: Withdrawn` }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Withdraw this submission" }),
  ).toHaveCount(0);
  expect(JSON.parse(readFileSync(statusFile, "utf8"))).toMatchObject({
    state: "withdrawn",
  });
  await expectNoAxeViolations(page);

  // A damaged link says so without revealing anything.
  await page.goto("/contribute/status#v1.k1.nonsense.x");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "This status link is not valid.",
  );
});

test("a visitor can propose a factual correction without resubmitting the skull", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.route("https://challenges.cloudflare.com/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: turnstileStandIn }),
  );
  await page.goto("/species/domestic-cat/specimens/SPEC-0003");
  const link = page.getByRole("link", { name: "Suggest a correction" });
  await expect(link).toHaveAttribute(
    "href",
    "/contribute/submit#correct=SPEC-0003",
  );
  await link.click();
  await expect(page.locator(".correction-banner")).toContainText("SPEC-0003");
  await page
    .getByLabel(/^Reason for the correction/)
    .fill("Place name verified against the field notes.");
  await expectNoAxeViolations(page);
  await page
    .locator(".correction-sections")
    .getByRole("button", { name: /Origin/ })
    .click();
  await expect(page.getByLabel(/^Place name/)).toHaveValue("Esbjerg, Denmark");
  await page.getByLabel(/^Place name/).fill("Esbjerg");
  await page.getByRole("button", { name: "All drafts" }).click();
  await page.getByRole("button", { name: /Continue.*Correction/ }).click();
  await expect(page.getByLabel(/^Place name/)).toHaveValue("Esbjerg");
  await goToStep(page, /Contact and terms/);
  await expect(page.getByLabel(/^Your public credit name/)).toHaveCount(0);
  await expect(page.locator(".consent-row")).toHaveCount(2);
  for (const check of await page.locator(".consent-row input").all())
    await check.check();
  await page
    .getByLabel(/^Email \(private\)/)
    .fill(`correct-${crypto.randomUUID()}@example.org`);
  await page.getByRole("button", { name: "Send code" }).click();
  await page
    .getByLabel(/^Code sent to/)
    .fill((await page.getByTestId("shown-code").textContent())!);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.locator(".email-verified")).toBeVisible();
  await goToStep(page, /Review and send/);
  await expect(page.locator(".correction-changes del")).toHaveText(
    "Esbjerg, Denmark",
  );
  await expect(page.locator(".correction-changes strong")).toHaveText(
    "Esbjerg",
  );
  for (const check of await page
    .locator(".review-warnings input[type=checkbox]")
    .all())
    await check.check();
  await expectNoAxeViolations(page);
  // Lose the first response after the server has actually saved the correction.
  const finishes: string[] = [];
  await page.route("**/api/submissions/finish", async (route) => {
    finishes.push(route.request().postDataJSON().payload.submission_id);
    if (finishes.length === 1) {
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort("connectionreset");
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Send the correction" }).click();
  await expect(page.getByRole("heading", { name: "Sent" })).toBeVisible();
  const id = await page.locator(".package-saved strong").first().innerText();
  expect(finishes).toEqual([id, id]);
  const payload = JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        ".staging",
        "intake-local",
        "submissions",
        id,
        "r1",
        "submission.json",
      ),
      "utf8",
    ),
  );
  expect(payload.answers.correction.specimen_id).toBe("SPEC-0003");
  expect(payload.answers.photos).toBeUndefined();
  expect(payload.answers.credit).toBeUndefined();
  expect(payload.answers.location.place_name).toBe("Esbjerg");
});
