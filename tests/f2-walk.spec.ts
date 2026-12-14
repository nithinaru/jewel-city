import { test, expect, type Page } from "@playwright/test";
import { watchErrors, play, state, teleport, inside, hold, dist2d, YAW } from "./helpers";

// player position sampled every frame for ms, while keys are held down
async function trackWhile(page: Page, keys: string[], ms: number, after = 600) {
  for (const k of keys) await page.keyboard.down(k);
  const run = page.evaluate(([ms, after]) => new Promise<{ t: number; x: number; z: number }[]>((res) => {
    const out: { t: number; x: number; z: number }[] = []; const s = performance.now();
    const f = () => { const p = (window as unknown as { __jc: { player: { x: number; z: number } } }).__jc.player; const t = performance.now() - s; out.push({ t, x: p.x, z: p.z }); if (t < (ms as number) + (after as number)) requestAnimationFrame(f); else res(out); };
    requestAnimationFrame(f);
  }), [ms, after] as const);
  await page.waitForTimeout(ms);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
  return run;
}
const at = (tr: { t: number; x: number; z: number }[], t: number) => tr.find((p) => p.t >= t) ?? tr[tr.length - 1];

test("minecraft-feel walking: pointer-lock look, quick accel, real sprint, no slide; camera stays out of walls", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "keyboard + mouse controls are desktop (phones: f9)");
  const errors = watchErrors(page);
  await play(page);
  const vp = page.viewportSize()!;

  // drag without pointer lock does nothing on desktop
  const y0 = (await state(page)).yaw;
  await page.mouse.move(vp.width / 2, vp.height / 2); await page.mouse.down();
  await page.mouse.move(vp.width / 2 + 300, vp.height / 2, { steps: 10 }); await page.mouse.up();
  await page.waitForTimeout(200);
  expect(Math.abs((await state(page)).yaw - y0), "no drag-to-look on desktop").toBeLessThan(0.01);

  // click in: pointer lock, mouse moves turn the view, Esc lets go
  await expect(page.getByTestId("look-prompt")).toBeVisible();
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await expect.poll(async () => (await state(page)).locked, { message: "click locks the pointer" }).toBe(true);
  await expect(page.getByTestId("look-prompt")).toBeHidden();
  const y1 = (await state(page)).yaw;
  await page.mouse.move(vp.width / 2 + 160, vp.height / 2, { steps: 10 });
  await page.waitForTimeout(200);
  const dy = Math.abs(Math.atan2(Math.sin((await state(page)).yaw - y1), Math.cos((await state(page)).yaw - y1)));
  expect(dy, "mouse turns the view while locked").toBeGreaterThan(0.15);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await state(page)).locked, { message: "Esc releases the pointer" }).toBe(false);

  // sensitivity setting exists
  await page.getByRole("button", { name: /settings/i }).click();
  await expect(page.getByRole("slider", { name: /sensitivity/i })).toBeVisible();
  await page.getByRole("button", { name: /settings/i }).click();

  // walk: quick to get going, ~4.5 m/s, stops on a dime
  await teleport(page, -150, 38, YAW.east);
  await page.waitForTimeout(600);
  const w = await trackWhile(page, ["KeyW"], 1400);
  const p0 = w[0], pA = at(w, 250), p1 = at(w, 400), p2 = at(w, 1400);
  const walkSpeed = dist2d(p1, p2) / ((p2.t - p1.t) / 1000);
  expect(walkSpeed, "brisk walk (m/s)").toBeGreaterThan(4);
  expect(dist2d(p0, pA) / 0.25, "up to speed within a quarter second").toBeGreaterThan(walkSpeed * 0.5);
  expect(p2.x - p1.x, "walks the way it faces").toBeGreaterThan(dist2d(p1, p2) * 0.8);
  const slide = dist2d(at(w, 1400), w[w.length - 1]);
  expect(slide, "no slide after letting go").toBeLessThan(0.6);

  // sprint: Shift is a real sprint
  await teleport(page, -150, 38, YAW.east);
  await page.waitForTimeout(600);
  const r = await trackWhile(page, ["Shift", "KeyW"], 1400);
  const runSpeed = dist2d(at(r, 400), at(r, 1400)) / ((at(r, 1400).t - at(r, 400).t) / 1000);
  expect(runSpeed / walkSpeed, "shift sprints ~2x").toBeGreaterThan(1.8);

  // arrows work too
  const d0 = await state(page);
  await hold(page, ["ArrowUp"], 800);
  expect(dist2d(d0.player, (await state(page)).player), "arrow keys walk").toBeGreaterThan(1.5);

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

  // back against the palace of liberal arts' south wall, turning with the locked mouse: camera never inside
  expect(await inside(page, -150, 15), "wall is solid").toBe(true);
  await teleport(page, -150, 23, YAW.south);
  await page.waitForTimeout(1200);
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await expect.poll(async () => (await state(page)).locked).toBe(true);
  const samples: boolean[] = [];
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(vp.width / 2 + (i % 2 ? 1 : -1) * 90, vp.height / 2, { steps: 4 });
    await page.waitForTimeout(150);
    const s = await state(page);
    samples.push(await inside(page, s.camera.x, s.camera.z));
  }
  expect(samples.filter(Boolean).length, "camera never inside a building").toBe(0);
  await page.screenshot({ path: "shots/f2-desktop.png" });
  expect(errors).toEqual([]);
});
