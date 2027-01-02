import { test as base } from "@playwright/test";

interface ErrorCollection {
  consoleErrors: string[];
  pageErrors: string[];
}

/** Collects the console errors and page errors a test raises. */
export const test = base.extend<{ errorCollection: ErrorCollection }>({
  errorCollection: async ({ page }, use) => {
    const errors: ErrorCollection = {
      consoleErrors: [],
      pageErrors: []
    };

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.consoleErrors.push(msg.text());
      }
    });

    page.on("pageerror", (error) => {
      errors.pageErrors.push(`${error.name}: ${error.message}`);
    });

    await use(errors);
  }
});

export { expect } from "@playwright/test";
export type { Page } from "@playwright/test";
