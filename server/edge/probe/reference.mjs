// Records the current API's answers as SHA-256 hashes: node reference.mjs <api origin> <quotes dir> <out.json>
import { createHash } from "node:crypto"; import fs from "node:fs";
const [api, dir, out] = process.argv.slice(2);
const list = await (await fetch(api + "/indicators")).json();
const reqs = list.map(l => new URL(l.endpoint).pathname + "?" + l.parameters.map(p => `${p.paramName}=${p.defaultValue}`).join("&"));
const sel = reqs.map(r => encodeURIComponent(r.replace(/^\//, "").replace("/?", "?")));
for (let i = 0; i < sel.length; i += 20) reqs.push("/indicators/batch?" + sel.slice(i, i + 20).map(s => "s=" + s).join("&"));
reqs.push("/quotes", "/indicators", "/RSI", "/RSI?lookbackPeriods=5", "/SLOPE?lookbackPeriods=50", "/rsi?LOOKBACKPERIODS=14", "/BETA?lookbackPeriods=20&type=Up", "/HURST?lookbackPeriods=500",
  "/indicators/batch?s=ADL&s=nope&s=RSI%3FlookbackPeriods%3Dx&s=RSI", "/indicators/batch", "/PIVOTS?leftSpan=1&rightSpan=1&maxTrendPeriods=1");
const rows = [];
for (const r of [...new Set(reqs)]) { const x = await fetch(api + r); const b = Buffer.from(await x.arrayBuffer()); rows.push([r, x.status, createHash("sha256").update(b).digest("hex"), b.length]); }
fs.writeFileSync(out, JSON.stringify(rows, null, 1)); console.log(rows.length, rows.filter(r => r[1] !== 200).map(r => r[0] + " " + r[1]));
