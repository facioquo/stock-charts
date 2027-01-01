import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Env } from "./env";

const { startRuntimeMock } = vi.hoisted(() => ({ startRuntimeMock: vi.fn() }));

vi.mock("./runtime", () => ({ startRuntime: startRuntimeMock }));

const OK = "200\nContent-Type: application/json\nX-Quotes-As-Of: 2026-12-31T05:00:00Z\n\n[1]";

function makeApi() {
  return {
    SetQuotes: vi.fn<(symbol: string, json: string) => void>(),
    Answer: vi.fn<(path: string, query: string, baseUrl: string) => string>(() => OK)
  };
}

/** A bucket whose conditional reads answer without a body when the etag matches, as R2 does. */
function makeEnv(datasets: Record<string, { etag: string; json: string }>) {
  const get = vi.fn((key: string, options?: { onlyIf?: { etagDoesNotMatch?: string } }) => {
    const dataset = datasets[key];

    if (dataset === undefined) {
      return Promise.resolve(null);
    }

    const { etag, json } = dataset;
    return Promise.resolve(
      options?.onlyIf?.etagDoesNotMatch === etag
        ? { etag }
        : { etag, body: json, text: () => Promise.resolve(json) }
    );
  });
  return {
    datasets,
    get,
    env: { QUOTES: { get }, PUBLIC_BASE_URL: "https://api.example/" } as unknown as Env
  };
}

const makeCtx = (waitUntil = vi.fn()) => ({ waitUntil }) as unknown as ExecutionContext;

const stored = () =>
  makeEnv({
    "QQQ-DAILY.json": { etag: "q1", json: "[qqq]" },
    "SPY-DAILY.json": { etag: "s1", json: "[spy]" }
  });

describe("compute", () => {
  let compute: (url: URL, env: Env, ctx: ExecutionContext) => Promise<Response>;
  const url = new URL("https://api.example/indicators/%62atch?s=ADL");

  beforeEach(async () => {
    vi.resetModules();
    startRuntimeMock.mockReset();
    ({ compute } = await import("./compute"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("answers with the API's status, headers, and body", async () => {
    const api = makeApi();
    startRuntimeMock.mockResolvedValue(api);

    const response = await compute(url, stored().env, makeCtx());

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(response.headers.get("x-quotes-as-of")).toBe("2026-12-31T05:00:00Z");
    expect(await response.text()).toBe("[1]");
    expect(api.Answer).toHaveBeenCalledWith("/indicators/batch", "?s=ADL", "https://api.example");
  });

  it("answers 404 for a route the API does not serve", async () => {
    const api = makeApi();
    api.Answer.mockReturnValue("");
    startRuntimeMock.mockResolvedValue(api);

    expect((await compute(url, stored().env, makeCtx())).status).toBe(404);
  });

  it("starts one runtime for concurrent requests and keeps its start alive", async () => {
    startRuntimeMock.mockResolvedValue(makeApi());
    const { env } = stored();
    const waitUntil = vi.fn();

    await Promise.all([compute(url, env, makeCtx(waitUntil)), compute(url, env, makeCtx())]);

    expect(startRuntimeMock).toHaveBeenCalledTimes(1);
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });

  it("starts its own runtime when a shared start never settles", async () => {
    vi.useFakeTimers();
    const pending = new Promise<never>(() => undefined);
    startRuntimeMock.mockReturnValueOnce(pending).mockResolvedValue(makeApi());
    const { env } = stored();

    void compute(url, env, makeCtx());
    const waiting = [compute(url, env, makeCtx()), compute(url, env, makeCtx())];
    await vi.advanceTimersByTimeAsync(5000);

    expect((await Promise.all(waiting)).map(({ status }) => status)).toEqual([200, 200]);
    expect(startRuntimeMock).toHaveBeenCalledTimes(2);
  });

  it("starts again after a failed start", async () => {
    startRuntimeMock.mockRejectedValueOnce(new Error("no memory")).mockResolvedValue(makeApi());
    const { env } = stored();

    await expect(compute(url, env, makeCtx())).rejects.toThrow("no memory");
    expect((await compute(url, env, makeCtx())).status).toBe(200);
  });

  it("starts again after the runtime itself fails", async () => {
    const broken = makeApi();
    broken.Answer.mockImplementation(() => {
      throw new Error("unreachable");
    });
    startRuntimeMock.mockResolvedValueOnce(broken).mockResolvedValue(makeApi());
    const { env } = stored();

    await expect(compute(url, env, makeCtx())).rejects.toThrow("unreachable");
    expect((await compute(url, env, makeCtx())).status).toBe(200);
  });

  it("loads a dataset again only when it changed", async () => {
    const api = makeApi();
    startRuntimeMock.mockResolvedValue(api);
    const { env, datasets } = stored();

    await compute(url, env, makeCtx());
    await compute(url, env, makeCtx());
    expect(api.SetQuotes.mock.calls).toEqual([
      ["QQQ", "[qqq]"],
      ["SPY", "[spy]"]
    ]);

    datasets["QQQ-DAILY.json"] = { etag: "q2", json: "[newer]" };
    await compute(url, env, makeCtx());
    expect(api.SetQuotes).toHaveBeenCalledTimes(3);
    expect(api.SetQuotes).toHaveBeenLastCalledWith("QQQ", "[newer]");
  });

  it("clears a missing or unreadable dataset, then loads it once it is back", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const api = makeApi();
    startRuntimeMock.mockResolvedValue(api);
    const { env, get } = stored();

    get.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("R2 is down"));
    await compute(url, env, makeCtx());
    expect(api.SetQuotes).toHaveBeenCalledTimes(2);
    expect(api.SetQuotes).toHaveBeenCalledWith("QQQ", "");
    expect(api.SetQuotes).toHaveBeenCalledWith("SPY", "");

    await compute(url, env, makeCtx());
    expect(api.SetQuotes).toHaveBeenCalledWith("QQQ", "[qqq]");
    expect(api.SetQuotes).toHaveBeenCalledWith("SPY", "[spy]");
  });

  it("clears a dataset the API cannot parse", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const api = makeApi();
    api.SetQuotes.mockImplementationOnce(() => {
      throw new Error("invalid JSON");
    });
    startRuntimeMock.mockResolvedValue(api);

    expect((await compute(url, stored().env, makeCtx())).status).toBe(200);
    expect(api.SetQuotes).toHaveBeenCalledWith("QQQ", "");
  });
});
