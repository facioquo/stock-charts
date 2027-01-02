// Stub for the Playwright MCP browser tools; the E2E config is tests/playwright/playwright.config.ts.
// A plain object, because @playwright/test is not installed at the root and Playwright must be able to
// add `metadata` to it.

export default {
  testDir: "tests/playwright",
  use: {
    baseURL: process.env["PLAYWRIGHT_TEST_BASE_URL"] ?? "http://localhost:4200",
    headless: true,
    trace: "on-first-retry"
  }
};
