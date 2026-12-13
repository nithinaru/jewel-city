import { test, expect } from "@playwright/test";
import { watchErrors, waitReady, state, inside, dist2d, LANDMARKS } from "./helpers";

test("?era, ?time and ?spot load that state directly", async ({ page }) => {
  const errors = watchErrors(page);

  await page.goto("/?era=2026&time=night&spot=palace_of_fine_arts");
  await waitReady(page);
  await expect(page.getByRole("heading", { name: "Jewel City, 1915" }), "no title screen").toBeHidden();
  let s = await state(page);
  expect(s.era).toBe("2026");
  expect(s.eraT).toBeLessThan(0.01);
  expect(s.time).toBe("night");
  await expect(page.getByTestId("era-label")).toContainText("2026");
  await expect(page.getByTestId("time-label")).toContainText(/night/i);
  const pofa = LANDMARKS.palace_of_fine_arts;
  expect(dist2d(s.player, pofa), "standing at the palace of fine arts").toBeLessThan(pofa.r + 60);

  await page.goto("/?time=blue");
  await waitReady(page);
  s = await state(page);
  expect(s.time).toBe("blue");
  expect(s.era, "1915 by default").toBe("1915");

  for (const [id, l] of Object.entries(LANDMARKS)) {
    await page.goto(`/?spot=${id}`);
    await waitReady(page);
    s = await state(page);
    expect(dist2d(s.player, l), `?spot=${id} lands nearby`).toBeLessThan(l.r + 60);
    expect(await inside(page, s.player.x, s.player.z), `?spot=${id} not inside a building`).toBe(false);
  }
  expect(errors).toEqual([]);
});
