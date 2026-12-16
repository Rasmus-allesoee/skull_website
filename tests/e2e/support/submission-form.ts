import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * Shared steps for the submission form's journeys (package and hosted
 * mode). `photos` are the synthetic files from `submission-photos.ts`.
 */

/** Activates a control from the keyboard, as a person without a mouse would. */
export async function press(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  key = "Enter",
) {
  await locator.focus();
  await page.keyboard.press(key);
}

export async function goToStep(page: Page, name: string | RegExp) {
  await page
    .getByRole("navigation", { name: "Submission steps" })
    .getByRole("button", { name })
    .click();
}

export async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .include(".submission-page")
    .analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

export async function fillValidSubmission(
  page: Page,
  photos: Record<string, string>,
  { keyboard = false } = {},
) {
  const act = (locator: ReturnType<Page["locator"]>, key?: string) =>
    keyboard ? press(page, locator, key) : locator.click();

  // 1. The animal, from the collection: works offline, no name service.
  await page
    .getByLabel("Search by common, scientific or Danish name")
    .fill("red fox");
  await act(page.getByRole("button", { name: /^Red fox/ }));
  await expect(page.getByText("In the collection ·")).toBeVisible();
  await act(page.getByRole("radio", { name: /^Probably/ }), "Space");
  await expectNoAxeViolations(page);
  await act(page.getByRole("button", { name: "Next" }));

  // 2. Photos.
  await expect(
    page.getByRole("heading", { level: 2, name: "Photos" }),
  ).toBeFocused();
  await page
    .getByLabel("Choose photo for the lateral (side) view")
    .setInputFiles(photos["lateral.png"]!);
  await page
    .getByLabel("Choose photo for the dorsal (top) view")
    .setInputFiles(photos["dorsal.png"]!);
  await expect(page.getByText("Passed the checks")).toHaveCount(2, {
    timeout: 30_000,
  });
  await act(page.getByRole("radio", { name: "← To the left" }), "Space");
  await expectNoAxeViolations(page);
  await act(page.getByRole("button", { name: "Next" }));

  // 3. Measurements.
  await page.getByLabel(/^Maximum skull length/).fill("142,5");
  await page.getByLabel(/^Prepared skull mass/).fill("68");
  await page.getByLabel(/^Prepared skull mass/).blur();
  await expectNoAxeViolations(page);
  await act(page.getByRole("button", { name: "Next" }));

  // 4. Condition and biology.
  await act(page.getByRole("radio", { name: /^2 · Good/ }), "Space");
  await act(page.getByRole("radio", { name: /^Adult/ }), "Space");
  await expectNoAxeViolations(page);
  await act(page.getByRole("button", { name: "Next" }));

  // 5. Where, when and how.
  await page.getByLabel(/^Country where it was found/).selectOption("DK");
  await page.getByLabel(/^Place name/).fill("Rømø, west beach");
  await page
    .getByLabel("Type or paste coordinates (latitude, longitude)")
    .fill("55.1301, 8.4865");
  await act(page.getByRole("button", { name: "Use coordinates" }));
  await expect(page.getByText("Pin: 55.1301, 8.4865")).toBeVisible();
  // A placed pin starts at about 1 km on the precision slider.
  await expect(
    page.getByRole("slider", { name: "How precise is the pin?" }),
  ).toHaveAttribute("aria-valuetext", "About 1 km");
  await page.getByLabel("Year").first().fill("2025");
  await act(page.getByRole("radio", { name: "Washed up on a beach" }), "Space");
  await expectNoAxeViolations(page);
  await act(page.getByRole("button", { name: "Next" }));

  // 6. Cleaning (skipped), 7. Credit and rights.
  await act(page.getByRole("button", { name: "Next" }));
  await page.getByLabel(/^Your public credit name/).fill("Test Contributor");
  for (const consent of [
    "The photos are mine, or I have permission to use them",
    "I grant the licence in the contributor terms",
    "I legally own or hold the specimen",
    "The specimen is not human",
    "I have read the privacy notice",
  ]) {
    await act(
      page.getByRole("checkbox", { name: new RegExp(`^${consent}`) }),
      "Space",
    );
  }
  await expectNoAxeViolations(page);
  await act(page.getByRole("button", { name: "Review", exact: true }));
}
