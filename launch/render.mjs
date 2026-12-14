// renders reel shots frame by frame into launch/clips/<shot>.mp4: steps the film clock by 1/60 s, waits for two
// real frames, and pipes a jpeg of each straight into ffmpeg (no frame files on disk).
// usage: node launch/render.mjs [shot,shot,...] [baseUrl]
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";

const FPS = 60, HANDLE = 0.3;
// seconds of each shot the cut uses (poster: what's left after the poster hold, from the dissolve on)
export const USE = { rise: 3.1, poster: 1.8, sun: 2.4, palaces: 2.4, pofa: 2.4, crowd: 2.2, ford: 2.4, arch: 2.4, band: 2.2, flight: 3.2, night: 2.4, smith: 2.2, morph: 3.2, end: 3.4 };
const ids = process.argv[2] ? process.argv[2].split(",") : Object.keys(USE);
const base = process.argv[3] ?? "http://localhost:3100";
mkdirSync("launch/clips", { recursive: true });

const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const id of ids) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.goto(`${base}/?film=1&shot=${id}&t=0&q=hi`);
  await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 180000 });
  await p.waitForTimeout(4000);
  const dur = await p.evaluate(() => window.__jc.film.duration);
  const n = Math.round(Math.min(dur, USE[id] + HANDLE) * FPS);
  const raf = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-r", String(FPS), `launch/clips/${id}.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((r, j) => ff.on("close", (c) => (c ? j(new Error(`ffmpeg ${c}`)) : r())));
  // settle the walk cycle on a few frames before the first one
  for (let k = -30; k < 0; k++) { await p.evaluate((t) => window.__jc.filmT(t), 0); await raf(); }
  const t0 = Date.now();
  for (let f = 0; f < n; f++) {
    await p.evaluate((t) => window.__jc.filmT(t), f / FPS);
    await raf();
    const jpg = await p.screenshot({ type: "jpeg", quality: 95 });
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end(); await done;
  console.log(`${id}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await p.close();
}
await b.close();
