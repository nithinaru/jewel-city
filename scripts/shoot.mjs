// critic-loop screenshots: fixed camera spots + times, desktop and mobile. usage: node scripts/shoot.mjs [golden,night] [tag]
import { chromium, devices } from "@playwright/test";
const times = (process.argv[2] || "golden,night").split(",");
const tag = process.argv[3] || "look";
const gpu = process.env.SWGL ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ args: gpu });
const views = { desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, mobile: { ...devices["iPhone 15"], deviceScaleFactor: 2 } };
for (const t of times) for (const [name, opts] of Object.entries(views)) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); if (m.type() === "info" || m.type() === "warning") console.log(`  [${m.type()}] ${m.text().slice(0, 160)}`); });
  page.on("pageerror", (e) => errs.push(e.message));
  const t0 = Date.now();
  await page.goto(`http://localhost:3100/?time=${t}${process.env.Q || ""}`);
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 90000 }).catch((e) => {
    console.log(`${t}-${name} never got ready. page errors: ${errs.join(" | ").slice(0, 600) || "none"}`);
    throw e;
  });
  const ready = Date.now() - t0;
  await page.waitForTimeout(2500);
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 1500) requestAnimationFrame(f); else r(Math.round(n / ((performance.now() - s) / 1000))); }; requestAnimationFrame(f); }));
  const renderer = await page.evaluate(() => { const c = document.createElement("canvas").getContext("webgl2"); const d = c.getExtension("WEBGL_debug_renderer_info"); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : "?"; });
  const file = `shots/${tag}-${t}-${name}.png`;
  await page.screenshot({ path: file });
  console.log(`${file}  ready ${ready}ms  ~${fps}fps  gpu: ${renderer}  errors: ${errs.length ? errs.join(" | ").slice(0, 400) : "none"}`);
  await ctx.close();
}
await browser.close();
