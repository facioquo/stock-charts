import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import type { Env } from "./env";
import { MAX_BATCH_SELECTIONS } from "./routes";

const { computeMock, containerFetchMock } = vi.hoisted(() => ({
  computeMock: vi.fn(),
  containerFetchMock: vi.fn()
}));

// compute.ts loads the .NET runtime, which only a Worker can run.
vi.mock("./compute", () => ({ compute: computeMock }));

// container.ts extends the real Container class, itself dependent on the Workers-only
// `cloudflare:workers` module.
vi.mock("@cloudflare/containers", () => ({
  // Mirrors the one base-class field ApiContainer assigns in its constructor.
  Container: class {
    envVars: Record<string, string> = {};
  },
  getContainer: () => ({ fetch: containerFetchMock })
}));

const { default: worker } = await import("./index");

const ALLOWED_ORIGIN = "https://charts.stockindicators.dev";

interface StoredObject {
  body: string;
  customMetadata?: Record<string, string> | undefined;
  uploaded: Date;
}

/**
 * The worker's bindings, with the rate limiter typed as the mock it is so
 * tests can assert on it without detaching an interface method.
 */
type TestEnv = Omit<Env, "RATE_LIMITER"> & {
  RATE_LIMITER: { limit: Mock<RateLimit["limit"]> };
};

/** An execution context whose waitUntil is typed as the mock it is. */
type TestCtx = Omit<ExecutionContext, "waitUntil" | "passThroughOnException"> & {
  waitUntil: Mock<ExecutionContext["waitUntil"]>;
  passThroughOnException: Mock<ExecutionContext["passThroughOnException"]>;
};

/** An R2 stub backed by a Map: what the worker writes is what it reads back. */
function makeBucket(objects = new Map<string, StoredObject>()) {
  return {
    objects,
    get: vi.fn((key: string) => {
      const object = objects.get(key);
      return Promise.resolve(
        object === undefined ? null : { ...object, body: new Response(object.body).body }
      );
    }),
    head: vi.fn((key: string) => Promise.resolve(objects.get(key) ?? null)),
    put: vi.fn(
      (key: string, value: ArrayBuffer, options?: { customMetadata?: Record<string, string> }) => {
        objects.set(key, {
          body: new TextDecoder().decode(value),
          customMetadata: options?.customMetadata,
          uploaded: new Date()
        });
        return Promise.resolve();
      }
    )
  };
}

function makeEnv(overrides?: {
  limitSuccess?: boolean;
  quotes?: ReturnType<typeof makeBucket>;
  version?: string;
}): TestEnv {
  const limit = vi.fn<RateLimit["limit"]>();
  limit.mockResolvedValue({ success: overrides?.limitSuccess ?? true });

  // The stubs cover only what the worker touches; the platform binding types
  // (Durable Object namespace, R2 bucket, version metadata) cannot be built here.
  return {
    API: {},
    QUOTES: overrides?.quotes ?? makeBucket(),
    RATE_LIMITER: {
      limit
    },
    ALLOWED_ORIGINS: ALLOWED_ORIGIN,
    QUOTE_SYMBOLS: "SPY,QQQ",
    QUOTE_HISTORY_DAYS: "800",
    CF_VERSION_METADATA: {
      id: overrides?.version ?? "v1",
      tag: "",
      timestamp: "2026-01-01T00:00:00Z"
    }
  } as unknown as TestEnv;
}

function makeCtx(): TestCtx {
  // Only waitUntil and passThroughOnException are exercised; the remaining
  // runtime-provided members (exports, tracing, ...) cannot be built here.
  return {
    waitUntil: vi.fn<ExecutionContext["waitUntil"]>(),
    passThroughOnException: vi.fn<ExecutionContext["passThroughOnException"]>()
  } as unknown as TestCtx;
}

