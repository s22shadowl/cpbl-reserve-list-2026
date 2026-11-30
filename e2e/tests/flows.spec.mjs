// Smoke tests for the glue in docs/app.js (buttons, tabs, localStorage, the static results). Default 刪減 mode (whole team kept).
// Submitting closed on 2026-11-30 (roadmap P3-4): localhost reads data/results.sample.json (`node scripts/results.mjs --sample`)
// and official.sample.json; no Worker is involved.
import { test, expect } from "@playwright/test";
import { TEAM, TEAMS, data, open, pick60, cutTo60, usePickMode, listsSubmitted } from "./helpers.mjs";

const AEO = { official: data("official.sample.json").teams.AEO, results: data("results.sample.json").teams.AEO };

test("closed: no submit button, fixed status, hero says the club list is out; nothing calls the Worker", async ({ page }) => {
  const worker = [];
  page.on("request", r => { if (r.url().includes(":8787") || r.url().includes("workers.dev")) worker.push(r.url()); });
  await open(page);
  await expect(page.locator("#save")).toHaveCount(0);
  await expect(page.locator("#status")).toHaveText("球團名單已公布，送出已截止");
  await expect(page.locator("#heroOff")).toContainText("已公布，送出已截止，可到「大家的統計」對答案");
  await page.locator("#tab-stats").click();
  expect(await listsSubmitted(page)).toBe(AEO.results.n);
  await page.locator("#tab-pick").click();
  await cutTo60(page);
  await page.locator("#tab-stats").click();
  await expect(page.locator("section.ans .hit .big").first()).toBeVisible();
  expect(worker).toEqual([]);
});

test("hit rate follows the local draft: over 60 and empty explain, 60 shows the overlap and where it sits among the fans", async ({ page }) => {
  await open(page);
  await page.locator("#tab-stats").click();
  const ans = page.locator("section.ans:not(.mvf)"), hint = ans.locator(".hit .hint");
  const n = Number(await page.locator("#selN").textContent());
  await expect(hint).toHaveText(`名單超過 60 人，移出 ${n - 60} 人後即可對答案。`); // untouched 刪減 start = the whole team
  await expect(page.locator("section.mvf")).toHaveCount(0);

  await page.locator("#tab-pick").click();
  await cutTo60(page);
  const kept = await page.locator('.tile[aria-pressed="true"]').evaluateAll(ts => ts.map(t => t.dataset.id));
  const x = kept.filter(id => AEO.official.includes(id)).length;
  const hits = AEO.results.hits, total = hits.reduce((a, b) => a + b, 0), below = hits.slice(0, x).reduce((a, b) => a + b, 0);
  await page.locator("#tab-stats").click();
  const big = ans.locator(".hit .big");
  await expect(big).toHaveCount(2);
  await expect(big.first()).toHaveText(`你的名單和球團重疊 ${x} / 60 人贏過 ${Math.round(below / total * 100)}% 的球迷`);
  await expect(big.nth(1)).toHaveText(new RegExp(String.raw`^球迷平均重疊 \d+\.\d 人${hits[60]} 份名單完全命中$`));
  await expect(ans.locator(".dc")).toHaveCount(2);
  const mine = page.locator("section.mvf");
  await expect(mine).toBeVisible();
  await expect(mine).not.toContainText("排好名單後");

  await page.locator("#tab-pick").click();
  await page.locator("#clear").click();
  await page.locator("#clear").click(); // second press confirms
  await expect(page.locator("#toast")).toHaveText("已清空名單");
  await page.locator("#tab-stats").click();
  await expect(hint).toHaveText("排好名單後即可對答案。");
  await expect(big).toHaveCount(1); // only the fan average
});

test("results file missing: the stats tab says it cannot read them, picking still works", async ({ page }) => {
  await page.route("**/data/results.sample.json", r => r.fulfill({ status: 404, body: "" }));
  await open(page);
  await page.locator("#tab-stats").click();
  await expect(page.locator("#statsBody .empty")).toContainText("暫時讀不到統計");
  await page.locator("#tab-pick").click();
  const n = Number(await page.locator("#selN").textContent());
  await page.locator('.tile[aria-pressed="true"]').first().click();
  await expect(page.locator("#selN")).toHaveText(String(n - 1));
});

