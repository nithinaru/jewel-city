// one screenshot of any url on the real gpu. usage: node scripts/snap.mjs "/?time=night" out.png [w] [h] [waitMs] [keys]
// PLAY=1 clicks Play first; HOLD="KeyW,ShiftLeft:1500" holds keys and shoots while they're still down
import { chromium } from "@playwright/test";
const [path = "/", out = "shots/snap.png", w = "1440", h = "900", wait = "800", keys = ""] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await p.goto(`http://localhost:${process.env.PORT || 3100}${path}`);
await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 60000 });
if (process.env.PLAY) { await p.getByRole("button", { name: /play/i }).click(); await p.waitForTimeout(600); }
for (const k of keys.split(",").filter(Boolean)) { await p.keyboard.press(k); await p.waitForTimeout(300); }
await p.waitForTimeout(+wait);
if (process.env.HOLD) {
  const [ks, ms] = process.env.HOLD.split(":");
  for (const k of ks.split(",")) await p.keyboard.down(k);
  await p.waitForTimeout(+ms);
}
await p.screenshot({ path: out });
console.log(out, errs.length ? "errors: " + errs.join(" | ").slice(0, 400) : "errors: none");
await b.close();
