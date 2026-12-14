import { test, expect } from "@playwright/test";
import { watchErrors, play, state, pixels, diffFraction } from "./helpers";

test("E morphs the world 1915 ↔ 2026 in 2-3 s with no loading pause", async ({ page }, info) => {
  const errors = watchErrors(page);
  await play(page);
  await expect(page.getByRole("button", { name: /era/i })).toBeVisible();
  const label = page.getByTestId("era-label");
  await expect(label).toContainText("1915");
  let s = await state(page);
  expect(s.era).toBe("1915");
  expect(s.layers.palaces).toBeGreaterThan(0.99);
  expect(s.layers.marina).toBeLessThan(0.01);
  expect(s.layers.bridge, "no golden gate bridge in 1915").toBeLessThan(0.01);
  expect(s.layers.fineArts).toBeGreaterThan(0.99);
  const shot1915 = await pixels(page);

  // track the morph frame by frame, plus any big downloads during it
  let bytes = 0;
  page.on("response", async (r) => { const l = Number(r.headers()["content-length"] || 0); bytes += l; });
  const track = page.evaluate(() => new Promise<{ t: number; eraT: number; gap: number }[]>((res) => {
    const out: { t: number; eraT: number; gap: number }[] = []; const s = performance.now(); let last = s;
    const f = () => { const now = performance.now(); out.push({ t: now - s, eraT: (window as unknown as { __jc: { eraT: number } }).__jc.eraT, gap: now - last }); last = now; if (now - s < 4500) requestAnimationFrame(f); else res(out); };
    requestAnimationFrame(f);
  }));
  await page.keyboard.press("KeyE");
  const frames = await track;
  const start = frames.find((f) => f.eraT < 0.99)?.t ?? 0;
  const end = frames.find((f) => f.eraT < 0.01)?.t ?? Infinity;
  expect(end - start, "morph takes about 2-3 s").toBeGreaterThan(1500);
  expect(end - start).toBeLessThan(3500);
  expect(frames.some((f) => f.eraT > 0.2 && f.eraT < 0.8), "it's a morph, not a cut").toBe(true);
  expect(Math.max(...frames.slice(1).map((f) => f.gap)), "no hitch (longest frame)").toBeLessThan(100);
  expect(bytes, "nothing big downloaded mid-morph").toBeLessThan(200_000);

  await expect(label).toContainText("2026");
  s = await state(page);
  expect(s.era).toBe("2026");
  expect(s.layers.marina, "modern marina is there").toBeGreaterThan(0.99);
  expect(s.layers.palaces, "palaces gone").toBeLessThan(0.01);
  expect(s.layers.bridge, "golden gate bridge in 2026").toBeGreaterThan(0.99);
  expect(s.layers.fineArts, "palace of fine arts survives").toBeGreaterThan(0.99);
  await page.screenshot({ path: `shots/f6-2026-${info.project.name}.png` });
  expect(diffFraction(shot1915, await pixels(page)), "the world visibly changed").toBeGreaterThan(0.1);

  await page.keyboard.press("KeyE");
  await page.waitForTimeout(3500);
  s = await state(page);
  expect(s.era).toBe("1915");
  expect(s.layers.palaces).toBeGreaterThan(0.99);
  expect(s.layers.bridge).toBeLessThan(0.01);
  expect(s.layers.fineArts).toBeGreaterThan(0.99);

  // time of day changes without a hitch either
  const tframes = page.evaluate(() => new Promise<number>((res) => {
    let worst = 0; const s = performance.now(); let last = s;
    const f = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (now - s < 3500) requestAnimationFrame(f); else res(worst); };
    requestAnimationFrame(f);
  }));
  await page.keyboard.press("KeyT");
  expect(await tframes, "time switch: no hitch (longest frame)").toBeLessThan(100);

  // switching era while standing where a 2026 house will be: you end up outside it, not in a wall
  const house = { x: -211.7, z: 131.5 };
  await page.evaluate(([x, z]) => (window as unknown as { __jc: { teleport: (a: number, b: number, c: number) => void } }).__jc.teleport(x, z, 0), [house.x, house.z]);
  await page.waitForTimeout(500);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(3500);
  s = await state(page);
  expect(s.era).toBe("2026");
  const inWall = await page.evaluate(([x, z]) => (window as unknown as { __jc: { inside: (a: number, b: number) => boolean } }).__jc.inside(x, z), [s.player.x, s.player.z]);
  expect(inWall, "moved to the nearest safe spot").toBe(false);
  expect(Math.hypot(s.player.x - house.x, s.player.z - house.z), "only nudged, not teleported away").toBeLessThan(30);
  expect(errors).toEqual([]);
});