test("pick mode: at 60 the unselected tiles explain the limit", async ({ page }) => {
  await open(page);
  await usePickMode(page);
  await pick60(page);
  // Full: unselected tiles stay focusable (aria-disabled, not disabled) and explain the limit when clicked.
  const capped = page.locator('.tile[aria-disabled="true"]').first();
  expect(await capped.evaluate(b => b.disabled)).toBe(false);
  await capped.focus();
  await expect(capped).toBeFocused();
  await page.keyboard.press("Enter"); // Playwright refuses to click aria-disabled; a keyboard press is the real path too
  await expect(page.locator("#toast")).toHaveText(/已達 60 人上限/);
  await expect(page.locator("#selN")).toHaveText("60");
});

test("draft survives a reload", async ({ page }) => {
  await open(page);
  const n = Number(await page.locator("#selN").textContent());
  const next = page.locator('.tile[aria-pressed="true"]').first();
  for (let i = 0; i < 3; i++) await next.click();
  await expect(page.locator("#selN")).toHaveText(String(n - 3));

  await page.reload();
  await expect(page.locator(".tile").first()).toBeVisible();
  await expect(page.locator("#selN")).toHaveText(String(n - 3));
});

test("official answers (on for localhost): stats tab only, never on picker cards", async ({ page }) => {
  await open(page);
  await expect(page.locator(".tile .cd")).toHaveCount(0);

  await page.locator("#tab-stats").click();
  const ans = page.locator("section.ans:not(.mvf)");
  await expect(ans).toBeVisible();
  // Club pills only where the club went against the consensus line = the two answer columns.
  const cols = await ans.locator(".dc li").count();
  expect(cols).toBeGreaterThan(0);
  await expect(page.locator(".rank .rk .cd")).toHaveCount(cols);
  // Upsets are marked in place (orange), at most 3 per column.
  const hot = await ans.locator(".dc li.hot").count();
  expect(hot).toBeGreaterThan(0);
  expect(hot).toBeLessThanOrEqual(6);

  await page.locator("#tab-pick").click();
  await expect(page.locator(".tile").first()).toBeVisible();
  await expect(page.locator(".tile .cd")).toHaveCount(0);
});

test("keyboard: tabs move with arrow keys; the image sheet traps Tab and returns focus on close", async ({ page }) => {
  await open(page);
  await page.locator("#tab-pick").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#tab-stats")).toBeFocused();
  await expect(page.locator("#tab-stats")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tab-pick")).toHaveAttribute("tabindex", "-1");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#tab-pick")).toHaveAttribute("aria-selected", "true");

  await cutTo60(page);
  await page.locator("#mkImg").click();
  const sheet = page.locator("#sheet");
  await expect(sheet.locator("img.shot")).toHaveAttribute("src", /^data:image\/png/);
  const dim = await sheet.locator("img.shot").evaluate(i => [i.naturalWidth, i.naturalHeight]);
  expect(dim).toEqual([1080, 1350]);
  await expect(sheet.locator("a[download]")).toHaveAttribute("href", /^blob:/);
  await expect(sheet).toHaveAttribute("aria-label", "名單圖片");
  await expect(page.locator("#sheetX")).toHaveAttribute("aria-label", "關閉");
  await expect(sheet.locator(".inapp")).toHaveCount(0);
  await expect(sheet.locator(".hint")).toHaveCount(0);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.getElementById("sheet").contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.locator("#mkImg")).toBeFocused();
});

const IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

test("in-app browser (Facebook): the image sheet suggests opening in Safari／Chrome, download kept", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: IOS_UA + " [FBAN/FBIOS;FBAV/480.0.0.0;FBBV/1;FBDV/iPhone15,2]" });
  const page = await context.newPage();
  await open(page);
  await cutTo60(page);
  await page.locator("#mkImg").click();
  await expect(page.locator("#sheet .inapp")).toContainText("Safari");
  await expect(page.locator("#sheet a[download]")).toHaveCount(1);
  await context.close();
});

test("LINE: the image sheet says LINE cannot export the image, no download link, preview kept", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: IOS_UA + " Safari Line/14.19.0" });
  const page = await context.newPage();
  await open(page);
  await cutTo60(page);
  await page.locator("#mkImg").click();
  await expect(page.locator("#sheet .inapp")).toHaveText("LINE 不支援匯出圖片，請改用 Safari／Chrome 開啟。");
  await expect(page.locator("#sheet img.shot")).toHaveAttribute("src", /^data:image\/png/);
  await expect(page.locator("#sheet a[download]")).toHaveCount(0);
  await context.close();
});

test("touch device: the image sheet hints long-press, no in-app line", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await open(page);
  await cutTo60(page);
  await page.locator("#mkImg").click();
  await expect(page.locator("#sheet .hint")).toContainText("長按");
  await expect(page.locator("#sheet .inapp")).toHaveCount(0);
  await context.close();
});