describe("worker.fetch", () => {
  let cacheMatch: ReturnType<typeof vi.fn>;
  let cachePut: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    cacheMatch = vi.fn().mockResolvedValue(undefined);
    cachePut = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("caches", { default: { match: cacheMatch, put: cachePut } });
    computeMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("answers an OPTIONS preflight without touching the cache or the API", async () => {
    const request = new Request("https://api.example/quotes", {
      method: "OPTIONS",
      headers: { Origin: ALLOWED_ORIGIN }
    });

    const response = await worker.fetch(request, makeEnv(), makeCtx());

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
    expect(cacheMatch).not.toHaveBeenCalled();
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("rejects methods other than GET/HEAD/OPTIONS", async () => {
    const request = new Request("https://api.example/quotes", { method: "POST" });

    const response = await worker.fetch(request, makeEnv(), makeCtx());

    expect(response.status).toBe(405);
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("serves robots.txt at the edge without running the API", async () => {
    const response = await worker.fetch(
      new Request("https://api.example/robots.txt"),
      makeEnv(),
      makeCtx()
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Disallow: /");
    expect(cacheMatch).not.toHaveBeenCalled();
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("answers the root health check at the edge without running the API", async () => {
    const response = await worker.fetch(
      new Request("https://api.example/", { headers: { Origin: ALLOWED_ORIGIN } }),
      makeEnv(),
      makeCtx()
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("API is functioning nominally.");
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
    expect(cacheMatch).not.toHaveBeenCalled();
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("answers a HEAD health check without a body", async () => {
    const response = await worker.fetch(
      new Request("https://api.example/", { method: "HEAD" }),
      makeEnv(),
      makeCtx()
    );

    expect(response.status).toBe(200);
    expect(response.body).toBeNull();
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("refuses a path the API does not serve before the cache, limiter, or API", async () => {
    const env = makeEnv();
    const response = await worker.fetch(
      new Request("https://api.example/wp-login.php", { headers: { Origin: ALLOWED_ORIGIN } }),
      env,
      makeCtx()
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
    expect(cacheMatch).not.toHaveBeenCalled();
    expect(env.RATE_LIMITER.limit).not.toHaveBeenCalled();
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("returns 429 with CORS on a rate-limited cache miss, without running the API", async () => {
    const request = new Request("https://api.example/EMA?lookbackPeriods=99", {
      headers: { Origin: ALLOWED_ORIGIN, "cf-connecting-ip": "203.0.113.7" }
    });

    const env = makeEnv({ limitSuccess: false });
    const response = await worker.fetch(request, env, makeCtx());

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    // CORS must still be applied so browsers surface the 429 rather than an
    // opaque CORS failure.
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
    expect(computeMock).not.toHaveBeenCalled();
    expect(env.RATE_LIMITER.limit.mock.calls[0]?.[0]).toEqual({
      key: "203.0.113.7"
    });
  });

  it("does not consult the rate limiter on a cache hit", async () => {
    // Cached serves are effectively free — only the computed miss path
    // is limited, so bursts of legitimate cached traffic are never throttled.
    cacheMatch.mockResolvedValue(
      new Response("cached body", {
        status: 200,
        headers: { "cache-control": "public, max-age=60" }
      })
    );

    const env = makeEnv({ limitSuccess: false });
    const response = await worker.fetch(
      new Request("https://api.example/quotes", { headers: { Origin: ALLOWED_ORIGIN } }),
      env,
      makeCtx()
    );

    expect(response.status).toBe(200);
    expect(env.RATE_LIMITER.limit).not.toHaveBeenCalled();
  });

  it("serves a cache hit with CORS re-applied and the HIT status", async () => {
    cacheMatch.mockResolvedValue(
      new Response("cached body", {
        status: 200,
        headers: { "cache-control": "public, max-age=60" }
      })
    );

    const request = new Request("https://api.example/quotes", {
      headers: { Origin: ALLOWED_ORIGIN }
    });

    const response = await worker.fetch(request, makeEnv(), makeCtx());

    expect(response.headers.get("x-edge-cache")).toBe("HIT");
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
    expect(await response.text()).toBe("cached body");
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("omits the body on a HEAD cache hit", async () => {
    cacheMatch.mockResolvedValue(
      new Response("cached body", {
        status: 200,
        headers: { "cache-control": "public, max-age=60" }
      })
    );

    const request = new Request("https://api.example/quotes", { method: "HEAD" });

    const response = await worker.fetch(request, makeEnv(), makeCtx());

    expect(response.headers.get("x-edge-cache")).toBe("HIT");
    expect(await response.text()).toBe("");
  });

  it("computes a cache miss and stores a cacheable response", async () => {
    computeMock.mockResolvedValue(
      new Response("fresh body", {
        status: 200,
        headers: { "cache-control": "public, max-age=60" }
      })
    );

    const ctx = makeCtx();
    const request = new Request("https://api.example/quotes", {
      headers: { Origin: ALLOWED_ORIGIN }
    });

    const response = await worker.fetch(request, makeEnv(), ctx);

    expect(computeMock).toHaveBeenCalledTimes(1);
    expect(response.headers.get("x-edge-cache")).toBe("MISS");
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
    expect(await response.text()).toBe("fresh body");
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
    expect(cachePut).toHaveBeenCalledTimes(1);
  });

  it("does not cache a HEAD response even when the API marks it cacheable", async () => {
    computeMock.mockResolvedValue(
      new Response(null, {
        status: 200,
        headers: { "cache-control": "public, max-age=60" }
      })
    );

    const ctx = makeCtx();
    const request = new Request("https://api.example/quotes", { method: "HEAD" });

    await worker.fetch(request, makeEnv(), ctx);

    expect(ctx.waitUntil).not.toHaveBeenCalled();
    expect(cachePut).not.toHaveBeenCalled();
  });

  it("does not cache a non-cacheable upstream response", async () => {
    computeMock.mockResolvedValue(new Response("not cacheable", { status: 200 }));

    const ctx = makeCtx();
    const request = new Request("https://api.example/quotes");

    await worker.fetch(request, makeEnv(), ctx);

    expect(ctx.waitUntil).not.toHaveBeenCalled();
    expect(cachePut).not.toHaveBeenCalled();
  });

  it("logs a cache miss that serves a stalled quote dataset", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(
      new Response("[]", {
        status: 200,
        headers: { "cache-control": "public, max-age=60", "x-quotes-as-of": "2018-12-31T00:00:00Z" }
      })
    );

    const response = await worker.fetch(
      new Request("https://api.example/quotes"),
      makeEnv(),
      makeCtx()
    );

    expect(response.headers.get("x-quotes-as-of")).toBe("2018-12-31T00:00:00Z");
    expect(logged).toHaveBeenCalledWith(expect.stringContaining("Stale quote dataset served"));
    logged.mockRestore();
  });

  it("stays quiet when the quote dataset is current", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(
      new Response("[]", {
        status: 200,
        headers: {
          "cache-control": "public, max-age=60",
          "x-quotes-as-of": new Date().toISOString()
        }
      })
    );

    await worker.fetch(new Request("https://api.example/quotes"), makeEnv(), makeCtx());

    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it("does not log a stale as-of header on a non-200 response", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(
      new Response("oops", { status: 500, headers: { "x-quotes-as-of": "2018-12-31T00:00:00Z" } })
    );

    await worker.fetch(new Request("https://api.example/quotes"), makeEnv(), makeCtx());

    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it("does not log a response without an as-of header", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(
      new Response("[]", { status: 200, headers: { "cache-control": "public, max-age=60" } })
    );

    await worker.fetch(new Request("https://api.example/indicators"), makeEnv(), makeCtx());

    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it("logs an unreadable as-of header and still serves the response", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(
      new Response("[]", {
        status: 200,
        headers: { "cache-control": "public, max-age=60", "x-quotes-as-of": "not a date" }
      })
    );

    const response = await worker.fetch(
      new Request("https://api.example/quotes"),
      makeEnv(),
      makeCtx()
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("[]");
    expect(logged).toHaveBeenCalledWith("Unreadable quote as-of header", expect.any(Error));
    logged.mockRestore();
  });

  describe("batch indicator requests", () => {
    const batchUrl = (...selections: string[]): string =>
      `https://api.example/indicators/batch?${selections
        .map((selection) => `s=${encodeURIComponent(selection)}`)
        .join("&")}`;

    it("caches a complete batch under its full URL, so each selection list is its own entry", async () => {
      computeMock.mockImplementation(() =>
        Promise.resolve(
          new Response("[]", { status: 200, headers: { "cache-control": "public, max-age=60" } })
        )
      );
      const ctx = makeCtx();
      const first = batchUrl("ADX?lookbackPeriods=14", "ADL");
      const second = batchUrl("ADX?lookbackPeriods=20", "ADL");

      await worker.fetch(new Request(first), makeEnv(), ctx);
      await worker.fetch(new Request(second), makeEnv(), ctx);

      const keys = cachePut.mock.calls.map(([key]) => (key as Request).url);
      expect(keys).toEqual([first, second]);
    });

    it("serves a repeated batch from the cache without running the API", async () => {
      const url = batchUrl("ADX?lookbackPeriods=14");
      cacheMatch.mockResolvedValue(new Response("[]", { status: 200 }));

      const response = await worker.fetch(new Request(url), makeEnv(), makeCtx());

      expect(response.headers.get("x-edge-cache")).toBe("HIT");
      expect(computeMock).not.toHaveBeenCalled();
    });

    it("spends no rate-limit tokens on a cache hit", async () => {
      cacheMatch.mockResolvedValue(new Response("[]", { status: 200 }));
      const env = makeEnv();

      await worker.fetch(new Request(batchUrl("ADX?lookbackPeriods=14", "ADL")), env, makeCtx());

      expect(env.RATE_LIMITER.limit).not.toHaveBeenCalled();
    });

    it("does not cache a partial (207) batch", async () => {
      computeMock.mockResolvedValue(
        new Response("[]", { status: 207, headers: { "cache-control": "public, max-age=60" } })
      );
      const ctx = makeCtx();

      const response = await worker.fetch(
        new Request(batchUrl("ADX?lookbackPeriods=14", "NOPE")),
        makeEnv(),
        ctx
      );

      expect(response.status).toBe(207);
      expect(cachePut).not.toHaveBeenCalled();
    });

    it("spends one rate-limit token per selection on a cache miss", async () => {
      computeMock.mockResolvedValue(new Response("[]", { status: 200 }));
      const env = makeEnv();

      await worker.fetch(
        new Request(batchUrl("ADX?lookbackPeriods=14", "ADL", "ATR?lookbackPeriods=14")),
        env,
        makeCtx()
      );

      expect(env.RATE_LIMITER.limit).toHaveBeenCalledTimes(3);
    });

    it("answers 429 as soon as the limiter refuses, without running the API", async () => {
      const env = makeEnv({ limitSuccess: false });

      const response = await worker.fetch(
        new Request(batchUrl("ADX?lookbackPeriods=14", "ADL")),
        env,
        makeCtx()
      );

      expect(response.status).toBe(429);
      expect(env.RATE_LIMITER.limit).toHaveBeenCalledTimes(1);
      expect(computeMock).not.toHaveBeenCalled();
    });

    it.each([
      ["an upper-case key", "https://api.example/indicators/batch?"],
      ["an encoded path", "https://api.example/indicators/%62atch?"]
    ])("counts every selection of a batch sent with %s", async (name, prefix) => {
      computeMock.mockResolvedValue(new Response("[]", { status: 200 }));
      const env = makeEnv();
      const key = name === "an upper-case key" ? "S" : "s";

      await worker.fetch(new Request(`${prefix}${key}=ADL&${key}=ADX&${key}=ATR`), env, makeCtx());

      expect(env.RATE_LIMITER.limit).toHaveBeenCalledTimes(3);
    });

    it("refuses an over-cap batch written with upper-case keys", async () => {
      const env = makeEnv();
      const query = Array.from({ length: 21 }, () => "S=ADL").join("&");

      const response = await worker.fetch(
        new Request(`https://api.example/indicators/batch?${query}`),
        env,
        makeCtx()
      );

      expect(response.status).toBe(400);
      expect(env.RATE_LIMITER.limit).not.toHaveBeenCalled();
    });

    it("accepts a batch of exactly the cap and spends one token per selection", async () => {
      computeMock.mockResolvedValue(new Response("[]", { status: 200 }));
      const env = makeEnv();

      const response = await worker.fetch(
        new Request(batchUrl(...Array.from({ length: MAX_BATCH_SELECTIONS }, () => "ADL"))),
        env,
        makeCtx()
      );

      expect(response.status).toBe(200);
      expect(env.RATE_LIMITER.limit).toHaveBeenCalledTimes(MAX_BATCH_SELECTIONS);
    });

    it("charges a repeated selection once per key, though the API computes it once", async () => {
      computeMock.mockResolvedValue(new Response("[]", { status: 200 }));
      const env = makeEnv();

      await worker.fetch(new Request(batchUrl("ADL", "ADL", "ADL")), env, makeCtx());

      expect(env.RATE_LIMITER.limit).toHaveBeenCalledTimes(3);
    });

    it("charges one token for indexed selection keys, which the API does not read", async () => {
      computeMock.mockResolvedValue(new Response("[]", { status: 400 }));
      const env = makeEnv();

      await worker.fetch(
        new Request("https://api.example/indicators/batch?s[0]=ADL&s[1]=ADX"),
        env,
        makeCtx()
      );

      expect(env.RATE_LIMITER.limit).toHaveBeenCalledTimes(1);
    });

    it("keeps its cap in step with the shared batch contract", () => {
      const contract = JSON.parse(
        readFileSync(
          resolve(dirname(fileURLToPath(import.meta.url)), "../../batch.contract.json"),
          "utf8"
        )
      ) as { maxSelections: number };

      expect(MAX_BATCH_SELECTIONS).toBe(contract.maxSelections);
    });

    it("refuses a batch over the cap before spending tokens or running the API", async () => {
      const env = makeEnv();

      const response = await worker.fetch(
        new Request(batchUrl(...Array.from({ length: MAX_BATCH_SELECTIONS + 1 }, () => "ADL"))),
        env,
        makeCtx()
      );

      expect(response.status).toBe(400);
      expect(env.RATE_LIMITER.limit).not.toHaveBeenCalled();
      expect(computeMock).not.toHaveBeenCalled();
    });
  });

  it("asks the container instead when API_HOST says so", async () => {
    containerFetchMock.mockResolvedValue(new Response("from the container", { status: 200 }));

    const response = await worker.fetch(
      new Request("https://api.example/quotes", { headers: { "accept-encoding": "br" } }),
      { ...makeEnv(), API_HOST: "container" },
      makeCtx()
    );

    expect(await response.text()).toBe("from the container");
    const [forwarded] = containerFetchMock.mock.calls[0] as [Request];
    expect(forwarded.headers.has("accept-encoding")).toBe(false);
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("answers a HEAD request without a body", async () => {
    computeMock.mockResolvedValue(new Response("rows", { status: 200 }));

    const response = await worker.fetch(
      new Request("https://api.example/quotes", { method: "HEAD" }),
      makeEnv(),
      makeCtx()
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it("returns a 502 with CORS headers when the API fails to run", async () => {
    computeMock.mockRejectedValue(new Error("runtime failed"));

    const request = new Request("https://api.example/quotes", {
      headers: { Origin: ALLOWED_ORIGIN }
    });

    const response = await worker.fetch(request, makeEnv(), makeCtx());

    expect(response.status).toBe(502);
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
  });
});

describe("worker.fetch shared cache", () => {
  const MINUTE = 60_000;
  const now = Date.parse("2026-11-07T03:00:00Z");
  const url = "https://api.example/EMA?lookbackPeriods=20";

  let cachePut: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    cachePut = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("caches", {
      default: { match: vi.fn().mockResolvedValue(undefined), put: cachePut }
    });
    computeMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** A bucket whose quotes last changed `changedAgo` before now, holding one entry for `url`. */
  async function bucketWith(entryAgo: number, changedAgo: number) {
    const { sharedKey } = await import("./shared-cache");
    const bucket = makeBucket();
    const uploaded = new Date(now - changedAgo);
    bucket.objects.set("SPY-DAILY.json", { body: "[]", uploaded });
    bucket.objects.set("QQQ-DAILY.json", { body: "[]", uploaded });
    bucket.objects.set(await sharedKey(new URL(url), "v1"), {
      body: "shared body",
      customMetadata: {
        computedAt: String(now - entryAgo),
        headers: JSON.stringify([
          ["content-type", "application/json"],
          ["cache-control", "public, max-age=900"],
          ["vary", "Origin"]
        ])
      },
      uploaded: new Date(now - entryAgo)
    });
    return bucket;
  }

  /** Runs the work the worker handed to waitUntil. */
  async function settle(ctx: TestCtx) {
    await Promise.all(ctx.waitUntil.mock.calls.map(([promise]) => promise));
  }

  it("serves a current entry to any location without running the API", async () => {
    // Computed after the close settled; the quotes have not changed since.
    const quotes = await bucketWith(5 * 60 * MINUTE, 6 * 60 * MINUTE);
    const ctx = makeCtx();

    const response = await worker.fetch(
      new Request(url, { headers: { Origin: ALLOWED_ORIGIN } }),
      makeEnv({ quotes }),
      ctx
    );

    expect(response.headers.get("x-edge-cache")).toBe("SHARED");
    expect(response.headers.get("vary")).toBe("Origin");
    expect(response.headers.get("access-control-allow-origin")).toBe(ALLOWED_ORIGIN);
    expect(await response.text()).toBe("shared body");
    expect(computeMock).not.toHaveBeenCalled();
    // The location keeps its own copy for the max-age window.
    expect(cachePut).toHaveBeenCalledTimes(1);
  });

  it("reports a stalled dataset served from the shared tier", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const quotes = await bucketWith(5 * 60 * MINUTE, 6 * 60 * MINUTE);
    const key = [...quotes.objects.keys()].find((name) => name.startsWith("responses/"));
    const entry = key === undefined ? undefined : quotes.objects.get(key);
    if (key === undefined || entry === undefined) {
      throw new Error("Expected a shared response entry in the bucket");
    }
    quotes.objects.set(key, {
      ...entry,
      customMetadata: {
        computedAt: String(now - 5 * 60 * MINUTE),
        headers: JSON.stringify([
          ["cache-control", "public, max-age=900"],
          ["x-quotes-as-of", "2026-10-01T04:00:00Z"]
        ])
      }
    });

    await worker.fetch(new Request(url), makeEnv({ quotes }), makeCtx());

    expect(logged).toHaveBeenCalledWith(expect.stringContaining("Stale quote dataset served"));
    logged.mockRestore();
  });

  it("recomputes an entry the newest quote change may not have reached", async () => {
    computeMock.mockResolvedValue(
      new Response("fresh body", {
        status: 200,
        headers: { "cache-control": "public, max-age=900" }
      })
    );
    // Computed 20 minutes ago, 5 minutes after the quotes changed.
    const quotes = await bucketWith(20 * MINUTE, 25 * MINUTE);

    const response = await worker.fetch(new Request(url), makeEnv({ quotes }), makeCtx());

    expect(computeMock).toHaveBeenCalledTimes(1);
    expect(await response.text()).toBe("fresh body");
  });

  it("stores a computed response for every location to share", async () => {
    computeMock.mockResolvedValue(
      new Response("fresh body", {
        status: 200,
        headers: {
          "cache-control": "public, max-age=900",
          "content-type": "application/json",
          vary: "Origin",
          "access-control-allow-origin": ALLOWED_ORIGIN,
          "x-internal": "dropped"
        }
      })
    );
    const quotes = makeBucket();
    const ctx = makeCtx();

    await worker.fetch(new Request(url), makeEnv({ quotes }), ctx);
    await settle(ctx);

    const [call] = quotes.put.mock.calls;
    if (call === undefined) {
      throw new Error("Expected the worker to store a shared response");
    }
    const [key, , options] = call;
    expect(key.startsWith("responses/v1/")).toBe(true);
    expect(options?.customMetadata?.computedAt).toBe(String(now));
    // Only the replayable headers are kept. CORS, and the Vary: Origin that
    // goes with it, is applied per request on the way out, never stored.
    expect(JSON.parse(options?.customMetadata?.headers ?? "")).toEqual([
      ["content-type", "application/json"],
      ["cache-control", "public, max-age=900"]
    ]);
  });

  it("serves another location from what one location computed", async () => {
    computeMock.mockResolvedValue(
      new Response("fresh body", {
        status: 200,
        headers: { "cache-control": "public, max-age=900" }
      })
    );
    // The quotes changed 10 minutes ago, so the entry lives out its own window.
    const quotes = makeBucket();
    const uploaded = new Date(now - 10 * MINUTE);
    quotes.objects.set("SPY-DAILY.json", { body: "[]", uploaded });
    quotes.objects.set("QQQ-DAILY.json", { body: "[]", uploaded });
    const ctx = makeCtx();

    const first = await worker.fetch(new Request(url), makeEnv({ quotes }), ctx);
    await settle(ctx);
    vi.setSystemTime(now + 5 * MINUTE);
    const second = await worker.fetch(new Request(url), makeEnv({ quotes }), makeCtx());

    expect(first.headers.get("x-edge-cache")).toBe("MISS");
    expect(second.headers.get("x-edge-cache")).toBe("SHARED");
    expect(second.headers.get("cache-control")).toBe("public, max-age=600");
    expect(await second.text()).toBe("fresh body");
    expect(computeMock).toHaveBeenCalledTimes(1);
  });

  it("does not serve an entry stored by another deployed version", async () => {
    computeMock.mockResolvedValue(new Response("fresh body", { status: 200 }));
    const quotes = await bucketWith(5 * 60 * MINUTE, 6 * 60 * MINUTE);

    const response = await worker.fetch(
      new Request(url),
      makeEnv({ quotes, version: "v2" }),
      makeCtx()
    );

    expect(response.headers.get("x-edge-cache")).toBe("MISS");
    expect(computeMock).toHaveBeenCalledTimes(1);
  });

  it("answers a HEAD request from the shared tier without a body or a local copy", async () => {
    const quotes = await bucketWith(5 * 60 * MINUTE, 6 * 60 * MINUTE);

    const response = await worker.fetch(
      new Request(url, { method: "HEAD" }),
      makeEnv({ quotes }),
      makeCtx()
    );

    expect(response.headers.get("x-edge-cache")).toBe("SHARED");
    expect(response.body).toBeNull();
    expect(cachePut).not.toHaveBeenCalled();
    expect(computeMock).not.toHaveBeenCalled();
  });

  it("does not store a HEAD response from the API", async () => {
    computeMock.mockResolvedValue(
      new Response(null, { status: 200, headers: { "cache-control": "public, max-age=900" } })
    );
    const quotes = makeBucket();
    const ctx = makeCtx();

    await worker.fetch(new Request(url, { method: "HEAD" }), makeEnv({ quotes }), ctx);
    await settle(ctx);

    expect(quotes.put).not.toHaveBeenCalled();
  });

  it("does not store a response the API marks no-store, such as one from failover quotes", async () => {
    computeMock.mockResolvedValue(
      new Response("backup body", { status: 200, headers: { "cache-control": "no-store" } })
    );
    const quotes = makeBucket();
    const ctx = makeCtx();

    const response = await worker.fetch(new Request(url), makeEnv({ quotes }), ctx);
    await settle(ctx);

    expect(await response.text()).toBe("backup body");
    expect(quotes.put).not.toHaveBeenCalled();
    expect(cachePut).not.toHaveBeenCalled();
  });

  it("still serves the response when the shared write fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(
      new Response("fresh body", {
        status: 200,
        headers: { "cache-control": "public, max-age=900" }
      })
    );
    const quotes = makeBucket();
    quotes.put.mockRejectedValue(new Error("R2 down"));
    const ctx = makeCtx();

    const response = await worker.fetch(new Request(url), makeEnv({ quotes }), ctx);
    await settle(ctx);

    expect(await response.text()).toBe("fresh body");
    expect(cachePut).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith("Shared cache write failed", expect.any(Error));
    logged.mockRestore();
  });

  it("falls through to the API when the shared read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(new Response("fresh body", { status: 200 }));
    const quotes = makeBucket();
    quotes.get.mockRejectedValue(new Error("R2 down"));

    const response = await worker.fetch(new Request(url), makeEnv({ quotes }), makeCtx());

    expect(response.status).toBe(200);
    expect(computeMock).toHaveBeenCalledTimes(1);
  });

  it("falls through to the API when the dataset check fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    computeMock.mockResolvedValue(new Response("fresh body", { status: 200 }));
    const quotes = await bucketWith(5 * 60 * MINUTE, 6 * 60 * MINUTE);
    quotes.head.mockRejectedValue(new Error("R2 down"));

    const response = await worker.fetch(new Request(url), makeEnv({ quotes }), makeCtx());

    expect(response.headers.get("x-edge-cache")).toBe("MISS");
    expect(computeMock).toHaveBeenCalledTimes(1);
  });
});
