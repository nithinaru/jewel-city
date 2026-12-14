import { test, expect } from "@playwright/test";
import { watchErrors, play, state } from "./helpers";

test("corner buttons show their keys, keys work, controls hint fades and H brings it back", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "keyboard hints are desktop only");
  const errors = watchErrors(page);
  await play(page);

  // each button wears its key
  for (const [id, k] of [["btn-era", "E"], ["btn-time", "T"], ["btn-fly", "F"], ["btn-map", "M"], ["btn-help", "H"]]) {
    await expect(page.getByTestId(id).locator("kbd"), `${id} shows [${k}]`).toHaveText(k);
  }
  await expect(page.getByTestId("btn-era")).toContainText("2026");

  // first spawn: the controls card is up, then fades on its own
  const hint = page.getByTestId("hint");
  await expect(hint).toHaveAttribute("data-show", "1");
  await expect(hint).toHaveAttribute("data-show", "0", { timeout: 10_000 });
  await page.keyboard.press("KeyH");
  await expect(hint).toHaveAttribute("data-show", "1");
  await page.keyboard.press("KeyH");
  await expect(hint).toHaveAttribute("data-show", "0");

  // clicking a button still works, and doesn't steal Space afterwards
  const t0 = (await state(page)).time;
  await page.getByTestId("btn-time").click();
  await expect.poll(async () => (await state(page)).time).not.toBe(t0);
  const t1 = (await state(page)).time;
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  expect((await state(page)).time, "space didn't re-click the time button").toBe(t1);

  // keys straight from the keyboard
  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await state(page)).mode).toBe("glide");
  await expect(page.getByTestId("btn-fly")).toContainText("Land");
  await page.keyboard.press("KeyM");
  await expect(page.getByRole("dialog", { name: "Map" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTestId("btn-map").click();
  await expect(page.getByRole("dialog", { name: "Map" })).toBeVisible();

  expect(errors).toEqual([]);
});
