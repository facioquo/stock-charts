// Checks that the edge Worker answers every catalog indicator exactly as the library does on
// native .NET (server/reference-answers.cs), given the same generated quotes. Needs
// server/edge/dotnet, built by `pnpm run edge:build-api`.

import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

interface Answer {
  status: number;
  headers: Record<string, string>;
  body: string;
}

interface Listing {
  uiid: string;
  endpoint: string;
  parameters: { paramName: string; defaultValue: number }[];
}

const root = path.resolve(import.meta.dirname, "..");
const edgeDir = path.join(root, "server/edge");
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "edge-check-"));
const BATCH_SIZE = 20;
const WORKER_PORT = 5872;
const PUBLIC_URL = "https://charts-api.stockindicators.dev";
/** Headers the Worker passes on from the API as they are. */
const HEADERS = ["content-type", "cache-control", "x-quotes-as-of"];

/** A year and a half of weekday bars that rise, fall, and gap, the same on every run. */
function bars(start: number, seed: number): Record<string, number | string>[] {
  let state = seed;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const round = (value: number) => Math.round(value * 100) / 100;
  let close = start;

  return Array.from({ length: 560 }, (_, day) => new Date(Date.UTC(2025, 0, 1 + day, 5)))
    .filter((date) => date.getUTCDay() % 6 !== 0)
    .map((date) => {
      const open = round(close * (0.99 + random() * 0.02));
      close = round(open * (0.975 + random() * 0.052));
      return {
        Timestamp: date.toISOString().replace(".000Z", "Z"),
        Open: open,
        High: round(Math.max(open, close) * (1 + random() * 0.01)),
        Low: round(Math.min(open, close) * (1 - random() * 0.01)),
        Close: close,
        Volume: Math.round(1e6 + random() * 9e6)
      };
    });
}

const quotes = { QQQ: JSON.stringify(bars(500, 7)), SPY: JSON.stringify(bars(600, 11)) };

const wrangler = (...args: string[]) => ["exec", "wrangler", ...args, "--persist-to", tempDir];

async function waitFor(url: string, child: ChildProcess): Promise<void> {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) throw new Error(`The server for ${url} exited`);
    const answered = await fetch(url).then(
      (response) => response.ok,
      () => false
    );
    if (answered) return;
    await delay(500);
  }
  throw new Error(`${url} did not answer`);
}

/** The library's own answers, computed without the Worker or WebAssembly. */
function referenceAnswers(routes: string[]): Answer[] {
  const [input, output] = [path.join(tempDir, "routes.json"), path.join(tempDir, "answers.json")];
  fs.writeFileSync(input, JSON.stringify({ baseUrl: PUBLIC_URL, quotes, routes }));
  execFileSync("dotnet", ["run", "server/reference-answers.cs", input, output], {
    cwd: root,
    stdio: "inherit"
  });
  return JSON.parse(fs.readFileSync(output, "utf8")) as Answer[];
}

const comparable = ({ status, headers, body }: Answer): string[] => [
  String(status),
  ...HEADERS.map((name) => `${name}: ${headers[name] ?? ""}`),
  body
];

let worker: ChildProcess | undefined;

try {
  for (const [symbol, json] of Object.entries(quotes)) {
    const name = `${symbol}-DAILY.json`;
    const file = path.join(tempDir, name);
    fs.writeFileSync(file, json);
    execFileSync(
      "pnpm",
      wrangler("r2", "object", "put", `stock-charts-quotes/${name}`, "--local", "--file", file),
      { cwd: edgeDir, stdio: "ignore" }
    );
  }

  worker = spawn("pnpm", wrangler("dev", "--ip", "127.0.0.1", "--port", String(WORKER_PORT)), {
    cwd: edgeDir,
    detached: true,
    stdio: ["ignore", "ignore", "inherit"]
  });

  const workerUrl = `http://127.0.0.1:${String(WORKER_PORT)}`;
  await waitFor(workerUrl, worker);

  const listings = (await (await fetch(`${workerUrl}/indicators`)).json()) as Listing[];
  const selections = listings.map(({ endpoint, parameters }) => {
    const query = parameters.map((p) => `${p.paramName}=${String(p.defaultValue)}`).join("&");
    return `${new URL(endpoint).pathname.replaceAll("/", "")}?${query}`;
  });

  // Batches keep the run under the Worker's per-minute limit on computed selections.
  const routes = ["/quotes", "/indicators", "/RSI?lookbackPeriods=14", "/BETA?lookbackPeriods=50"];
  routes.push("/RSI?lookbackPeriods=-1", "/RSI?lookbackPeriods=x");

  for (let i = 0; i < selections.length; i += BATCH_SIZE) {
    const batch = selections.slice(i, i + BATCH_SIZE);
    routes.push(`/indicators/batch?${batch.map((s) => `s=${encodeURIComponent(s)}`).join("&")}`);
  }

  const reference = referenceAnswers(routes);
  const different: string[] = [];

  for (const [i, route] of routes.entries()) {
    const response = await fetch(workerUrl + route);
    const expected = comparable(reference[i] ?? { status: 0, headers: {}, body: "" });
    const actual = comparable({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text()
    });
    const index = expected.findIndex((value, part) => value !== actual[part]);

    if (index >= 0) {
      const [want = "", got = ""] = [expected[index], actual[index]];
      let at = 0;
      while (want[at] === got[at]) at++;
      at = Math.max(0, at - 40);
      different.push(
        `${route.slice(0, 100)}\n  library: ${want.slice(at, at + 120)}\n  worker:  ${got.slice(at, at + 120)}`
      );
    }
  }

  if (selections.length === 0) throw new Error("The catalog is empty");
  if (different.length > 0) throw new Error(`Answers differ:\n${different.join("\n")}`);
  console.log(
    `The Worker matches the library for ${String(selections.length)} indicators and ${String(routes.length)} requests`
  );
} finally {
  if (worker?.pid !== undefined && worker.exitCode === null && worker.signalCode === null) {
    process.kill(-worker.pid);
  }
  await delay(500);
  fs.rmSync(tempDir, { recursive: true, force: true });
}
