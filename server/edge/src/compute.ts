/**
 * Answers API requests inside the Worker, with the .NET library compiled to WebAssembly
 * (server/WebApi.Wasm).
 */

import type { Env } from "./env";
import { datasetKey } from "./quotes";
import { startRuntime, type IndicatorApi } from "./runtime";

/** The datasets the API reads: the charted symbol and the benchmark it is compared with. */
const SYMBOLS = ["QQQ", "SPY"];

/** Far longer than a start takes, so only an abandoned one reaches it. */
const START_TIMEOUT_MS = 5000;

interface Instance {
  api: IndicatorApi;
  /** Etag of the dataset each symbol was last loaded from. */
  loaded: Map<string, string>;
}

let starting: Promise<Instance> | undefined;

function start(ctx: ExecutionContext): Promise<Instance> {
  const started = startRuntime().then((api) => ({ api, loaded: new Map<string, string>() }));
  starting = started;
  started.catch(() => {
    if (starting === started) {
      starting = undefined;
    }
  });
  // Later requests share this start, so it must outlive the visitor who caused it.
  ctx.waitUntil(started.catch(() => undefined));
  return started;
}

/**
 * The isolate's one runtime. A start belongs to the request that began it, and never settles if
 * that request is torn down, so a request that waits too long begins its own.
 */
async function instance(ctx: ExecutionContext): Promise<Instance> {
  if (starting === undefined) {
    return start(ctx);
  }

  const shared = starting;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      resolve(undefined);
    }, START_TIMEOUT_MS);
  });
  const ready = await Promise.race([shared, expired]);
  clearTimeout(timer);

  if (ready !== undefined) {
    return ready;
  }

  return starting === shared ? start(ctx) : instance(ctx);
}

/**
 * Loads a dataset that changed since this isolate last read it. An unreadable or missing one is
 * cleared, and the API then answers from its bundled backup, marked `no-store`.
 */
async function syncQuotes({ api, loaded }: Instance, env: Env, symbol: string): Promise<void> {
  const etag = loaded.get(symbol);

  try {
    const object = await env.QUOTES.get(
      datasetKey(symbol),
      etag === undefined ? undefined : { onlyIf: { etagDoesNotMatch: etag } }
    );

    if (object !== null && !("body" in object)) {
      return;
    }

    const json = (await object?.text()) ?? "";
    loaded.delete(symbol);
    api.SetQuotes(symbol, json);

    if (object !== null) {
      loaded.set(symbol, object.etag);
    }
  } catch (error) {
    console.error(`Quote dataset read failed for ${symbol}`, error);
    loaded.delete(symbol);
    api.SetQuotes(symbol, "");
  }
}

/** Splits the API's answer into the response it describes. */
export function toResponse(answer: string): Response {
  if (answer === "") {
    return new Response(null, { status: 404 });
  }

  const end = answer.indexOf("\n\n");
  const [status, ...lines] = answer.slice(0, end).split("\n");
  const headers = new Headers(
    lines.map((line): [string, string] => {
      const split = line.indexOf(": ");
      return [line.slice(0, split), line.slice(split + 2)];
    })
  );
  return new Response(answer.slice(end + 2), { status: Number(status), headers });
}

/** Computes the API's answer to `url`. */
export async function compute(url: URL, env: Env, ctx: ExecutionContext): Promise<Response> {
  const ready = await instance(ctx);
  await Promise.all(SYMBOLS.map((symbol) => syncQuotes(ready, env, symbol)));

  try {
    return toResponse(
      ready.api.Answer(
        decodeURIComponent(url.pathname),
        url.search,
        (env.PUBLIC_BASE_URL ?? url.origin).replace(/\/+$/, "")
      )
    );
  } catch (error) {
    // The API answers its own failures, so an exception here means the runtime itself failed.
    starting = undefined;
    throw error;
  }
}
