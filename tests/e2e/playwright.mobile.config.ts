import { defineConfig } from "@playwright/test";

/**
 * Phone QA run against the already-running dev servers (storefront :3100, API :4100).
 * No webServer block: the servers are started separately and must not be restarted.
 *
 * Run from the repo root:
 *   npx playwright test -c tests/e2e/playwright.mobile.config.ts
 */
const phone = (width: number, height: number) => ({
  baseURL: "http://localhost:3100",
  channel: "chrome",
  viewport: { width, height },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  locale: "ar-EG",
  colorScheme: "light" as const,
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  navigationTimeout: 90_000,
  actionTimeout: 20_000,
  trace: "retain-on-failure" as const,
  screenshot: "only-on-failure" as const,
});

export default defineConfig({
  testDir: ".",
  testMatch: /mobile-.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  outputDir: "../../test-results/mobile",
  reporter: [["list"], ["json", { outputFile: "../../test-results/mobile/results.json" }]],
  projects: [
    { name: "phone-390x844", use: phone(390, 844) },
    { name: "phone-360x740", use: phone(360, 740) },
  ],
});