test("two tabs: a draft change in one shows up in the other", async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  await open(a);
  await open(b);
  const n = Number(await a.locator("#selN").textContent());
  for (let i = 0; i < 2; i++) await a.locator('.tile[aria-pressed="true"]').first().click();
  await expect(b.locator("#selN")).toHaveText(String(n - 2));
  await expect(b.locator('.tile[aria-pressed="true"]')).toHaveCount(n - 2);
});

test("copy text: team heading, kept players by position, the not-kept players, all matching the picker", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const players = data("teams.json").teams.AEO.players, entry = p => p.n;
  expect(new Set(players.map(entry)).size).toBe(players.length); // names alone identify players within a team
  await open(page, "/?fbclid=test#guardians"); // a shared link with a tracking parameter
  await cutTo60(page);
  const keptIds = new Set(await page.locator('.tile[aria-pressed="true"]').evaluateAll(ts => ts.map(t => t.dataset.id)));
  const kept = players.filter(p => keptIds.has(p.id)).map(entry), dropped = players.filter(p => !keptIds.has(p.id)).map(entry);
  await page.locator("#copyTxt").click();
  await expect(page.locator("#toast")).toContainText("60");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const lines = text.split("\n");

  expect(lines[0]).toBe(`我的${TEAMS.find(t => t.code === "AEO").name} 2027 60 人契約保留名單`);
  expect(lines[1]).toContain(`${await page.locator("#selN").textContent()} / 60`);
  // Sections: 【label n】 then the players joined by 、; the last one is the not-kept list (the roster is over 60).
  const sections = [];
  lines.forEach((l, i) => {
    const m = l.match(/^【(.+) (\d+)】$/);
    if (m) sections.push({ label: m[1], n: Number(m[2]), names: lines[i + 1].split("、") });
  });
  for (const s of sections) expect(s.names).toHaveLength(s.n);
  const rest = sections.at(-1), groups = sections.slice(0, -1);
  expect(groups.length).toBeGreaterThan(0);
  expect(groups.flatMap(s => s.names).sort()).toEqual(kept.sort());
  // Position sections follow the picker order (投手, 捕手, 內野, 外野), skipping positions with nobody kept, and
  // each one lists only players of that position.
  const GORD = ["P", "C", "I", "O"], byEntry = new Map(players.map(p => [entry(p), p]));
  const withKept = GORD.filter(g => players.some(p => p.g === g && keptIds.has(p.id)));
  expect(groups.map(s => s.names.map(e => byEntry.get(e).g))).toEqual(withKept.map((g, i) => Array(groups[i].n).fill(g)));
  expect(rest.label).toBe("未保留");
  expect(rest.names.sort()).toEqual(dropped.sort());
  const u = new URL(page.url());
  expect(lines.at(-1)).toBe(u.origin + u.pathname + "#guardians"); // the bare team URL: the tracking query is dropped
});

// Official list file: localhost reads official.sample.json (production reads official.json, untested here).
for (const [why, reply] of [["missing (404)", { status: 404, body: "" }], ["malformed", { status: 200, contentType: "application/json", body: "{not json" }]]) {
  test(`official list file ${why}: no answer block, picking and stats still work`, async ({ page }) => {
    let asked = 0;
    await page.route("**/data/official.sample.json", r => { asked++; return r.fulfill(reply); });
    await open(page);
    expect(asked).toBe(1);
    const n = Number(await page.locator("#selN").textContent());
    await page.locator('.tile[aria-pressed="true"]').first().click();
    await expect(page.locator("#selN")).toHaveText(String(n - 1));
    await page.locator("#tab-stats").click();
    await expect(page.locator(".kpi .v").first()).toBeVisible();
    await expect(page.locator(".rank .rk").first()).toBeVisible();
    await expect(page.locator("section.ans:not(.mvf)")).toHaveCount(0);
    await expect(page.locator(".rank .cd")).toHaveCount(0);
  });
}

test("an old draft with a player no longer on the roster loads without him", async ({ page }) => {
  const real = data("teams.json").teams.AEO.players[0].id, gone = "0000000000";
  await open(page);
  await page.evaluate(ids => localStorage.setItem("rl-draft-AEO", JSON.stringify(ids)), [real, gone]); // a draft saved before the roster changed
  await page.reload();
  await expect(page.locator(".tile").first()).toBeVisible();
  await expect(page.locator("#selN")).toHaveText("1");
  await expect(page.locator('.tile[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator(`.tile[data-id="${real}"]`)).toHaveAttribute("aria-pressed", "true");
});
