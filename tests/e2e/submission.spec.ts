import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { unzipSync } from "fflate";

import {
  syntheticCutout,
  syntheticOnCloth,
  writeSyntheticPhotos,
} from "./support/submission-photos";

/**
 * The submission form in package mode (submission plan, Gate 3). Name
 * services are stubbed with recorded responses, so the journeys are
 * deterministic and send nothing to iNaturalist or GBIF.
 */

let photos: Record<string, string>;

test.beforeAll(async () => {
  photos = await writeSyntheticPhotos({
    "lateral.png": syntheticCutout(1),
    "oblique.png": syntheticCutout(2),
    "dorsal.png": syntheticCutout(3),
    "edge.png": syntheticCutout(4, { touchEdge: true }),
    "small.png": syntheticCutout(5, { width: 900, height: 600 }),
    "cloth.jpg": syntheticOnCloth(6),
    "cloth-edge.jpg": syntheticOnCloth(7, { touchEdge: true }),
  });
});

test("photos with a background are checked before Submit", async ({ page }) => {
  // The real checking model loads once and runs on two photos.
  test.setTimeout(120_000);
  await startSubmission(page);
  await page.getByRole("button", { name: "Next" }).click();

  // The checking model outlines the skull, so every photo check runs here.
  await page
    .getByLabel("Choose photo for the dorsal (top) view")
    .setInputFiles(photos["cloth.jpg"]!);
  await expect(page.getByText("Passed the checks")).toHaveCount(1, {
    timeout: 60_000,
  });
  const preview = page.getByRole("button", {
    name: "Preview cut-out of the dorsal (top) photo",
  });
  await preview.click();
  await expect(preview).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("img", {
      name: "Rough preview of the automatic cut-out of the dorsal (top) photo",
    }),
  ).toBeVisible();

  // Something reaching the frame is reported before Submit.
  await page
    .getByLabel("Choose photo for the lateral (side) view")
    .setInputFiles(photos["cloth-edge.jpg"]!);
  await expect(
    page.getByText(/Something touches the edge of the lateral photo/),
  ).toBeVisible({ timeout: 60_000 });
  expect(
    (await new AxeBuilder({ page }).include("main").analyze()).violations,
  ).toEqual([]);
});

const lynxAutocomplete = {
  total_results: 1,
  results: [
    {
      id: 41976,
      name: "Lynx lynx",
      rank: "species",
      iconic_taxon_name: "Mammalia",
      preferred_common_name: "Los",
      english_common_name: "Eurasian Lynx",
      matched_term: "Eurasian Lynx",
      default_photo: null,
    },
  ],
};

const lynxMatch = {
  usage: {
    key: "2435240",
    name: "Lynx lynx (Linnaeus, 1758)",
    canonicalName: "Lynx lynx",
    rank: "SPECIES",
    status: "ACCEPTED",
  },
  classification: [
    { key: "1", name: "Animalia", rank: "KINGDOM" },
    { key: "44", name: "Chordata", rank: "PHYLUM" },
    { key: "359", name: "Mammalia", rank: "CLASS" },
    { key: "732", name: "Carnivora", rank: "ORDER" },
    { key: "9703", name: "Felidae", rank: "FAMILY" },
    { key: "2435239", name: "Lynx", rank: "GENUS" },
    { key: "2435240", name: "Lynx lynx", rank: "SPECIES" },
  ],
  diagnostics: { matchType: "EXACT", confidence: 99 },
  additionalStatus: [{ datasetAlias: "IUCN", statusCode: "LC" }],
};

async function stubNameServices(page: Page) {
  await page.route("https://api.inaturalist.org/**", (route) =>
    route.fulfill({ json: lynxAutocomplete }),
  );
  await page.route("https://api.gbif.org/**", (route) =>
    route.fulfill({ json: lynxMatch }),
  );
}

async function startSubmission(page: Page) {
  await stubNameServices(page);
  await page.goto("/contribute/submit");
  await page.getByRole("button", { name: "Start a submission" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "What animal is it?" }),
  ).toBeFocused();
}

/** Activates a control from the keyboard, as a person without a mouse would. */
async function press(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  key = "Enter",
) {
  await locator.focus();
  await page.keyboard.press(key);
}

async function goToStep(page: Page, name: string | RegExp) {
  await page
    .getByRole("navigation", { name: "Submission steps" })
    .getByRole("button", { name })
    .click();
}

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .include(".submission-page")
    .analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

