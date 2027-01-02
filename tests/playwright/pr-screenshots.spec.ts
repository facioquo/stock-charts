import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { test, expect, type Page } from "@playwright/test";

/**
 * Captures one `<scene>.png` per scene, which .github/workflows/pr-screenshots.yml compares with the base
 * commit's. The live API is refused and the clock held still, so the same code draws the same pixels.
 * Runs only when PR_SCREENSHOTS names the output directory.
 */

const OUT = process.env["PR_SCREENSHOTS"] ?? "test-results/pr-screenshots";

const NOW = new Date("2026-10-21T15:00:00Z");

/**
 * Waits until every chart canvas has held the same pixels and place for half a second: the charts
 * repaint once the oscillators have sized.
 */
async function chartSettled(page: Page): Promise<void> {
  // Each call measures its own half second, so a frame recorded before a resize cannot satisfy it.
  await page.evaluate(() => {
    delete (window as unknown as { settled?: unknown }).settled;
  });
  await page.waitForFunction(
    () => {
      const canvases = [...document.querySelectorAll("canvas")];
      const frame = canvases.map((canvas) => {
        const { top, left } = canvas.getBoundingClientRect();
        const data = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
        let sum = 0;
        data?.forEach((value, i) => (sum = (sum + value * (i + 1)) % 2_147_483_647));
        return `${String(top)},${String(left)},${String(canvas.width)}x${String(canvas.height)},${String(sum)}`;
      });
      const painted = canvases.length > 1 && !frame.some((entry) => entry.endsWith(",0"));
      const state = window as unknown as { settled?: { frame: string; since: number } };
      const key = frame.join(";");
      if (!painted || state.settled?.frame !== key) {
        state.settled = { frame: key, since: performance.now() };
        return false;
      }
      return performance.now() - state.settled.since >= 500;
    },
    undefined,
    { polling: 100, timeout: 15_000 }
  );
}

/**
 * Redraws every chart once the web fonts are ready, since Chart.js measures its labels when it draws. The
 * viewport takes the page's height here because a full-page screenshot would resize it mid-redraw.
 */
async function redrawWithFonts(page: Page): Promise<void> {
  // A canvas does not request a web font, so the charts' face is loaded by name.
  await page.evaluate(async () => {
    await document.fonts.load("400 12px Roboto", "MACD(12,26,9) $760");
    await document.fonts.ready;
  });
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("the page has no viewport size");
  const { width } = viewport;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: width - 1, height });
  await chartSettled(page);
  await page.setViewportSize({ width, height });
  await chartSettled(page);
}

/** Each scene's PNG name, and how to reach it from the chart page. */
const SCENES: { name: string; open?: (page: Page) => Promise<void> }[] = [
  { name: "chart" },
  {
    name: "chart-settings",
    open: async (page) => {
      await page.getByRole("button", { name: "edit settings" }).click();
      await expect(page.getByRole("dialog")).toContainText("Chart settings");
    }
  },
  {
    name: "indicators-a-to-z",
    open: async (page) => {
      await page.getByRole("button", { name: "edit settings" }).click();
      const order = page.getByRole("button", { name: "A to Z" });
      await order.click();
      await order.scrollIntoViewIfNeeded();
      await expect(page.getByRole("list", { name: "Available indicators, A to Z" })).toBeVisible();
    }
  },
  {
    name: "indicator-settings",
    open: async (page) => {
      await page.getByRole("button", { name: "edit settings" }).click();
      await page.getByRole("button", { name: /^edit RSI/ }).click();
      await expect(page.getByLabel("Lookback Periods")).toBeVisible();
    }
  }
];

// Written first, so a scene missing from a run cut short reads as not captured, not removed.
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "scenes.txt"), SCENES.map(({ name }) => `${name}\n`).join(""));

test.describe("PR screenshots", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    // The dev build reads this address first; refusing it at once avoids waiting for a timeout.
    await page.route("http://localhost:8787/**", (route) => route.abort());
  });

  for (const { name, open } of SCENES) {
    test(name, async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("button", { name: "Live API unreachable" })).toBeVisible({
        timeout: 15_000
      });
      await chartSettled(page);
      await redrawWithFonts(page);
      // Opening a dialog can load another font and redraw the charts behind it.
      await open?.(page);
      await redrawWithFonts(page);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: join(OUT, `${name}.png`),
        animations: "disabled",
        caret: "hide"
      });
    });
  }
});
