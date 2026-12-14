import { test, expect, type Page } from "@playwright/test";
import { watchErrors, waitReady, state } from "./helpers";

type W = { tex: number; houses: number; boats: { "1915": number; "2026": number }; lamps: number; cars: number; fog: number; lagoon: boolean };
const world = (page: Page) => page.evaluate(() => (window as unknown as { __jc: { world: W } }).__jc.world);

test("detail + realism: compressed pbr textures, 2026 streets, the bay, the city behind", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "same world; desktop checks it");
  const errors = watchErrors(page);
  const ktx: { url: string; status: number }[] = [];
  page.on("response", (r) => { if (r.url().endsWith(".ktx2")) ktx.push({ url: r.url(), status: r.status() }); });
  await page.goto("/?era=2026");
  await waitReady(page);
  await expect.poll(async () => (await world(page)).tex, { message: "all pbr maps loaded", timeout: 20_000 }).toBeGreaterThanOrEqual(21);
  expect(ktx.length, "textures ship as ktx2").toBeGreaterThanOrEqual(21);
  expect(ktx.every((k) => k.status === 200)).toBe(true);
  const w = await world(page);
  expect(w.houses, "pacific heights + cow hollow houses on the hills").toBeGreaterThan(3000);
  expect(w.lamps, "2026 streetlights").toBeGreaterThan(300);
  expect(w.cars, "parked cars").toBeGreaterThan(300);
  expect(w.boats["2026"], "sailboats + ferries in 2026").toBeGreaterThanOrEqual(20);
  expect(w.boats["1915"], "steamers + schooners in 1915").toBeGreaterThanOrEqual(8);
  expect(w.fog, "fog banks over the headlands").toBeGreaterThanOrEqual(6);
  expect(w.lagoon, "palace of fine arts lagoon").toBe(true);
  expect((await state(page)).era).toBe("2026");
  await page.screenshot({ path: "shots/f16-2026.png" });
  await page.goto("/?era=1915&spot=palace_of_fine_arts");
  await waitReady(page);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "shots/f16-pofa-1915.png" });
  expect(errors).toEqual([]);
});
