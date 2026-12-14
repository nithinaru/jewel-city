import { test, expect, type Page } from "@playwright/test";
import { watchErrors, play, state, teleport, YAW } from "./helpers";

type S = { mode: string; player: { x: number; y: number; z: number }; speed: number; pitch: number };
const st = (page: Page) => state(page) as unknown as Promise<S>;

test("elytra-style glide: F or double jump takes off, dive gains speed, climbing loses it, lands on the ground", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "keyboard; phones use the fly button (f9)");
  const errors = watchErrors(page);
  await play(page);
  const vp = page.viewportSize()!;

  // F takes off from open ground in the south gardens
  await teleport(page, -48, 150, YAW.north);
  await page.waitForTimeout(600);
  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await st(page)).mode, { message: "F takes off" }).toBe("glide");
  let peak = 0;
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(300); peak = Math.max(peak, (await st(page)).player.y); }
  expect(peak, "gets up into the air").toBeGreaterThan(25);

  // gliding level-ish carries you forward
  const a = await st(page);
  await page.waitForTimeout(1500);
  const b = await st(page);
  const flown = Math.hypot(b.player.x - a.player.x, b.player.z - a.player.z);
  expect(flown / 1.5, "glides forward (m/s)").toBeGreaterThan(7);

  // look down (pointer lock) to dive: speed goes up while height goes down
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await expect.poll(async () => (await state(page)).locked).toBe(true);
  const before = await st(page);
  await page.mouse.move(vp.width / 2, vp.height / 2 + 260, { steps: 12 });
  await page.waitForTimeout(1500);
  const dive = await st(page);
  expect(dive.pitch, "nose down").toBeLessThan(-0.3);
  expect(dive.player.y, "losing height in the dive").toBeLessThan(before.player.y - 5);
  expect(dive.speed, "diving gains speed").toBeGreaterThan(before.speed + 2);

  // pull up: climbing bleeds the speed off
  await page.mouse.move(vp.width / 2, vp.height / 2 - 220, { steps: 12 });
  await page.waitForTimeout(1600);
  const climb = await st(page);
  expect(climb.speed, "climbing loses speed").toBeLessThan(dive.speed - 2);

  // F again: stop flying, fall, land on the ground and walk on
  await page.keyboard.press("Escape");
  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await st(page)).mode, { message: "back on the ground", timeout: 20_000 }).toBe("walk");
  expect((await st(page)).player.y, "standing on something").toBeLessThan(60);

  // double jump also takes off
  await teleport(page, -48, 150, YAW.north);
  await page.waitForTimeout(800);
  await page.keyboard.press("Space");
  await page.waitForTimeout(180);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await st(page)).mode, { message: "double jump takes off" }).toBe("glide");
  await page.screenshot({ path: "shots/f13-glide.png" });
  expect(errors).toEqual([]);
});
