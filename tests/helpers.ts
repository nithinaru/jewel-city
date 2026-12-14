import { expect, type Page } from "@playwright/test";
import world from "../lib/world.json";
import facts from "../data/facts.json";

export { world, facts };

// yaw convention: forward = (-sin(yaw), 0, -cos(yaw)). yaw 0 faces -z (north, toward the bay)
export const YAW = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 };

export type State = {
  era: "1915" | "2026"; eraT: number; time: "golden" | "blue" | "night";
  player: { x: number; y: number; z: number }; yaw: number; camera: { x: number; y: number; z: number };
  card: string | null; beams: number; gems: number; character: boolean;
  sun: { elevation: number; intensity: number }; lamps: number;
  layers: { palaces: number; marina: number; bridge: number; fineArts: number };
  film: { t: number; duration: number } | null;
  locked: boolean; mode: "walk" | "air" | "glide"; speed: number; pitch: number;
  perf: { fps: number; ms: number; calls: number; tris: number; textures: number; programs: number; dpr: number; tier: number };
};

export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  return errors;
}

export const waitReady = (page: Page, timeout = 30_000) =>
  page.waitForFunction(() => document.body.dataset.ready === "1" && !!(window as unknown as { __jc?: { player?: unknown } }).__jc?.player, null, { timeout });

export async function play(page: Page, url = "/") {
  await page.goto(url);
  await page.getByRole("button", { name: /play/i }).click();
  await expect(page.getByRole("heading", { name: "Jewel City, 1915" })).toBeHidden({ timeout: 15_000 });
  await waitReady(page);
}

export const state = (page: Page): Promise<State> =>
  page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as { __jc: Record<string, unknown> }).__jc, (k, v) => (typeof v === "function" ? undefined : v))));

export const teleport = (page: Page, x: number, z: number, yaw: number) =>
  page.evaluate(([x, z, yaw]) => (window as unknown as { __jc: { teleport: (a: number, b: number, c: number) => void } }).__jc.teleport(x, z, yaw), [x, z, yaw]);

export const inside = (page: Page, x: number, z: number) =>
  page.evaluate(([x, z]) => (window as unknown as { __jc: { inside: (a: number, b: number) => boolean } }).__jc.inside(x, z), [x, z]);

export const project = (page: Page, x: number, y: number, z: number) =>
  page.evaluate(([x, y, z]) => (window as unknown as { __jc: { project: (a: number, b: number, c: number) => { x: number; y: number } } }).__jc.project(x, y, z), [x, y, z]);

export async function hold(page: Page, keys: string[], ms: number) {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
}

export const dist2d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

// real screenshot pixels (downscaled), for checks a user would see
export type Px = { w: number; h: number; d: number[] };
export async function pixels(page: Page, clip?: { x: number; y: number; width: number; height: number }, maxW = 160): Promise<Px> {
  const buf = await page.screenshot(clip ? { clip } : {});
  return page.evaluate(async ([b64, maxW]) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const s = Math.min(1, (maxW as number) / img.width);
    const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d")!; x.drawImage(img, 0, 0, w, h);
    return { w, h, d: Array.from(x.getImageData(0, 0, w, h).data) };
  }, [buf.toString("base64"), maxW] as const);
}

// per-pixel [r,g,b] in 0..1
export function rgbs(p: Px) {
  const out: [number, number, number][] = [];
  for (let i = 0; i < p.d.length; i += 4) out.push([p.d[i] / 255, p.d[i + 1] / 255, p.d[i + 2] / 255]);
  return out;
}
export const lum = ([r, g, b]: [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function mean(p: Px) {
  const px = rgbs(p), m = [0, 0, 0];
  for (const c of px) { m[0] += c[0]; m[1] += c[1]; m[2] += c[2]; }
  const r = m[0] / px.length, g = m[1] / px.length, b = m[2] / px.length;
  return { r, g, b, lum: lum([r, g, b]), sat: (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1e-3, Math.max(r, g, b)) };
}
export function percentile(vals: number[], q: number) {
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}
// share of pixels that changed by more than thr/255 in any channel
export function diffFraction(a: Px, b: Px, thr = 12) {
  let n = 0;
  for (let i = 0; i < a.d.length; i += 4) {
    if (Math.max(Math.abs(a.d[i] - b.d[i]), Math.abs(a.d[i + 1] - b.d[i + 1]), Math.abs(a.d[i + 2] - b.d[i + 2])) > thr) n++;
  }
  return n / (a.d.length / 4);
}
// crop box centered on a screen point, clamped to the viewport
export function box(page: Page, cx: number, cy: number, w: number, h: number) {
  const vp = page.viewportSize()!;
  const x = Math.max(0, Math.min(vp.width - w, cx - w / 2)), y = Math.max(0, Math.min(vp.height - h, cy - h / 2));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
}

// average frames per second over ms, from requestAnimationFrame
export const fps = (page: Page, ms: number) =>
  page.evaluate((ms) => new Promise<number>((res) => {
    let n = 0; const s = performance.now();
    const f = () => { n++; if (performance.now() - s < ms) requestAnimationFrame(f); else res(n / ((performance.now() - s) / 1000)); };
    requestAnimationFrame(f);
  }), ms);

// hero landmark centers in scene meters (from the georeferenced data)
const ring = world.fineArts.ring as number[][];
export const LANDMARKS: Record<string, { x: number; z: number; r: number }> = {
  tower_of_jewels: { x: world.tower.x, z: world.tower.z, r: 19 },
  palace_of_fine_arts: { x: ring.reduce((s, p) => s + p[0], 0) / ring.length, z: ring.reduce((s, p) => s + p[1], 0) / ring.length, r: 60 },
  palace_of_horticulture: { x: world.horticulture.pos[0], z: world.horticulture.pos[1], r: 102 },
  festival_hall: { x: world.festivalHall.pos[0], z: world.festivalHall.pos[1], r: 50 },
  court_of_the_universe: { x: world.court.x, z: world.court.z, r: world.court.r },
};
