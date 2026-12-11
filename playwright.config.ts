import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3000);
// Hosted intake's journey runs against a second server with intake open and
// the local stand-in store (submission plan section 9.3).
const hostedPort = Number(process.env.PLAYWRIGHT_HOSTED_PORT ?? port + 100);
const runBrowserMatrix = process.env.PLAYWRIGHT_BROWSER_MATRIX === "true";

export default defineConfig({
  testDir: "./tests/e2e",
  // The tests' frozen collection, built with `pnpm build:e2e`.
  globalSetup: "./tests/e2e/support/reference-build.ts",
  // Next's on-demand image optimizer is intentionally exercised here. Running the
  // six-view image journeys serially keeps that acceptance signal deterministic on
  // low-resource CI runners instead of turning CPU contention into false failures.
  fullyParallel: false,
  // MapLibre adds real WebGL/provider work to the same gate as high-resolution
  // gallery geometry. Keep the acceptance suite sequential so GPU/decoder and
  // provider contention cannot create false layout or interaction failures.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `pnpm start --hostname 127.0.0.1 --port ${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      url: `http://127.0.0.1:${port}`,
    },
    {
      command: `pnpm start --hostname 127.0.0.1 --port ${hostedPort}`,
      env: { SUBMISSIONS_OPEN: "open" },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      url: `http://127.0.0.1:${hostedPort}/api/submissions/intake`,
    },
  ],
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(runBrowserMatrix
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
});
