import { ASSETS } from "../lib/assets";
import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { watchErrors, play, facts } from "./helpers";

test("corner link opens a sources page with every source and image credit", async ({ page }) => {
  const errors = watchErrors(page);
  await play(page);
  const link = page.getByRole("link", { name: /sources/i });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/sources/);

  const body = page.locator("body");
  const sources = facts.sources as unknown as Record<string, { title: string; url?: string }>;
  for (const [id, s] of Object.entries(sources)) {
    await expect(body, `source ${id}`).toContainText(s.title);
    if (s.url) await expect(page.locator(`a[href="${s.url}"]`).first(), `link for ${id}`).toBeAttached();
  }
  // every archive photo + its caption from CREDITS.md
  const rows = readFileSync("public/archive/CREDITS.md", "utf8").split("\n").filter((l) => /^\| [a-z-]+\.jpg/.test(l));
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) {
    const [file, caption] = r.split("|").slice(1, 3).map((c) => c.trim());
    await expect(body, `credit for ${file}`).toContainText(caption);
  }
  await expect(body).toContainText(/Internet Archive/);
  // 3d assets + textures, with their licenses
  for (const a of ASSETS) { await expect(body, `asset ${a.title}`).toContainText(a.title); await expect(page.locator(`a[href="${a.url}"]`).first()).toBeAttached(); }
  await page.screenshot({ path: `shots/f12-sources-${test.info().project.name}.png`, fullPage: true, scale: "css" });
  expect(errors).toEqual([]);
});
