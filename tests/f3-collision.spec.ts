import { test, expect, type Page } from "@playwright/test";
import { watchErrors, play, state, teleport, inside, dist2d, YAW } from "./helpers";

type Border = { x: number; z: number; r0: number; r1: number };
const border = (page: Page) => page.evaluate(() => (window as unknown as { __jc: { border: Border } }).__jc.border);

test("can't walk through buildings or off the world, the tower arch is walkable; soft border steers you back", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "same world on phones; walking there is f9");
  const errors = watchErrors(page);
  await play(page);

  // walk straight at the palace of liberal arts' south wall (z = 20.9)
  await teleport(page, -150, 32, YAW.north);
  await page.waitForTimeout(500);
  await page.keyboard.down("KeyW");
  let wasInside = false;
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(200);
    const s = await state(page);
    if (await inside(page, s.player.x, s.player.z)) wasInside = true;
  }
  await page.keyboard.up("KeyW");
  const atWall = await state(page);
  expect(wasInside, "never inside the building").toBe(false);
  expect(atWall.player.z, "reached the wall").toBeLessThan(25);
  expect(atWall.player.z, "stopped at the wall").toBeGreaterThan(19.5);

  // the tower of jewels: its piers are solid, its arch is open at ground level and you can walk through it
  expect(await inside(page, 14, 0), "tower pier is solid").toBe(true);
  expect(await inside(page, -14, 0), "tower pier is solid").toBe(true);
  expect(await inside(page, 0, 0), "the arch is open").toBe(false);
  await teleport(page, 0, 30, YAW.north);
  await page.waitForTimeout(500);
  await page.keyboard.down("KeyW");
  let throughInside = false;
  for (let i = 0; i < 40; i++) { // ~42 m at a 4.6 m/s walk
    await page.waitForTimeout(250);
    const s = await state(page);
    if (await inside(page, s.player.x, s.player.z)) throughInside = true;
  }
  await page.keyboard.up("KeyW");
  const past = await state(page);
  expect(throughInside, "never inside the tower").toBe(false);
  expect(past.player.z, "walked through the arch to the north side").toBeLessThan(-12);
  expect(Math.abs(past.player.x), "through the arch, not around the tower").toBeLessThan(8);

  // the soft border: start just inside it, run straight out
  const B = await border(page);
  expect(B.r1, "fade zone has width").toBeGreaterThan(B.r0 + 30);
  const ang = 0.6; // heading out toward the south-east, over land
  const sx = B.x + Math.cos(ang) * (B.r0 - 5), sz = B.z + Math.sin(ang) * (B.r0 - 5);
  // face outward: forward = (-sin yaw, -cos yaw) = (cos ang, sin ang)
  const yaw = Math.atan2(-Math.cos(ang), -Math.sin(ang));
  await teleport(page, sx, sz, yaw);
  await page.waitForTimeout(500);
  const runStart = await state(page);
  await page.keyboard.down("Shift"); await page.keyboard.down("KeyW");
  const track: { x: number; z: number }[] = [];
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(500); track.push((await state(page)).player); }
  await page.keyboard.up("KeyW"); await page.keyboard.up("Shift");

  const radial = (p: { x: number; z: number }) => Math.hypot(p.x - B.x, p.z - B.z);
  const firstStep = dist2d(runStart.player, track[0]);
  for (let i = 1; i < track.length; i++) expect(dist2d(track[i - 1], track[i]), `still moving at ${i / 2}s (never stops dead)`).toBeGreaterThan(0.05);
  expect(Math.max(...track.map(radial)), "can't leave the world").toBeLessThan(B.r1);
  expect(radial(track[track.length - 1]), "got into the fade zone").toBeGreaterThan(B.r0);
  const lastStep = dist2d(track[track.length - 2], track[track.length - 1]);
  expect(lastStep, "slows down in the fade zone").toBeLessThan(firstStep * 0.6);

  // let go: drifts back toward the center
  const before = radial((await state(page)).player);
  await page.waitForTimeout(3000);
  const after = radial((await state(page)).player);
  expect(before - after, "steered back toward the fair").toBeGreaterThan(1);

  await page.screenshot({ path: "shots/f3-border-desktop.png" });
  expect(errors).toEqual([]);
});
