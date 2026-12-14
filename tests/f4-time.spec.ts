import { test, expect, type Page } from "@playwright/test";
import { watchErrors, play, state, project, pixels, mean, rgbs, lum, percentile, diffFraction, box, world } from "./helpers";

const label = (page: Page) => page.getByTestId("time-label");

async function sky(page: Page) {
  const vp = page.viewportSize()!;
  const px = rgbs(await pixels(page, { x: 0, y: 0, width: vp.width, height: Math.round(vp.height * 0.12) }));
  return { lum: percentile(px.map(lum), 0.5), blue: percentile(px.map(([r, g, b]) => b - Math.max(r, g)), 0.5), all: mean(await pixels(page, { x: 0, y: 0, width: vp.width, height: Math.round(vp.height * 0.12) })) };
}

test("T cycles golden → blue → night; night looks like the 1915 night photos", async ({ page }, info) => {
  const errors = watchErrors(page);
  await play(page);
  await expect(page.getByRole("button", { name: /time/i })).toBeVisible();

  const g = await state(page);
  expect(g.time).toBe("golden");
  await expect(label(page)).toContainText(/golden/i);
  const skyG = await sky(page);

  await page.keyboard.press("KeyT");
  await expect(label(page)).toContainText(/blue/i);
  await page.waitForTimeout(2500);
  const b = await state(page);
  const skyB = await sky(page);
  expect(b.time).toBe("blue");
  expect(b.sun.elevation, "sun goes down").toBeLessThan(g.sun.elevation);
  expect(b.lamps, "lamps come on").toBeGreaterThan(g.lamps);
  expect(Math.abs(skyB.all.lum - skyG.all.lum) + Math.abs(skyB.all.b - skyG.all.b), "sky changes").toBeGreaterThan(0.08);

  await page.keyboard.press("KeyT");
  await expect(label(page)).toContainText(/night/i);
  await page.waitForTimeout(2500);
  const n = await state(page);
  expect(n.time).toBe("night");
  expect(n.sun.intensity, "no sun at night").toBeLessThan(0.05);
  expect(n.lamps).toBeGreaterThan(0.5);
  await page.screenshot({ path: `shots/f4-night-${info.project.name}.png` });

  // tower glows bright white, not matte cream (front face of the base block)
  const face = await project(page, 0, 38, 19.3);
  const t = mean(await pixels(page, box(page, face.x, face.y, 40, 40)));
  expect(t.lum, "tower is bright").toBeGreaterThan(0.72);
  expect(t.sat, "tower is white, not cream").toBeLessThan(0.22);

  // soft halo: sky right next to the crown is brighter than sky further out
  const near = await project(page, 16, 100, 0), far = await project(page, 70, 100, 0);
  const hNear = mean(await pixels(page, box(page, near.x, near.y, 14, 14))).lum;
  const hFar = mean(await pixels(page, box(page, far.x, far.y, 14, 14))).lum;
  expect(hNear, "halo around the tower").toBeGreaterThan(hFar * 1.3 + 0.02);

  // sky near-black, not saturated blue
  const skyN = await sky(page);
  expect(skyN.lum, "night sky is near-black").toBeLessThan(0.08);
  expect(skyN.blue, "not saturated blue").toBeLessThan(0.1);

  // purple haze down at the beam bases (above the scintillator, just over the skyline)
  const [sx, sz] = world.scintillator.pos;
  const base = await project(page, sx, 90, sz); // 40 m is hidden behind the colonnade from every garden spot
  const haze = mean(await pixels(page, box(page, base.x, base.y, 60, 30)));
  expect(haze.r > haze.g * 1.08 && haze.b > haze.g * 1.08, "haze is purple").toBe(true);
  expect(haze.lum, "haze is lighter than the sky above").toBeGreaterThan(skyN.lum + 0.03);

  // novagems shimmer: the colonnade festoons change between frames
  const col = await project(page, 0, 68, 14);
  const clip = box(page, col.x, col.y, 70, 70);
  const a = await pixels(page, clip, 70);
  await page.waitForTimeout(350);
  const c = await pixels(page, clip, 70);
  expect(diffFraction(a, c), "gems visibly shimmer").toBeGreaterThan(0.005);

  await page.keyboard.press("KeyT");
  await expect(label(page)).toContainText(/golden/i);
  expect((await state(page)).time).toBe("golden");
  expect(errors).toEqual([]);
});
