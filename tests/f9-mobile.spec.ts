import { test, expect } from "@playwright/test";
import { watchErrors, play, state, teleport, dist2d, fps, YAW } from "./helpers";

test("phones: on-screen joystick walks, drag looks, fly button, frame rate holds", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phone controls");
  const errors = watchErrors(page);
  await play(page);
  const stick = page.getByTestId("joystick");
  await expect(stick).toBeVisible();

  await teleport(page, -150, 38, YAW.east);
  await page.waitForTimeout(600);
  const a = await state(page);
  const bb = (await stick.boundingBox())!;
  const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - bb.height * 0.45, { steps: 5 });
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const b = await state(page);
  expect(dist2d(a.player, b.player), "joystick walks").toBeGreaterThan(1.2);
  expect(b.player.x - a.player.x, "pushing up walks forward").toBeGreaterThan(1);

  // a real touch drag on the view (away from the joystick) turns the camera
  const vp = page.viewportSize()!;
  const y0 = b.yaw;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  await touch("touchStart", vp.width * 0.6, vp.height * 0.35);
  for (let i = 1; i <= 8; i++) { await touch("touchMove", vp.width * (0.6 + 0.04 * i), vp.height * 0.35); await page.waitForTimeout(16); }
  await touch("touchEnd", 0, 0);
  await page.waitForTimeout(300);
  const y1 = (await state(page)).yaw;
  expect(Math.abs(Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0))), "drag looks around").toBeGreaterThan(0.3);

  // the fly button takes off, tap again to land
  const flyBtn = page.getByTestId("fly-button");
  await expect(flyBtn).toBeVisible();
  await flyBtn.tap();
  await expect.poll(async () => ((await state(page)) as unknown as { mode: string }).mode, { message: "fly button takes off" }).toBe("glide");
  await page.waitForTimeout(1500);
  expect((await state(page)).player.y, "in the air").toBeGreaterThan(10);
  await flyBtn.tap();
  await expect.poll(async () => ((await state(page)) as unknown as { mode: string }).mode, { message: "lands", timeout: 20_000 }).toBe("walk");

  // proxy for a recent iPhone: this viewport on the test machine's gpu
  const f = await fps(page, 3000);
  console.log(`mobile viewport fps: ${f.toFixed(1)}`);
  expect(f, "30+ fps").toBeGreaterThanOrEqual(30);
  await page.screenshot({ path: "shots/f9-mobile.png" });
  expect(errors).toEqual([]);
});