async function fillValidSubmission(page: Page, { keyboard = false } = {}) {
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
  await act(page.getByRole("radio", { name: "About 1 km" }), "Space");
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

test("a keyboard-only submission saves a package that ingest accepts", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startSubmission(page);
  await fillValidSubmission(page, { keyboard: true });

  await expect(
    page.getByRole("heading", { level: 2, name: "Review and save" }),
  ).toBeVisible();
  await expect(page.getByText(/things? need fixing/)).toHaveCount(0);
  await expect(page.getByText("Record completeness:")).toContainText("Good");
  await expectNoAxeViolations(page);

  const download = page.waitForEvent("download");
  await press(page, page.getByRole("button", { name: "Save the package" }));
  const file = testInfo.outputPath("package.zip");
  await (await download).saveAs(file);
  await expect(page.getByText(/^Saved SUB-/)).toBeVisible();

  const entries = unzipSync(new Uint8Array(readFileSync(file)));
  const payload = JSON.parse(
    new TextDecoder().decode(entries["submission.json"]),
  );
  expect(payload).toMatchObject({
    schema_version: 1,
    mode: "package",
    terms_version: "contributor-terms-v1",
    answers: {
      identification: { confidence: "medium" },
      measurements: {
        values: {
          skull_length_mm: { value: 142.5, method: "calipers" },
          skull_mass_g: { value: 68, method: "calipers" },
        },
      },
      location: {
        country: "DK",
        point: { latitude: 55.1301, longitude: 8.4865, precision: "1km" },
        date_found: "2025",
        acquisition_source: "beach_washup",
      },
    },
  });
  expect(payload.answers.photos.lateral).toMatchObject({
    file: "photos/lateral.png",
    media_type: "image/png",
    has_alpha: true,
    orientation: "left",
    quality: { version: 1, mask: "alpha" },
  });
  expect(Object.keys(entries).sort()).toEqual([
    "photos/dorsal.png",
    "photos/lateral.png",
    "submission.json",
  ]);
  expect(JSON.stringify(payload)).not.toContain("@");

  // The same package through the package-mode ingest command.
  const output = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/submissions/ingest.ts",
      file,
      "--dry-run",
      "--source",
      "collection",
    ],
    { encoding: "utf8" },
  );
  expect(output).toContain("Dry run: nothing was written.");
  expect(output).toMatch(/write content\/specimens\/SPEC-\d{4}\.json/);
});

test("a draft is saved in the browser and restored with its photos", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await startSubmission(page);
  await page
    .getByLabel("Search by common, scientific or Danish name")
    .fill("red fox");
  await page.getByRole("button", { name: /^Red fox/ }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page
    .getByLabel("Choose photo for the lateral (side) view")
    .setInputFiles(photos["lateral.png"]!);
  await expect(page.getByText("Passed the checks")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator(".save-state")).toHaveText("Saved in this browser");

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Continue where you left off" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Continue Red fox/ }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Photos" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Preview of the lateral (side) photo" }),
  ).toBeVisible();

  await goToStep(page, /What animal is it/);
  await expect(page.getByText("In the collection ·")).toBeVisible();
});

test("blocking problems lock saving and link to their answers", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startSubmission(page);
  await goToStep(page, /Review and save/);
  const summary = page.locator(".error-summary");
  await expect(summary).toBeFocused();
  for (const message of [
    'Answer "What animal is it?".',
    'Answer "How sure are you?".',
    "Add a lateral photo",
    'Answer "Condition".',
    'Answer "Country".',
    'Answer "Public credit name".',
    'Answer "The specimen is not human".',
  ]) {
    await expect(summary).toContainText(message);
  }
  await expect(
    page.getByRole("button", { name: "Save the package" }),
  ).toBeDisabled();

  // A summary link opens the step and focuses the answer.
  await summary.getByRole("link", { name: 'Answer "Country".' }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Where, when and how" }),
  ).toBeVisible();
  await expect(page.getByLabel(/^Country where it was found/)).toBeFocused();
});

