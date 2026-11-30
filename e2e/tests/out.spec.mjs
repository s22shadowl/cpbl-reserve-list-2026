import { test, expect } from "@playwright/test";
import { TEAM, TEAMS, data } from "./helpers.mjs";

const OFFICIAL = "**/official.sample.json";
const official = data("official.sample.json");
const outCount = Object.values(official.out).reduce((n, ids) => n + ids.length, 0);
const total = outCount + (official.outOther || []).length;

async function openOut(page) {
  await page.goto("/");
  await page.locator("#outLink").click();
  await expect(page.locator("#outPage")).toBeVisible();
}

test("picker link opens #out with total from data", async ({ page }) => {
  await openOut(page);
  expect(page.url()).toMatch(/#out$/);
  await expect(page.locator("h1")).toHaveText(`名單外球員 ${total} 人`);
  await expect(page.locator(".ocard")).toHaveCount(outCount);
});

test("defaults to team grouping in TEAMS order", async ({ page }) => {
  await openOut(page);
  const expected = TEAMS.map(t => t.code).filter(c => (official.out[c] || []).length);
  const got = await page.locator("section.outteam").evaluateAll(els => els.map(e => e.dataset.team));
  expect(got).toEqual(expected);
});

test("all sort persists across reload", async ({ page }) => {
  await openOut(page);
  await page.locator('.outsort[data-v="all"]').click();
  await expect(page.locator("section.outteam")).toHaveCount(0);
  await expect(page.locator('.outsort[data-v="all"]')).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("#outPage")).toBeVisible();
  await expect(page.locator('.outsort[data-v="all"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("section.outteam")).toHaveCount(0);
  const pct = async i => parseInt(await page.locator(".ocard .rate b").nth(i).textContent(), 10);
  expect(await pct(0)).toBeGreaterThanOrEqual(await pct(1));
});

test("team page answer block links to #out", async ({ page }) => {
  await page.goto(TEAM);
  await expect(page.locator(".tile").first()).toBeVisible();
  await page.locator("#tab-stats").click();
  await page.locator("#statsBody a.outlink").click();
  await expect(page.locator("#outPage")).toBeVisible();
  await expect(page.locator("#app")).toBeHidden();
  expect(page.url()).toMatch(/#out$/);
});

test("direct first load of /#out shows the out page", async ({ page }) => {
  await page.goto("/#out");
  await expect(page.locator("#outPage")).toBeVisible();
  await expect(page.locator("#app")).toBeHidden();
  await expect(page.locator("#picker")).toBeHidden();
  await expect(page.locator("h1")).toHaveText(`名單外球員 ${total} 人`);
});

test("back from #out restores picker", async ({ page }) => {
  await openOut(page);
  await page.goBack();
  await expect(page.locator("#picker")).toBeVisible();
  await expect(page.locator("#outPage")).toBeHidden();
});

test("missing out data hides entry and redirects", async ({ page }) => {
  await page.route(OFFICIAL, async route => {
    const res = await route.fetch();
    const { out, ...rest } = await res.json();
    await route.fulfill({ response: res, json: rest });
  });
  await page.goto("/#out");
  await expect(page.locator("#picker")).toBeVisible();
  await expect(page.locator("#outPage")).toBeHidden();
  expect(page.url()).not.toMatch(/#out$/);
  await expect(page.locator("#outLink")).toBeHidden();
});
