import { test, expect } from "@playwright/test";
import { watchErrors, play, state, project, pixels, rgbs, lum, percentile, diffFraction, box } from "./helpers";

test("night in 1915: 48 searchlight beams in the fog, 10,000+ novagems shimmer", async ({ page }, info) => {
  const errors = watchErrors(page);
  await play(page);
  expect((await state(page)).beams, "no beams by day").toBe(0);
  await page.keyboard.press("KeyT"); await page.keyboard.press("KeyT");
  await page.waitForTimeout(3000);
  const s = await state(page);
  expect(s.time).toBe("night");
  expect(s.era).toBe("1915");
  expect(s.beams, "all 48 scintillator beams").toBe(48);
  expect(s.gems, "novagems").toBeGreaterThanOrEqual(10000);

  // beams read as bright streaks across the upper sky
  const vp = page.viewportSize()!;
  const px = rgbs(await pixels(page, { x: 0, y: 0, width: vp.width, height: Math.round(vp.height * 0.4) }, 200)).map(lum);
  const med = percentile(px, 0.5);
  const streak = px.filter((l) => l > med + 0.08).length / px.length;
  expect(streak, "beams visible in the sky").toBeGreaterThan(0.02);

  const col = await project(page, 0, 68, 14);
  const clip = box(page, col.x, col.y, 70, 70);
  const a = await pixels(page, clip, 70);
  await page.waitForTimeout(350);
  expect(diffFraction(a, await pixels(page, clip, 70)), "gems shimmer").toBeGreaterThan(0.005);
  await page.screenshot({ path: `shots/f5-night-${info.project.name}.png` });
  expect(errors).toEqual([]);
});