test("rules block impossible answers where they happen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startSubmission(page);
  await fillValidSubmission(page);
  await expect(
    page.getByRole("button", { name: "Save the package" }),
  ).toBeEnabled();

  const cases: {
    step: RegExp;
    change: () => Promise<void>;
    message: RegExp;
    undo: () => Promise<void>;
  }[] = [
    {
      step: /Photos/,
      change: () =>
        page
          .getByLabel("Choose photo for the oblique view")
          .setInputFiles(photos["lateral.png"]!),
      message: /same as the lateral photo/,
      undo: () =>
        page.getByRole("button", { name: "Remove the oblique photo" }).click(),
    },
    {
      step: /Photos/,
      change: () =>
        page
          .getByLabel("Choose photo for the oblique view")
          .setInputFiles(photos["small.png"]!),
      message: /at least 1,600 pixels/,
      undo: () =>
        page.getByRole("button", { name: "Remove the oblique photo" }).click(),
    },
    {
      step: /Measurements/,
      change: () => page.getByLabel(/^Maximum skull length/).fill("142.555"),
      message: /at most 2 decimals/,
      undo: () => page.getByLabel(/^Maximum skull length/).fill("142.5"),
    },
    {
      step: /Measurements/,
      change: async () => {
        await page.getByText("More measurements", { exact: true }).click();
        await page.getByLabel(/^Animal body mass/).fill("40");
      },
      message: /cannot exceed animal body mass/,
      undo: () => page.getByLabel(/^Animal body mass/).fill(""),
    },
    {
      step: /Condition and biology/,
      change: () =>
        page
          .getByRole("group", { name: /Signs of disease/ })
          .getByRole("radio", { name: "Yes" })
          .check(),
      message: /describ/i,
      undo: () =>
        page
          .getByRole("group", { name: /Signs of disease/ })
          .getByRole("radio", { name: "No", exact: true })
          .check(),
    },
    {
      step: /Where, when and how/,
      change: () => page.getByLabel("Year").first().fill("2099"),
      message: /future/,
      undo: () => page.getByLabel("Year").first().fill("2025"),
    },
    {
      step: /Where, when and how/,
      change: () => page.getByLabel(/^Place name/).fill("x".repeat(121)),
      message: /the limit is 120/,
      undo: () => page.getByLabel(/^Place name/).fill("Rømø, west beach"),
    },
    {
      step: /Cleaning and preparation/,
      change: async () => {
        await page.getByRole("checkbox", { name: "Dish soap" }).check();
        await page.getByRole("checkbox", { name: "Not degreased" }).check();
      },
      message: /cannot be combined/,
      undo: async () => {
        await page.getByRole("checkbox", { name: "Dish soap" }).uncheck();
        await page.getByRole("checkbox", { name: "Not degreased" }).uncheck();
      },
    },
    {
      step: /Credit and rights/,
      change: () =>
        page
          .getByRole("checkbox", { name: "Someone else took the photos" })
          .check(),
      message: /photographer's name/,
      undo: () =>
        page
          .getByRole("checkbox", { name: "Someone else took the photos" })
          .uncheck(),
    },
  ];

  for (const testCase of cases) {
    await goToStep(page, testCase.step);
    await testCase.change();
    await goToStep(page, /Review and save/);
    await expect(page.locator(".error-summary")).toContainText(
      testCase.message,
    );
    await expect(
      page.getByRole("button", { name: "Save the package" }),
    ).toBeDisabled();
    await goToStep(page, testCase.step);
    await testCase.undo();
  }
  await goToStep(page, /Review and save/);
  await expect(page.locator(".error-summary")).toHaveCount(0);
});

test("a warning needs an acknowledgement, which travels with the package", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startSubmission(page);
  await fillValidSubmission(page);
  await goToStep(page, /Where, when and how/);
  await page.getByLabel("Year").first().fill("1850");
  await goToStep(page, /Review and save/);

  const save = page.getByRole("button", { name: "Save the package" });
  await expect(save).toBeDisabled();
  const warnings = page.getByRole("region", { name: "Please check" });
  await expect(warnings).toContainText("1900");
  await warnings
    .getByRole("checkbox", { name: "I've checked this, and it is right" })
    .check();
  await warnings
    .getByLabel("Note for the curator (optional)")
    .fill("Old museum label");
  await expect(save).toBeEnabled();

  const download = page.waitForEvent("download");
  await save.click();
  const file = testInfo.outputPath("package.zip");
  await (await download).saveAs(file);
  const payload = JSON.parse(
    new TextDecoder().decode(
      unzipSync(new Uint8Array(readFileSync(file)))["submission.json"],
    ),
  );
  expect(payload.acknowledgements).toEqual([
    {
      rule: "DATE-HISTORIC",
      field: "location.date_found",
      note: "Old museum label",
    },
  ]);
});

