import { compute } from "../src/compute";
import type { Env } from "../src/env";
const LIVE = "https://charts-api.stockindicators.dev";
type L = { endpoint: string; parameters: { paramName: string; defaultValue: number }[] };
const H = ["content-type", "cache-control", "x-quotes-as-of"];
let runs = 0;
export default {
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext) {
    const isolateRun = ++runs;
    const live = async (r: string) => fetch(LIVE + r);
    const l = await live("/indicators");
    if (l.status !== 200) { console.log(JSON.stringify({ probe: "760b", liveStatus: l.status })); return; }
    const s = ((await l.json()) as L[]).map(({ endpoint, parameters }) => new URL(endpoint).pathname.replaceAll("/", "") + "?" + parameters.map((p) => `${p.paramName}=${p.defaultValue}`).join("&"));
    const routes = ["/quotes", "/indicators", "/RSI?lookbackPeriods=14", "/BETA?lookbackPeriods=50", "/RSI?lookbackPeriods=-1"];
    for (let i = 0; i < s.length; i += 20) routes.push("/indicators/batch?" + s.slice(i, i + 20).map((x) => "s=" + encodeURIComponent(x)).join("&"));
    let same = 0; const different: unknown[] = []; let asOf = "";
    for (const r of routes) {
      const [a, b] = [await live(r), await compute(new URL(LIVE + r), env, ctx)];
      const [x, y] = [await a.text(), await b.text()];
      if (r === "/quotes") asOf = b.headers.get("x-quotes-as-of") ?? "none";
      const h = H.filter((n) => n !== "cache-control" && a.headers.get(n) !== b.headers.get(n));
      if (a.status === b.status && x === y && h.length === 0) same++;
      else { let at = 0; while (at < x.length && x[at] === y[at]) at++; different.push([r.slice(0, 60), a.status, b.status, h.join(), at, x.slice(at - 30, at + 50), y.slice(at - 30, at + 50)]); }
    }
    console.log(JSON.stringify({ probe: "760b", isolateRun, indicators: s.length, requests: routes.length, same, differentCount: different.length, different: JSON.stringify(different).slice(0, 3000), asOf }));
  }
};
