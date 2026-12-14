// dev probe: node scripts/probe.mjs "<url>" "<js to eval after ready (async ok)>"
import { chromium } from "@playwright/test";
const [path = "/?era=1915", code = "1"] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +(process.env.W || 1440), height: +(process.env.H || 900) }, deviceScaleFactor: +(process.env.DPR || 1) });
p.on("console", (m) => { const t = m.text(); if (m.type() === "error" || t.startsWith("[jc]")) console.log(m.type(), t.slice(0, 300)); });
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto(`http://localhost:${process.env.PORT || 3100}${path}`);
await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 90000 });
const r = await p.evaluate(`(async () => { const jc = window.__jc; const sleep = (ms) => new Promise(r => setTimeout(r, ms)); ${code} })()`);
console.log(JSON.stringify(r, null, 1));
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
await b.close();
