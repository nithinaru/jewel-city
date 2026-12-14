import { test, expect } from "@playwright/test";
import { watchErrors, play, teleport, fps, YAW } from "./helpers";

test.use({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 });

test("fast + light: 55+ fps at 1440p walking and flying on the M3, under 40 MB download", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "desktop budget (phones: f9)");
  const errors = watchErrors(page);
  let bytes = 0;
  page.on("requestfinished", async (r) => { const s = await r.sizes().catch(() => null); if (s) bytes += s.responseBodySize + s.responseHeadersSize; });

  await play(page);
  await page.waitForTimeout(3000); // let everything stream in

  // walk down the avenue of palms toward the tower, looking at it (the heaviest view)
  await teleport(page, -200, 38, YAW.east);
  await page.waitForTimeout(800);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(500);
  const walk = await fps(page, 5000);
  await page.keyboard.up("KeyW");

  // fly over the fair
  await teleport(page, -48, 150, YAW.north);
  await page.waitForTimeout(500);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(2500);
  const fly = await fps(page, 4000);
  console.log(`1440p fps walking ${walk.toFixed(1)}, flying ${fly.toFixed(1)}; downloaded ${(bytes / 1e6).toFixed(2)} MB`);
  expect(walk, "55+ fps while walking").toBeGreaterThanOrEqual(55);
  expect(fly, "55+ fps while flying").toBeGreaterThanOrEqual(55);
  expect(bytes, "under 40 MB").toBeLessThan(40e6);
  expect(errors).toEqual([]);
});
