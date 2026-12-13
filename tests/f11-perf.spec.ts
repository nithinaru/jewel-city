import { test, expect } from "@playwright/test";
import { watchErrors, play, teleport, fps, YAW } from "./helpers";

test.use({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 });

test("50+ fps at 1440p while walking, under 25 MB total download", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "desktop budget (phones: f9)");
  const errors = watchErrors(page);
  let bytes = 0;
  page.on("requestfinished", async (r) => { const s = await r.sizes().catch(() => null); if (s) bytes += s.responseBodySize + s.responseHeadersSize; });

  await play(page);
  await page.waitForTimeout(2000); // let everything stream in

  // walk down the avenue of palms toward the tower, looking at it (the heaviest view)
  await teleport(page, -200, 38, YAW.east);
  await page.waitForTimeout(800);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(500);
  const f = await fps(page, 5000);
  await page.keyboard.up("KeyW");
  console.log(`1440p walking fps: ${f.toFixed(1)}, downloaded ${(bytes / 1e6).toFixed(2)} MB`);
  expect(f, "50+ fps while walking").toBeGreaterThanOrEqual(50);
  expect(bytes, "under 25 MB").toBeLessThan(25e6);
  expect(errors).toEqual([]);
});
