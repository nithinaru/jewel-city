import { test, expect } from "@playwright/test";
import { watchErrors, play, state, dist2d, pixels, LANDMARKS } from "./helpers";

test("gta-style map: rotating minimap, M opens the full map, clicking a landmark fast-travels, both eras", async ({ page }, info) => {
  const errors = watchErrors(page);
  await play(page);

  // the round minimap is drawn (not blank) and turns with your heading
  const mini = page.getByTestId("minimap");
  await expect(mini).toBeVisible();
  const box = (await mini.boundingBox())!;
  const clip = { x: box.x, y: box.y, width: box.width, height: box.height };
  const a = await pixels(page, clip, 64);
  const uniq = new Set<string>(); for (let i = 0; i < a.d.length; i += 4) uniq.add(`${a.d[i] >> 4},${a.d[i + 1] >> 4},${a.d[i + 2] >> 4}`);
  expect(uniq.size, "minimap shows a map").toBeGreaterThan(12);
  await page.evaluate(() => (window as unknown as { __jc: { teleport: (x: number, z: number, y: number) => void } }).__jc.teleport(-48, 150, Math.PI / 2));
  await page.waitForTimeout(600);
  const b = await pixels(page, clip, 64);
  let diff = 0; for (let i = 0; i < a.d.length; i += 4) if (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) > 30) diff++;
  expect(diff / (a.d.length / 4), "minimap rotates/moves with you").toBeGreaterThan(0.05);

  // open the full map (M on desktop, tap on phones) and travel to the court of the universe
  if (info.project.name === "desktop") await page.keyboard.press("KeyM"); else await mini.click();
  const go = page.getByTestId("travel-court_of_the_universe");
  await expect(go).toBeVisible();
  await page.screenshot({ path: `shots/f14-map-${info.project.name}.png` });
  await go.click();
  await expect(go).toBeHidden();
  await page.waitForTimeout(800);
  const s = await state(page);
  const c = LANDMARKS.court_of_the_universe;
  expect(dist2d(s.player, c), "landed at the court").toBeLessThan(c.r + 40);
  await expect.poll(async () => (await state(page)).card, { message: "its card shows" }).toBe("court_of_the_universe");

  // 2026: the map is the modern marina and still travels
  await page.goto("/?era=2026");
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 30_000 });
  await page.waitForTimeout(1200);
  if (info.project.name === "desktop") await page.keyboard.press("KeyM"); else await page.getByTestId("minimap").click();
  const pofa = page.getByTestId("travel-palace_of_fine_arts");
  await expect(pofa).toBeVisible();
  await pofa.click();
  await page.waitForTimeout(800);
  const s2 = await state(page);
  expect(dist2d(s2.player, LANDMARKS.palace_of_fine_arts), "landed at the palace of fine arts").toBeLessThan(160);
  expect(errors).toEqual([]);
});
