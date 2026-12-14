// usage: node shot.mjs url out [x z yaw] [w h]  -- teleports the walker if x given
import { chromium } from "@playwright/test";
const [path, out, x, z, yaw, w = "1440", h = "900"] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await p.goto(`http://localhost:3100${path}`);
await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 60000 });
if (process.env.PLAY) await p.getByRole("button", { name: /play/i }).click();
await p.waitForTimeout(800);
if (x !== undefined && x !== "-") { await p.evaluate(([x, z, y]) => window.__jc.teleport(x, z, y), [+x, +z, +yaw]); }
if (process.env.DRAG) { // orbit the camera: drag horizontally by DRAG px
  await p.mouse.move(+w / 2, +h / 2); await p.mouse.down();
  for (let k = 1; k <= 20; k++) await p.mouse.move(+w / 2 + (+process.env.DRAG * k) / 20, +h / 2);
  await p.mouse.up();
}
await p.waitForTimeout(+(process.env.WAIT || 1500));
await p.screenshot({ path: out });
console.log(out, errs.length ? errs.join("|").slice(0, 300) : "ok");
await b.close();