test("a new species is confirmed with GBIF and photo warnings show in the slot", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startSubmission(page);
  await page
    .getByLabel("Search by common, scientific or Danish name")
    .fill("eurasian lynx");
  // iNaturalist's "Eurasian Lynx", in the collection's sentence case.
  await page.getByRole("button", { name: /^Eurasian lynx/ }).click();
  await expect(page.getByText("New to the collection").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Use the genus Lynx/ }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Next" }).click();
  await page
    .getByLabel("Choose photo for the lateral (side) view")
    .setInputFiles(photos["edge.png"]!);
  await expect(
    page.getByText(/touches the edge of the lateral photo/),
  ).toBeVisible({
    timeout: 30_000,
  });

  // A file the form cannot use is refused with the rule's own words.
  await page
    .getByLabel("Choose photo for the dorsal (top) view")
    .setInputFiles({
      name: "animated.gif",
      mimeType: "image/gif",
      buffer: Buffer.from("GIF89a\u0001\u0000\u0001\u0000", "binary"),
    });
  await expect(
    page.getByText("The dorsal photo must be a JPEG, PNG or WebP image."),
  ).toBeVisible();
});

const alcidaeMatch = {
  usage: {
    key: "2469",
    name: "Alcidae Leach, 1820",
    canonicalName: "Alcidae",
    rank: "FAMILY",
    status: "ACCEPTED",
  },
  classification: [
    { key: "1", name: "Animalia", rank: "KINGDOM" },
    { key: "44", name: "Chordata", rank: "PHYLUM" },
    { key: "212", name: "Aves", rank: "CLASS" },
    { key: "7192402", name: "Charadriiformes", rank: "ORDER" },
    { key: "2469", name: "Alcidae", rank: "FAMILY" },
  ],
  diagnostics: { matchType: "EXACT", confidence: 99 },
  additionalStatus: [],
};

