import { test, expect } from "@playwright/test";

// runs on every page load: no console errors, no failed requests, the scene actually drew,
// no sideways scroll on mobile, and a screenshot saved to shots/ for the reviewer + you
test("home loads clean and actually renders", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));

  await page.goto("/");

  // apps with a canvas set body[data-ready=1] after the first real frame
  const hasCanvas = (await page.locator("canvas").count()) > 0;
  if (hasCanvas) {
    await page.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 15_000 });
  } else {
    await page.waitForLoadState("networkidle");
  }

  const shot = await page.screenshot({ path: `shots/home-${info.project.name}.png`, fullPage: true });

  // a blank or single-color page means nothing really rendered
  const distinct = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const x = c.getContext("2d")!;
    x.drawImage(img, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data;
    const set = new Set<string>();
    for (let i = 0; i < d.length; i += 16) set.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    return set.size;
  }, shot.toString("base64"));
  expect(distinct, "page looks blank or one flat color").toBeGreaterThan(8);

  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(sideways, "page scrolls sideways").toBe(false);

  expect(errors, "console errors or failed requests").toEqual([]);
});
