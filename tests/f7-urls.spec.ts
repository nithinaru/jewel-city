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
  // the framed shot is from the far shore of the lagoon (all water within ~110 m of the rotunda)
  expect(dist2d(s.player, pofa), "standing at the palace of fine arts").toBeLessThan(pofa.r + 110);
  expect(await inside(page, s.player.x, s.player.z), "on dry ground").toBe(false);

  await page.goto("/?time=blue");
  await waitReady(page);
  s = await state(page);
  expect(s.time).toBe("blue");
  expect(s.era, "1915 by default").toBe("1915");

  for (const [id, l] of Object.entries(LANDMARKS)) {
    await page.goto(`/?spot=${id}`);
    await waitReady(page);
    s = await state(page);
    const slack = id === "palace_of_fine_arts" ? 110 : 60; // its framed shot is across the lagoon
    expect(dist2d(s.player, l), `?spot=${id} lands nearby`).toBeLessThan(l.r + slack);
    expect(await inside(page, s.player.x, s.player.z), `?spot=${id} not inside a building`).toBe(false);
  }
  expect(errors).toEqual([]);
});
