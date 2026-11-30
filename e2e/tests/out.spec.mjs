import { test, expect } from "@playwright/test";
import { TEAM, TEAMS, data } from "./helpers.mjs";

const OFFICIAL = "**/official.sample.json";
const official = data("official.sample.json");
const outCount = Object.values(official.out).reduce((n, ids) => n + ids.length, 0);

async function openOut(page) {
  await page.goto("/");
  await page.locator("#outLink").click();
  await expect(page.locator("#outPage")).toBeVisible();
}

test("picker link opens #out", async ({ page }) => {
  await openOut(page);
  expect(page.url()).toMatch(/#out$/);
  await expect(page.locator("h1")).toHaveText("六隊非保留總名單");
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
  await expect(page.locator("h1")).toHaveText("六隊非保留總名單");
});

test("back from #out restores picker", async ({ page }) => {
  await openOut(page);
  await page.goBack();
  await expect(page.locator("#picker")).toBeVisible();
  await expect(page.locator("#outPage")).toBeHidden();
});

test("back from #out closes an open detail dialog", async ({ page }) => {
  await openOut(page);
  await page.locator(".ocard").first().click();
  await expect(page.locator("#detail")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#detail")).toBeHidden();
  await expect(page.locator("#picker")).toBeVisible();
});

test("hash change from a team page closes an open detail dialog", async ({ page }) => {
  await page.goto(TEAM);
  await page.locator(".info").first().click();
  await expect(page.locator("#detail")).toBeVisible();
  await page.goto("/#out");
  await expect(page.locator("#detail")).toBeHidden();
  await expect(page.locator("#outPage")).toBeVisible();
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
  await page.goto(TEAM);
  await expect(page.locator("#heroOff")).toBeVisible();
  await expect(page.locator('#heroOff a[href="#out"]')).toHaveCount(0);
  await page.locator("#tab-stats").click();
  await expect(page.locator("#statsBody .ans")).toBeVisible();
  await expect(page.locator('#statsBody a[href="#out"]')).toHaveCount(0);
});

test("back link returns to the picker", async ({ page }) => {
  await openOut(page);
  await page.locator(".outback").click();
  await expect(page.locator("#picker")).toBeVisible();
  await expect(page.locator("#outPage")).toBeHidden();
});

test("team section heading opens that team", async ({ page }) => {
  await openOut(page);
  const first = page.locator("section.outteam").first();
  const code = await first.getAttribute("data-team");
  const t = TEAMS.find(x => x.code === code);
  await first.locator("h3 a").click();
  await expect(page.locator("#app")).toBeVisible();
  expect(page.url()).toMatch(new RegExp(`#${t.slug}$`));
});

test("card opens the player dialog; Escape returns focus to the card", async ({ page }) => {
  await openOut(page);
  const code = await page.locator("section.outteam").first().getAttribute("data-team");
  const team = TEAMS.find(x => x.code === code);
  const card = page.locator(".ocard").first();
  const name = await card.locator(".nm").textContent();
  await card.click();
  const dialog = page.locator("#detail");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#detailT")).toContainText(name);
  await expect(dialog.locator(".tm")).toHaveText(team.en);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(card).toBeFocused();
});

test("team page hero notice links to #out", async ({ page }) => {
  await page.goto(TEAM);
  await expect(page.locator(".tile").first()).toBeVisible();
  const link = page.locator('#heroOff a[href="#out"]');
  await expect(link).toHaveText("六隊非保留總名單 →");
  await link.click();
  await expect(page.locator("#outPage")).toBeVisible();
  expect(page.url()).toMatch(/#out$/);
});

test("browser back to #out restores the scroll position", async ({ page }) => {
  // Turn off the browser's native scroll restoration so only the app's own restore is tested
  // (the old code scrolled to 0,0 on every hashchange, which overrode the native restore).
  await page.addInitScript(() => { history.scrollRestoration = "manual"; });
  await openOut(page);
  const sec = page.locator("section.outteam").nth(2);
  await sec.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 40));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await sec.locator("h3 a").click();
  await expect(page.locator("#app")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#outPage")).toBeVisible();
  const after = await page.evaluate(() => window.scrollY);
  expect(after).toBeGreaterThan(0);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
});

test("entering #out from the picker starts at the top, not at an old position", async ({ page }) => {
  await openOut(page);
  await page.locator('.outsort[data-v="all"]').click();
  await page.evaluate(() => window.scrollTo(0, 600));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.locator(".outback").click();
  await expect(page.locator("#picker")).toBeVisible();
  await page.locator("#outLink").click();
  await expect(page.locator("#outPage")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
