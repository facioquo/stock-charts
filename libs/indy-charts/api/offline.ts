/** Path mapping shared by the client's offline fallback and the snapshot generator, so both use the same files. */

/**
 * Escapes a query name or value for a file name. A static host decodes `%XX` before it looks for the
 * file, so the escape character is `~`. Escaping `~` and `*` first keeps the mapping unambiguous.
 */
function fileSafe(value: string): string {
  return encodeURIComponent(value)
    .replaceAll("~", "~7E")
    .replaceAll("*", "~2A")
    .replaceAll("%", "~");
}

/**
 * Maps an API request URL to its snapshot file path, relative to the snapshot root and without the API
 * base path. A bare path maps to `<path>.json`, such as `quotes.json`; a query, sorted by name and escaped
 * with {@link fileSafe}, maps to `SMA/lookbackPeriods=20.json`.
 */
export function offlineSnapshotPath(apiBaseUrl: string, requestUrl: string): string {
  const base = new URL(apiBaseUrl);
  const url = new URL(requestUrl);
  const basePath = base.pathname.endsWith("/") ? base.pathname : `${base.pathname}/`;
  const relative = url.pathname.startsWith(basePath)
    ? url.pathname.slice(basePath.length)
    : url.pathname;
  const path = relative.replace(/^\/+|\/+$/g, "");

  const query = [...url.searchParams.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, value]) => `${fileSafe(name)}=${fileSafe(value)}`)
    .join("&");

  return query ? `${path}/${query}.json` : `${path}.json`;
}

export interface FetchOfflineSnapshotOptions {
  /** Root URL of the snapshot files, as in `offlineFallback.baseUrl`. */
  snapshotBaseUrl: string;
  /** The API base URL the client is configured with; the snapshot path is relative to it. */
  apiBaseUrl: string;
  /** The absolute URL the live client would request, query string included, under `apiBaseUrl`. */
  requestUrl: string;
}

/**
 * Reads one snapshot file without a live request and returns its parsed JSON, which the caller
 * validates. Returns `undefined` when the file is missing or unreadable, or the URLs do not parse, as
 * with a relative root during server-side rendering.
 */
export async function fetchOfflineSnapshot(options: FetchOfflineSnapshotOptions): Promise<unknown> {
  const { snapshotBaseUrl, apiBaseUrl, requestUrl } = options;
  const root = snapshotBaseUrl.replace(/\/+$/, "");
  try {
    const response = await fetch(`${root}/${offlineSnapshotPath(apiBaseUrl, requestUrl)}`);
    if (!response.ok) return undefined;
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}
