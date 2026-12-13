import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import { watchErrors, play, state, teleport, YAW, facts } from "./helpers";

const credits = readFileSync("public/archive/CREDITS.md", "utf8");
type Card = { name: string; card: { text: string; photo: string } };
const L = facts.landmarks as unknown as Record<string, Card>;

async function walkUntil(page: Page, keys: string[], until: (s: Awaited<ReturnType<typeof state>>) => boolean, ms = 15000) {
  for (const k of keys) await page.keyboard.down(k);
  const t0 = Date.now();
  let s = await state(page);
  while (!until(s) && Date.now() - t0 < ms) { await page.waitForTimeout(100); s = await state(page); }
  for (const k of keys) await page.keyboard.up(k);
  return s;
}

test("walking up to a landmark shows its sourced card; walking away hides it", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "same cards on phones; walking there is f9");
  const errors = watchErrors(page);
  await play(page);
  const card = page.getByTestId("landmark-card");

  // the open plaza straight in front of the tower: front face is at z = 19
  await teleport(page, 0, 64, YAW.north);
  await page.waitForTimeout(800);
  expect((await state(page)).card).toBe(null);
  await expect(card).toBeHidden();

  const s = await walkUntil(page, ["KeyW"], (s) => s.card === "tower_of_jewels");
  expect(s.card, "card shows when you walk up").toBe("tower_of_jewels");
  const gap = s.player.z - 19;
  expect(gap, "shows at about 25 m").toBeLessThan(31);
  expect(gap).toBeGreaterThan(18);

  const t = L.tower_of_jewels;
  await expect(card).toBeVisible();
  await expect(card).toContainText(t.name);
  await expect(card).toContainText(t.card.text);
  const img = card.locator("img");
  await expect(img).toHaveAttribute("src", new RegExp(t.card.photo.replace(/[.]/g, "\\.")));
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  const credit = await card.getByTestId("photo-credit").innerText();
  expect(credit.length).toBeGreaterThan(5);
  expect(credits, "credit comes from CREDITS.md").toContain(credit.replace(/^Photo:\s*/i, "").split(" (")[0].trim().slice(0, 30));
  await page.screenshot({ path: "shots/f8-card-desktop.png" });

  // walk away backwards
  const away = await walkUntil(page, ["KeyS"], (s) => s.card === null);
  expect(away.card, "card hides when you walk away").toBe(null);
  await expect(card).toBeHidden();

  // another landmark: festival hall, from the east avenue
  await teleport(page, 251, 200, YAW.north);
  await page.waitForTimeout(500);
  const f = await walkUntil(page, ["Shift", "KeyW"], (s) => s.card === "festival_hall", 20000);
  expect(f.card).toBe("festival_hall");
  await expect(card).toContainText(L.festival_hall.card.text);
  expect(errors).toEqual([]);
});
