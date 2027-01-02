// Writes the offline snapshot the demo falls back to when its API is gone.
// Needs the built indy-charts package.

import fs from "node:fs";
import path from "node:path";

import {
  type ApiClientConfig,
  type IndicatorListing,
  type IndicatorSelection,
  createApiClient,
  createDefaultSelection,
  createOfflineSnapshot
} from "../libs/indy-charts/dist/index.js";

const outDir = path.resolve(import.meta.dirname, "../web/public/data/chart-api");
const baseUrl =
  process.argv.find((arg) => arg.startsWith("--apiBase="))?.split("=")[1] ??
  process.env["INDICATORS_API_BASE"] ??
  "https://charts-api.stockindicators.dev";

const config: ApiClientConfig = { baseUrl, retry: { maxAttempts: 3, baseDelayMs: 500 } };

// Every catalog indicator at its defaults, plus the non-default parameters the demo opens with
// (`loadDefaultSelections` in web/src/charting/chartController.ts).
const demoDefaults = [
  { uiid: "LINEAR", lookbackPeriods: 50 },
  { uiid: "RSI", lookbackPeriods: 5 }
];
const listings = await createApiClient(config).getListings();
const selections: IndicatorSelection[] = [
  ...listings.map((listing) => createDefaultSelection(listing)),
  ...demoDefaults.map(({ uiid, lookbackPeriods }) => {
    const listing = listings.find((item) => item.uiid === uiid);
    if (!listing) throw new Error(`No catalog listing for "${uiid}"`);
    const selection = createDefaultSelection(listing);
    const param = selection.params.find((p) => p.paramName === "lookbackPeriods");
    if (!param) throw new Error(`"${uiid}" has no lookbackPeriods parameter`);
    param.value = lookbackPeriods;
    return selection;
  })
];

const files = await createOfflineSnapshot(config, { selections });

// Relative endpoints resolve against whichever API the page is configured for.
for (const file of files) {
  if (file.path !== "indicators.json") continue;
  if (!Array.isArray(file.data)) throw new Error("indicators.json is not a listing array");
  file.data = (file.data as IndicatorListing[]).map((listing) => {
    const { pathname, search } = new URL(
      listing.endpoint,
      baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
    );
    return { ...listing, endpoint: pathname + search };
  });
}

// Write beside the target, then swap, so a failed write leaves the current snapshot intact.
const tempDir = path.resolve(`${outDir}.tmp`);
fs.rmSync(tempDir, { recursive: true, force: true });
const segmentPattern = /^[\w~=&,-][\w.~=&,-]*$/;

/** Throws if `relative` could land outside `root`. */
function snapshotTarget(root: string, relative: string): string {
  const segments = relative.split("/");
  if (!relative.endsWith(".json") || !segments.every((segment) => segmentPattern.test(segment))) {
    throw new Error(`Unexpected snapshot path: ${relative}`);
  }
  const target = path.resolve(root, ...segments);
  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Snapshot path escapes ${root}: ${relative}`);
  }
  return target;
}

for (const { path: relative, data } of files) {
  const target = snapshotTarget(tempDir, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}
fs.rmSync(outDir, { recursive: true, force: true });
fs.renameSync(tempDir, outDir);
console.log(`Wrote ${String(files.length)} snapshot files from ${baseUrl} to ${outDir}`);
