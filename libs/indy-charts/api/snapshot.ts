import { createDefaultSelection } from "../helpers/create-default-selection";
import type { IndicatorSelection } from "../config/types";
import {
  createApiClient,
  listingsRequestUrl,
  quotesRequestUrl,
  selectionRequestUrl,
  type ApiClientConfig
} from "./client";
import { offlineSnapshotPath } from "./offline";

/** One snapshot file: `path` is relative to the snapshot root; `data` is its JSON content. */
export interface OfflineSnapshotFile {
  path: string;
  data: unknown;
}

export interface OfflineSnapshotOptions {
  /**
   * Selections to capture. Defaults to one per catalog indicator at its default parameters; add the
   * non-default parameters a page uses.
   */
  selections?: IndicatorSelection[];
}

/**
 * Fetches the live API and returns the files {@link ApiClientConfig.offlineFallback} reads. Write each
 * `data` as JSON to `path` under the snapshot root, and serve that root from the consumer's site.
 *
 * Runs at build time against a reachable API; `offlineFallback` and `staleCache` are ignored. Regenerate
 * snapshots when upgrading the package: the file layout is not a stable contract.
 */
export async function createOfflineSnapshot(
  config: ApiClientConfig,
  options: OfflineSnapshotOptions = {}
): Promise<OfflineSnapshotFile[]> {
  const liveConfig = { ...config };
  delete liveConfig.offlineFallback;
  delete liveConfig.staleCache;
  const client = createApiClient(liveConfig);
  const [quotes, listings] = await Promise.all([client.getQuotes(), client.getListings()]);

  const file = (url: string, data: unknown): OfflineSnapshotFile => ({
    path: offlineSnapshotPath(config.baseUrl, url),
    data
  });
  const files = [
    file(quotesRequestUrl(config), quotes),
    file(listingsRequestUrl(config), listings)
  ];

  const selections =
    options.selections ?? listings.map((listing) => createDefaultSelection(listing));
  for (const selection of selections) {
    const listing = listings.find((item) => item.uiid === selection.uiid);
    if (!listing) {
      throw new Error(`No catalog listing for selection "${selection.uiid}"`);
    }
    const rows = await client.getSelectionData(selection, listing);
    files.push(file(selectionRequestUrl(config, selection, listing), rows));
  }

  return files;
}
