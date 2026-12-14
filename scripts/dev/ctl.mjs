import { chromium } from "@playwright/test";
const b = await chromium.launch({ channel: process.env.CH || undefined, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on("console", (m) => { const t = m.text(); if (m.type() === "error" || t.startsWith("[jc]")) console.log(m.type(), t.slice(0, 300)); });
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto("http://localhost:3100/");
await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 90000 });
await p.getByRole("button", { name: /play/i }).click();
await p.waitForTimeout(1500);
const st = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__jc)));
let s = await st(); console.log("start", s.player, s.yaw, s.mode);
await p.screenshot({ path: "shots/v2-spawn.png" });
await p.mouse.click(720, 450);
await p.waitForTimeout(300);
console.log("locked", (await st()).locked);
await p.mouse.move(820, 450, { steps: 10 });
await p.waitForTimeout(200);
console.log("yaw after mouse", (await st()).yaw);
await p.keyboard.down("KeyW"); await p.waitForTimeout(1000); await p.keyboard.up("KeyW");
s = await st(); console.log("after 1s W", s.player);
await p.keyboard.down("Shift"); await p.keyboard.down("KeyW"); await p.waitForTimeout(1000); await p.keyboard.up("KeyW"); await p.keyboard.up("Shift");
s = await st(); console.log("after 1s sprint", s.player);
await p.keyboard.press("KeyF");
for (let i = 0; i < 8; i++) { await p.waitForTimeout(500); s = await st(); console.log("fly", i, s.mode, s.player.y.toFixed(1), s.speed.toFixed(1)); }
await p.screenshot({ path: "shots/v2-fly.png" });
// dive
await p.mouse.move(820, 700, { steps: 10 });
for (let i = 0; i < 8; i++) { await p.waitForTimeout(500); s = await st(); console.log("dive", i, s.mode, s.player.y.toFixed(1), s.speed.toFixed(1), s.pitch.toFixed(2)); }
await b.close();
