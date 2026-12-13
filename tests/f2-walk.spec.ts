import { test, expect } from "@playwright/test";
import { watchErrors, play, state, teleport, inside, hold, dist2d, YAW } from "./helpers";

test("walk, run, look around; camera follows smoothly and stays out of walls", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "keyboard + mouse controls are desktop (phones: f9)");
  const errors = watchErrors(page);
  await play(page);

  // open asphalt on the avenue of palms, facing east along it
  await teleport(page, -150, 38, YAW.east);
  await page.waitForTimeout(600);
  const a = await state(page);
  await hold(page, ["KeyW"], 1500);
  await page.waitForTimeout(300);
  const b = await state(page);
  const walk = dist2d(a.player, b.player);
  expect(walk, "W walks").toBeGreaterThan(1.5);
  expect(b.player.x - a.player.x, "walks the way it faces").toBeGreaterThan(walk * 0.8);

  await teleport(page, -150, 38, YAW.east);
  await page.waitForTimeout(600);
  const c = await state(page);
  await hold(page, ["Shift", "KeyW"], 1500);
  await page.waitForTimeout(300);
  const run = dist2d(c.player, (await state(page)).player);
  expect(run / walk, "shift runs clearly faster").toBeGreaterThan(1.6);

  // arrows work too
  const d0 = await state(page);
  await hold(page, ["ArrowUp"], 800);
  expect(dist2d(d0.player, (await state(page)).player), "arrow keys walk").toBeGreaterThan(0.6);

  // mouse drag looks around
  const vp = page.viewportSize()!;
  const y0 = (await state(page)).yaw;
  await page.mouse.move(vp.width / 2, vp.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(vp.width / 2 + i * 30, vp.height / 2);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const dy = Math.abs(Math.atan2(Math.sin((await state(page)).yaw - y0), Math.cos((await state(page)).yaw - y0)));
  expect(dy, "drag turns the view").toBeGreaterThan(0.3);

  // smooth follow: no camera jumps while walking
  await teleport(page, -150, 38, YAW.east);
  await page.waitForTimeout(600);
  await page.keyboard.down("KeyW");
  const cams: { x: number; y: number; z: number }[] = await page.evaluate(() => new Promise((res) => {
    const out: { x: number; y: number; z: number }[] = []; const s = performance.now();
    const f = () => { const c = (window as unknown as { __jc: { camera: { x: number; y: number; z: number } } }).__jc.camera; out.push({ ...c }); if (performance.now() - s < 1500) requestAnimationFrame(f); else res(out); };
    requestAnimationFrame(f);
  }));
  await page.keyboard.up("KeyW");
  let maxStep = 0;
  for (let i = 1; i < cams.length; i++) maxStep = Math.max(maxStep, Math.hypot(cams[i].x - cams[i - 1].x, cams[i].y - cams[i - 1].y, cams[i].z - cams[i - 1].z));
  expect(maxStep, "camera moves in small steps, no snapping").toBeLessThan(0.6);

  // back against the palace of liberal arts' south wall (z = 20.9), facing away from it:
  // a naive chase camera would sit inside the building
  expect(await inside(page, -150, 15), "wall collider exists").toBe(true);
  await teleport(page, -150, 23, YAW.south);
  await page.waitForTimeout(1200);
  const samples: boolean[] = [];
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(vp.width / 2, vp.height / 2); await page.mouse.down();
    await page.mouse.move(vp.width / 2 + 120, vp.height / 2, { steps: 4 }); await page.mouse.up();
    await page.waitForTimeout(150);
    const s = await state(page);
    samples.push(await inside(page, s.camera.x, s.camera.z));
  }
  expect(samples.filter(Boolean).length, "camera never inside a building").toBe(0);
  await page.screenshot({ path: "shots/f2-desktop.png" });
  expect(errors).toEqual([]);
});