test("a bird identified to family, with swapped coordinates and months, saves a package that ingest accepts", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startSubmission(page);
  // Later routes win: GBIF now confirms the family.
  await page.route("https://api.gbif.org/**", (route) =>
    route.fulfill({ json: alcidaeMatch }),
  );

  // 1. A collection bird, broadened to its family in one click.
  await page
    .getByLabel("Search by common, scientific or Danish name")
    .fill("razorbill");
  await page.getByRole("button", { name: /^Razorbill/ }).click();
  await page.getByRole("button", { name: /Use the family Alcidae/ }).click();
  await expect(page.locator(".taxon-chosen-detail")).toContainText(
    "Alcidae · Family · Bird",
  );
  await expect(page.getByText("New to the collection").first()).toBeVisible();
  await page.getByRole("radio", { name: /^Sure/ }).check();
  await page.getByRole("button", { name: "Next" }).click();

  // 2. One photo.
  await page
    .getByLabel("Choose photo for the lateral (side) view")
    .setInputFiles(photos["lateral.png"]!);
  await expect(page.getByText("Passed the checks")).toHaveCount(1, {
    timeout: 30_000,
  });
  await page.getByRole("radio", { name: "To the right →" }).check();
  await page.getByRole("button", { name: "Next" }).click();

  // 3. The bird profile's measurements, with a diagram-free definition.
  await page.getByLabel(/^Bill length/).fill("48");
  await page.getByLabel(/^Maximum skull length/).fill("86");
  await page.getByLabel(/^Maximum skull length/).blur();
  await expect(page.locator(".measurement-diagram-toggle")).toHaveCount(0);
  await page.getByRole("button", { name: "Next" }).click();

  // 4. The new youngest age class.
  await page.getByRole("radio", { name: /^2 · Good/ }).check();
  await page.getByRole("radio", { name: /^Neonate/ }).check();
  await page.getByRole("button", { name: "Next" }).click();

  // 5. Coordinates typed the wrong way round are caught and swapped.
  await page.getByLabel(/^Country where it was found/).selectOption("DK");
  await page
    .getByLabel("Type or paste coordinates (latitude, longitude)")
    .fill("8.6, 56.95");
  await page.getByRole("button", { name: "Use coordinates" }).click();
  await page.getByRole("radio", { name: "About 100 km" }).check();
  const outside = page.getByText(/The pin is far outside Denmark/);
  await expect(outside).toBeVisible();
  await page
    .getByRole("button", { name: "Swap latitude and longitude" })
    .click();
  await expect(page.getByText("Pin: 56.95, 8.6")).toBeVisible();
  await expect(outside).toHaveCount(0);
  await page.getByLabel("Year").first().fill("2024");
  await page.getByRole("radio", { name: "Found in nature" }).check();
  await page.getByRole("button", { name: "Next" }).click();

  // 6. Cleaning times in the units a person thinks in.
  await page
    .getByRole("checkbox", { name: "Maceration (soaking in water)" })
    .check();
  await page.getByLabel("How long did it take?").fill("5");
  await page.getByLabel("Unit for the defleshing time").selectOption("months");
  await page.getByRole("checkbox", { name: "Dish soap" }).check();
  await page.getByLabel("How long was it degreased?").fill("2");
  await page.getByLabel("Unit for the degreasing time").selectOption("weeks");
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Next" }).click();

  // 7. Credit and rights.
  await page.getByLabel(/^Your public credit name/).fill("Test Contributor");
  for (const consent of [
    "The photos are mine, or I have permission to use them",
    "I grant the licence in the contributor terms",
    "I legally own or hold the specimen",
    "The specimen is not human",
    "I have read the privacy notice",
  ]) {
    await page
      .getByRole("checkbox", { name: new RegExp(`^${consent}`) })
      .check();
  }
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByText(/things? need fixing/)).toHaveCount(0);
  await expect(
    page.getByText("Maceration (soaking in water) · 5 months"),
  ).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save the package" }).click();
  const file = testInfo.outputPath("bird-package.zip");
  await (await download).saveAs(file);
  const payload = JSON.parse(
    new TextDecoder().decode(
      unzipSync(new Uint8Array(readFileSync(file)))["submission.json"],
    ),
  );
  expect(payload.answers).toMatchObject({
    identification: {
      taxon: { kind: "gbif", match: { rank: "FAMILY", family: "Alcidae" } },
      confidence: "high",
    },
    biology: { age_class: "neonate" },
    location: {
      point: { latitude: 56.95, longitude: 8.6, precision: "100km" },
    },
    preparation: {
      defleshing_duration: { value: 5, unit: "months" },
      degreasing_duration: { value: 2, unit: "weeks" },
    },
  });

  const output = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/submissions/ingest.ts",
      file,
      "--dry-run",
      "--source",
      "collection",
    ],
    { encoding: "utf8" },
  );
  expect(output).toContain("Dry run: nothing was written.");
  expect(output).toContain('"slug": "alcidae-indet"');
  expect(output).toContain('"identification_qualifier": "indet"');
  expect(output).toContain('"age_class": "neonate"');
  expect(output).toContain(
    '"defleshing_duration_days": { "value": 152, "status": "approximate" }',
  );
  expect(output).toContain(
    '"degreasing_duration_days": { "value": 14, "status": "measured" }',
  );
  expect(output).toContain('"coordinate_uncertainty_m": 100000');
});

test("a measurement's diagram opens beside the field", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startSubmission(page);
  await page
    .getByLabel("Search by common, scientific or Danish name")
    .fill("red fox");
  await page.getByRole("button", { name: /^Red fox/ }).click();
  await goToStep(page, /Measurements/);
  const toggle = page.getByRole("button", {
    name: "Where to measure maximum skull length",
  });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const figure = page.getByRole("img", {
    name: "Diagram of maximum skull length on the lateral skull",
  });
  await expect(figure).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: /All measurements on the Measurements page/,
    }),
  ).toHaveAttribute("href", "/methodology#measurement-definition-1");
  await expectNoAxeViolations(page);
  await toggle.click();
  await expect(figure).toHaveCount(0);
});

test("the form works on a 375 px phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await startSubmission(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page
    .getByLabel("Search by common, scientific or Danish name")
    .fill("ræv");
  await page.getByRole("button", { name: /^Red fox/ }).click();
  await page.getByRole("radio", { name: /^Sure/ }).check();
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Next" }).click();
  await page
    .getByLabel("Choose photo for the lateral (side) view")
    .setInputFiles(photos["lateral.png"]!);
  await expect(page.getByText("Passed the checks")).toBeVisible({
    timeout: 30_000,
  });
  await expectNoAxeViolations(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the page explains how to contribute", async ({ page }) => {
    await page.goto("/contribute/submit");
    // Playwright's text engine skips <noscript>, so a CSS locator reads it.
    await expect(page.locator(".submission-noscript")).toBeVisible();
    await expect(page.locator(".submission-noscript")).toContainText(
      "The submission form needs JavaScript",
    );
  });
});
