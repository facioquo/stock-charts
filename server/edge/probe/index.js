// Gate for facioquo/stock-charts#760: replays the current API's answers inside Cloudflare. No route: a cron starts it, and the results are in its logs.
import { boot } from "./host.js";
import reference from "./reference.json"; import qqq from "./QQQ.txt"; import spy from "./SPY.txt";
const ORIGIN = "https://charts-api.stockindicators.dev";
const hex = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const tick = () => scheduler.wait(1); // the clock only advances across I/O
let runs = 0;
export async function check() {
  const started = Date.now(), cold = runs++ === 0; await tick();
  const t0 = Date.now(); const { api, memory } = await boot(); await tick(); const t1 = Date.now();
  api.SetQuotes("QQQ", qqq); api.SetQuotes("SPY", spy); await tick(); const t2 = Date.now();
  const bad = [], slow = []; let n = 0;
  for (const [url, status, hash, length] of reference) {
    const u = new URL(url, ORIGIN), a = Date.now();
    const answer = api.Answer(decodeURIComponent(u.pathname), u.search, ORIGIN); await tick();
    slow.push([Date.now() - a, url.slice(0, 40)]);
    const cut = answer.indexOf("\n"), [s] = answer.slice(0, cut).split("|"), body = answer.slice(cut + 1); n++;
    if (+s !== status || await hex(body) !== hash) bad.push([url.slice(0, 80), status, s, length, body.length, body.slice(0, 120)]);
  }
  slow.sort((a, b) => b[0] - a[0]);
  return { probe: "760", cold, runs, checked: n, bad, bootMs: t1 - t0, quotesMs: t2 - t1, totalMs: Date.now() - started, memoryMB: memory() / 1048576, slow: slow.slice(0, 6), medianMs: slow[slow.length >> 1][0] };
}
export default {
  async scheduled() { console.log(JSON.stringify(await check())); }
};
