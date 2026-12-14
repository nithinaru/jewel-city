import { test, expect, type Page } from "@playwright/test";
import { watchErrors, waitReady, state, pixels, diffFraction } from "./helpers";

// ?t= pauses the film at that second, so frames can be compared across runs
async function at(page: Page, t: number) {
  await page.goto(`/?film=1&t=${t}`);
  await waitReady(page);
  await page.waitForTimeout(1200);
  return state(page);
}

test("?film=1 plays a fixed, repeatable 20-25 s low camera move", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "filmed at desktop size");
  const errors = watchErrors(page);

  await page.goto("/?film=1");
  await waitReady(page);
  await expect(page.getByRole("heading", { name: "Jewel City, 1915" })).toBeHidden();
  const s0 = await state(page);
  expect(s0.film, "film mode on").not.toBe(null);
  expect(s0.film!.duration).toBeGreaterThanOrEqual(20);
  expect(s0.film!.duration).toBeLessThanOrEqual(25);
  expect(s0.character, "no character in the film").toBe(false);
  await page.waitForTimeout(2000);
  expect((await state(page)).film!.t - s0.film!.t, "it plays").toBeGreaterThan(1);

  const start = await at(page, 0);
  expect(start.era).toBe("2026");
  expect(start.time).toBe("golden");
  expect(start.camera.y, "starts at street level").toBeLessThan(4);

  const mid = await at(page, 9);
  expect(mid.era, "morphed to 1915").toBe("1915");

  // stays low the whole way: no aerial, just a walking-height push toward the tower
  let maxY = 0;
  for (const t of [3, 6, 9, 12, 15, 18]) maxY = Math.max(maxY, (await at(page, t)).camera.y);
  expect(maxY, "stays near street level").toBeLessThan(6);

  const end = await at(page, start.film!.duration - 0.05);
  expect(end.era).toBe("1915");
  expect(end.time, "night has fallen").toBe("night");
  expect(end.camera.y, "ends low, not aerial").toBeLessThan(6);
  expect(end.beams).toBe(48);
  // closer to the tower (origin) than at the start, tilted up so the crown is in frame
  expect(Math.hypot(end.camera.x, end.camera.z), "pushed in toward the tower").toBeLessThan(Math.hypot(start.camera.x, start.camera.z) - 20);
  const vp = page.viewportSize()!;
  const crown = await page.evaluate(() => (window as unknown as { __jc: { project: (x: number, y: number, z: number) => { x: number; y: number } } }).__jc.project(0, 120, 0));
  expect(crown.x, "tower crown on screen").toBeGreaterThan(0);
  expect(crown.x).toBeLessThan(vp.width);
  expect(crown.y, "tower crown on screen").toBeGreaterThan(0);
  expect(crown.y).toBeLessThan(vp.height);

  // deterministic: same frame on two separate loads
  await at(page, 12.5);
  const a = await pixels(page, undefined, 240);
  await at(page, 12.5);
  const b = await pixels(page, undefined, 240);
  expect(diffFraction(a, b, 6), "same frame every run").toBeLessThan(0.005);
  await page.screenshot({ path: "shots/f10-film-desktop.png" });
  expect(errors).toEqual([]);
});
