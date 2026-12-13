import { test, expect, type Page } from "@playwright/test";
import { watchErrors, waitReady, state, pixels, diffFraction } from "./helpers";

// ?t= pauses the film at that second, so frames can be compared across runs
async function at(page: Page, t: number) {
  await page.goto(`/?film=1&t=${t}`);
  await waitReady(page);
  await page.waitForTimeout(1200);
  return state(page);
}

test("?film=1 plays a fixed, repeatable 20-25 s camera move", async ({ page }, info) => {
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

  const end = await at(page, start.film!.duration - 0.05);
  expect(end.era).toBe("1915");
  expect(end.time, "night has fallen").toBe("night");
  expect(end.camera.y, "ends up high and wide").toBeGreaterThan(60);
  expect(end.beams).toBe(48);

  // risen past the tower somewhere in the middle
  let maxY = 0;
  for (const t of [11, 13, 15]) maxY = Math.max(maxY, (await at(page, t)).camera.y);
  expect(maxY, "rises up past the tower").toBeGreaterThan(40);

  // deterministic: same frame on two separate loads
  await at(page, 12.5);
  const a = await pixels(page, undefined, 240);
  await at(page, 12.5);
  const b = await pixels(page, undefined, 240);
  expect(diffFraction(a, b, 6), "same frame every run").toBeLessThan(0.005);
  await page.screenshot({ path: "shots/f10-film-desktop.png" });
  expect(errors).toEqual([]);
});
