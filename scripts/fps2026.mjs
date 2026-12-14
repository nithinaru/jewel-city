// quick fps probe while walking in 2026 (dev server). usage: node scripts/fps2026.mjs [w h]
import { chromium } from "@playwright/test";
const [w = "2560", h = "1440"] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
for (const url of ["/?era=2026", "/?era=2026&spot=tower_of_jewels"]) {
  await p.goto(`http://localhost:${process.env.PORT || 3100}${url}`);
  await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.keyboard.down("KeyW");
  const f = await p.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const t = () => { n++; if (performance.now() - s < 3000) requestAnimationFrame(t); else r((n * 1000) / (performance.now() - s)); }; requestAnimationFrame(t); }));
  await p.keyboard.up("KeyW");
  console.log(url, "fps", f.toFixed(1));
}
await b.close();
