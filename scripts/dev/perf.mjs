// profile fixed views on a prod build: fps + draw calls + triangles + textures + programs.
// usage: node scripts/dev/perf.mjs [baseUrl]   (W/H/DPR env for viewport)
import { chromium } from "@playwright/test";
const base = process.argv[2] || "http://localhost:3101";
const W = +(process.env.W || 1512), H = +(process.env.H || 945), DPR = +(process.env.DPR || 2);
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
p.on("pageerror", (e) => console.log("pageerror", e.message));
const views = [
  ["spawn 1915", "/?era=1915", null],
  ["avenue walk 1915", "/?era=1915", "walk:-200,38,-1.5708"],
  ["fly 1915", "/?era=1915", "fly:-48,150,0"],
  ["night 1915", "/?era=1915&time=night", null],
  ["ford hall 1915", "/?era=1915&spot=ford-line", null],
  ["2026 street", "/?era=2026", null],
  ["fly 2026", "/?era=2026", "fly:-48,150,0"],
];
const rows = [];
for (const [name, url, act] of views) {
  await p.goto(base + url);
  await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 90000 });
  await p.waitForTimeout(2500);
  if (act) {
    const [kind, xyz] = act.split(":"); const [x, z, yaw] = xyz.split(",").map(Number);
    await p.evaluate(([x, z, yaw]) => window.__jc.teleport(x, z, yaw), [x, z, yaw]);
    await p.waitForTimeout(400);
    if (kind === "walk") await p.keyboard.down("KeyW");
    if (kind === "fly") { await p.keyboard.press("KeyF"); await p.waitForTimeout(2500); }
  }
  const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 4000) requestAnimationFrame(f); else res(n / ((performance.now() - s) / 1000)); }; requestAnimationFrame(f); }));
  const perf = await p.evaluate(() => window.__jc.perf);
  if (act?.startsWith("walk")) await p.keyboard.up("KeyW");
  rows.push({ view: name, fps: +fps.toFixed(1), calls: perf.calls, tris: Math.round(perf.tris / 1000) + "k", tex: perf.textures, progs: perf.programs, dpr: perf.dpr, tier: perf.tier });
}
console.table(rows);
await b.close();
