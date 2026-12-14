import { test, expect, type Page } from "@playwright/test";
import { watchErrors, play, state, teleport, YAW } from "./helpers";

type S = { model: string; pose: string; lantern: number; character: boolean };
const st = (page: Page) => state(page) as unknown as Promise<S>;

test("a rigged, animated 1915 fairgoer with idle / walk / run / glide; a lantern lights the way at night", async ({ page }, info) => {
  const errors = watchErrors(page);
  await play(page);
  await expect.poll(async () => (await st(page)).model, { message: "rigged character loaded", timeout: 15_000 }).toBe("rigged");
  expect((await st(page)).character).toBe(true);
  expect((await st(page)).pose).toBe("idle");
  if (info.project.name === "desktop") {
    await teleport(page, -150, 38, YAW.east);
    await page.waitForTimeout(400);
    await page.keyboard.down("KeyW");
    await expect.poll(async () => (await st(page)).pose, { message: "walk animation" }).toBe("walk");
    await page.keyboard.down("Shift");
    await expect.poll(async () => (await st(page)).pose, { message: "run animation" }).toBe("run");
    await page.keyboard.up("Shift"); await page.keyboard.up("KeyW");
    await page.keyboard.press("KeyF");
    await expect.poll(async () => (await st(page)).pose, { message: "glide pose" }).toBe("glide");
  }
  expect((await st(page)).lantern, "no lantern in daylight").toBeLessThan(0.05);

  await page.goto("/?time=night");
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  expect((await st(page)).lantern, "the lantern is lit at night").toBeGreaterThan(1);
  await page.screenshot({ path: `shots/f15-night-${info.project.name}.png` });
  expect(errors).toEqual([]);
});
