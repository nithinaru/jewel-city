import { test, expect, type Page } from "@playwright/test";
import { watchErrors, waitReady, state, pixels, diffFraction } from "./helpers";

// ?t= pauses the film at that second, so frames can be compared across runs
async function at(page: Page, t: number) {
  await page.goto(`/?film=1&t=${t}`);
  await waitReady(page);
  await page.waitForTimeout(1200);
  return state(page);
}
const onScreen = async (page: Page, x: number, y: number, z: number) => {
  const vp = page.viewportSize()!;
  const p = await page.evaluate(([x, y, z]) => (window as unknown as { __jc: { project: (x: number, y: number, z: number) => { x: number; y: number } } }).__jc.project(x, y, z), [x, y, z]);
  return p.x > 0 && p.x < vp.width && p.y > 0 && p.y < vp.height;
};

test("?film=1: palace of fine arts 2026 → same shot morphs to 1915 → take off and glide → night on the tower, bay behind; repeatable", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "filmed at desktop size");
  const errors = watchErrors(page);

  await page.goto("/?film=1");
  await waitReady(page);
  await expect(page.getByRole("heading", { name: "Jewel City, 1915" })).toBeHidden();
  const s0 = await state(page);
  expect(s0.film, "film mode on").not.toBe(null);
  expect(s0.film!.duration).toBeGreaterThanOrEqual(20);
  expect(s0.film!.duration).toBeLessThanOrEqual(25);
  await page.waitForTimeout(2000);
  expect((await state(page)).film!.t - s0.film!.t, "it plays").toBeGreaterThan(1);

  // low across the fine arts lagoon in the 2026 marina at golden hour, the rotunda in frame
  const ROT = [-624.5, 25, -131.9] as const;
  const start = await at(page, 0.5);
  expect(start.era).toBe("2026");
  expect(start.time).toBe("golden");
  expect(start.camera.y, "starts at street level").toBeLessThan(4);
  expect(await onScreen(page, ...ROT), "palace of fine arts in the opening shot").toBe(true);

  // the same shot, morphed to 1915: still low, still on the rotunda
  const risen = await at(page, 5.6);
  expect(risen.era, "morphed to 1915").toBe("1915");
  expect(risen.eraT).toBeGreaterThan(0.99);
  expect(risen.camera.y, "still low as the fair rises").toBeLessThan(4);
  expect(await onScreen(page, ...ROT), "same building after the morph").toBe(true);

  // takes off and glides over the fair, with the fairgoer in the shot
  const fly = await at(page, 9.5);
  expect(fly.camera.y, "airborne over the fair").toBeGreaterThan(20);
  expect(fly.character, "the fairgoer is flying in the shot").toBe(true);
  expect(fly.time).toBe("golden");

  // night falls; ends on the floodlit tower with the beams, the bay + the strait behind
  const end = await at(page, start.film!.duration - 0.05);
  expect(end.era).toBe("1915");
  expect(end.time, "night has fallen").toBe("night");
  expect(end.beams).toBe(48);
  expect(await onScreen(page, 0, 120, 0), "tower crown in frame").toBe(true);
  expect(await onScreen(page, 0, 20, 0), "tower base in frame").toBe(true);
  expect(await onScreen(page, -900, 0, -900), "the bay behind the tower").toBe(true);
  // camera is on the far side of the tower from the golden gate, so the gate sits behind it
  const toGate = { x: -3000, z: -2000 };
  expect(end.camera.x * toGate.x + end.camera.z * toGate.z, "looking past the tower toward the gate").toBeLessThan(0);

  // deterministic: same frame on two separate loads
  await at(page, 12.5);
  const a = await pixels(page, undefined, 240);
  await at(page, 12.5);
  const b = await pixels(page, undefined, 240);
  expect(diffFraction(a, b, 6), "same frame every run").toBeLessThan(0.01);
  await page.screenshot({ path: "shots/f10-film-desktop.png" });
  expect(errors).toEqual([]);
});
