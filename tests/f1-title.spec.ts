import { test, expect } from "@playwright/test";
import { watchErrors, waitReady, state, project, pixels } from "./helpers";

test.beforeAll(async ({ browser }) => {
  // warm the server once so we time the app, not the first request
  const p = await browser.newPage(); await p.goto("/"); await p.close();
});

test("title screen, then Play drops you at street level in front of the tower", async ({ page }, info) => {
  const errors = watchErrors(page);
  const t0 = Date.now();
  await page.goto("/");
  const title = page.getByRole("heading", { name: "Jewel City, 1915" });
  await expect(title).toBeVisible({ timeout: 5000 });
  const play = page.getByRole("button", { name: /play/i });
  await expect(play).toBeVisible({ timeout: Math.max(100, 5000 - (Date.now() - t0)) });

  const t1 = Date.now();
  await play.click();
  await expect(title).toBeHidden({ timeout: 5000 });
  await waitReady(page, 15_000);
  const dropIn = Date.now() - t1;
  if (info.project.name === "desktop") expect(dropIn, "Play → in the world").toBeLessThan(5000);

  const s = await state(page);
  expect(s.player.y, "standing on the ground").toBeLessThan(3);
  expect(s.camera.y, "camera at street level").toBeLessThan(12);
  const d = Math.hypot(s.player.x, s.player.z);
  expect(d, "near the tower").toBeLessThan(200);
  expect(d, "not inside it").toBeGreaterThan(20);
  expect(s.player.z, "in front (garden side) of the tower").toBeGreaterThan(0);

  // the tower is actually on screen
  const vp = page.viewportSize()!;
  const p = await project(page, 0, 60, 0);
  expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(vp.width);
  expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(vp.height);

  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/f1-${info.project.name}.png` });
  const px = await pixels(page, undefined, 64);
  const set = new Set<string>();
  for (let i = 0; i < px.d.length; i += 4) set.add(`${px.d[i] >> 4},${px.d[i + 1] >> 4},${px.d[i + 2] >> 4}`);
  expect(set.size, "scene actually rendered").toBeGreaterThan(20);
  expect(errors).toEqual([]);
});
