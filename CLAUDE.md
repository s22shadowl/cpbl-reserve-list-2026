# CLAUDE.md

中職六隊 60 人契約保留名單模擬器。專案說明見 `README.md`，開發規劃與決策紀錄見 `roadmap.md`，設計脈絡（使用者、風格、原則）見 `.impeccable.md`。

## 部署

- 前端：GitHub Pages，`main` 分支的 `docs/` → https://s22shadowl.github.io/cpbl-reserve-list-2026/
- 後端（已停用）：Cloudflare Worker `cpbl-reserve-2026-api` 已於 2026-11-30 刪除（程式碼仍在 `worker/`）；D1 `cpbl-reserve-2026` 待確認備份後刪除。
- **2026-11-30 送出截止後轉為純前端（roadmap P3-4）**：前端只讀 `docs/data/results.json`（`node scripts/results.mjs <picks.json>` 從正式 D1 匯出的名單產生，不含 voter／ip_hash），不再呼叫 Worker；本機讀 `results.sample.json`（`node scripts/results.mjs --sample`）。個人對答案用本機草稿（localStorage）比對。Worker 與 D1 等前端上線後停用，D1 完整備份放在 repo 外。

## 更新球員資料

1. `poetry run python -m scraper.build`（可加 `--team XXX`、`--refresh`；個人頁有快取，團隊名單與成績每次重抓）
2. `poetry run python -m scraper.check`，有錯誤就不 commit
3. Worker 已停用，`roster.json` 變動後只需推前端。

### 可選與排除規則

- 洋將 = 國籍非「中華民國」**且沒有選秀順位**。選秀入團的外籍球員（如永田颯太郎）算本土，必須可選。
- 名字前綴 `◎` = 自主／自行培訓，排除。`#` 註銷註冊、`*` 合約所屬仍是合約球員，可選。
- 引退、任意引退：在 `scraper/overrides.json` 的 `exclude` 手動排除（reason `removed`）。
- 國內 FA：在 `exclude` 排除（reason `fa`），頁首列為不需列入；近年國內 FA 都不在 60 人名單內。
- 旅外 FA：**不排除**，在 `tags` 加 `旅外 FA` 標籤。聯盟表示旅外 FA 應列入名單，否則他隊可接觸（2023 年曾峻岳旅外失利即被列入）。
- 新人（`rk`）：2026 年選秀（`dy === 2026`）自動標記 `d`；今年自培／練習生轉正、沒有選秀紀錄者列在 `rookie`，標記 `c`。判斷沒有選秀紀錄的球員何時轉正，用一軍初登板日期（自培不能上一軍）比 ID 流水號可靠。
- 官網選秀欄空白但實為選秀入團者，在 `draft` 補 `year`／`round`（目前只有傅鈞致）。
- 每筆 override 都要經使用者確認，並在 `note` 附上新聞來源。2026 年沒有擴編選秀。

## 功能開關與官方名單（P1-3）

- `docs/flags.js`：`LOCAL_HOSTS`／`IS_LOCAL` 是判斷本機的唯一來源；`FLAGS.official` 自 2026-11-30 起全站開啟，正式站的 `official.json` 只放已公布的隊伍。
- 新增一隊官方名單：`scraper/official/2027.json` 的名單 = 可選名單扣掉新聞列出的名單外球員，必須剛好 60 人，並在 `sources` 記下新聞網址與名單外姓名；接著 `python -m scraper.official`、`scraper.check`。
- 名單外球員總覽（`#out`）：`2027.json` 的 `out`（可選的名單外球員 ID）與 `outOther`（引退、FA 等不做卡片者）是聯盟非保留名簿；新增或修正時兩者都要對照名簿，`scraper.check` 只驗 `out` 的 ID 在名單內。
- 本機開啟時讀 `docs/data/official.sample.json`（`poetry run python -m scraper.official --sample` 產生，刻意 commit），正式站開啟後讀 `docs/data/official.json`。

## 測試

- 測試：`poetry run pytest`（scraper）、`node --test tests/frontend/*.test.mjs`（前端；Node 24 不接受只給目錄）、`node --test scripts/*.test.mjs`（`results.json` 產生器）、`cd e2e && npm test`（E2E，Playwright）。`worker/` 的測試隨 Worker 停用不再維護。
- 前端覆蓋率：`node --test --experimental-test-coverage tests/frontend/*.test.mjs`（測試以 vm 載入 `docs/*.js` 時 `filename` 要給絕對路徑，覆蓋率才會算到該檔）。
- **E2E 必跑**：改動前端流程（`docs/app.js` 的按鈕、分頁、統計、對答案、localStorage）後一律跑 `cd e2e && npm test` 並全數通過才合併。單元測試只涵蓋純函式，串接層的 bug 只有 E2E 抓得到。P3-4 後 E2E 只啟動靜態伺服器（8081），讀 `*.sample.json`，不需要 Worker。
- E2E 預設在刪減模式（整隊全選）下跑；只有挑選模式的行為（60 人上限 toast、名額不足）透過介面切換，用 `e2e/tests/helpers.mjs` 的 `usePickMode`。
- CSS／版面檢查用兩位富邦球員：帕蘇拉塔基斯利尼安（名字最長）與劉俊豪（標籤只有一列）。

## 本機環境

- 這台機器的 rtk hook 會改寫 `npx wrangler ...`（曾被改成 `npm run dev` 而失敗）：要用 wrangler（例如刪除 D1）時用 `worker/node_modules/.bin/wrangler`。
- 本機預覽：`python3 -m http.server -d docs 8080`（P3-4 後不需要 Worker）；http.server 會讓瀏覽器快取舊的 JS／CSS，預覽與 Playwright 檢查前要強制重新整理（Ctrl+Shift+R 或停用快取）。
- 停背景伺服器用 PID，不要用 `pkill -f <pattern>`：pattern 會比對到執行中的 shell 指令本身而把 shell 殺掉。subagent 回報「已停止」後要用 `ps` 確認，曾有 wrangler dev／workerd 殘留。
- ECC 的 block-no-verify hook 會把同一行指令裡的 `grep -n`、`--no-edit` 或含「略過鉤子」旗標字樣的文字誤判為略過鉤子的提交而擋下：`git commit` 單獨一行執行，含這類字樣的文件改用編輯工具寫入。
- rtk 改寫後的 `git log`／`git commit` 輸出可能不完整（曾看起來像合併沒建立）：要確認就用 `git --no-pager log --format=...` 或 `git reflog`。
- Playwright MCP 只能寫入啟動目錄；從 `~/dev/cpbl-reserve-list` 啟動時，截圖改用 `e2e/node_modules/@playwright/test` 的 node 腳本存到本 repo 的 `.playwright-mcp/`（已在 `.git/info/exclude`），不要寫進原作者 repo。

## Worker 停用後（2026-11-30）

- 用量告警（GitHub Actions `usage-alert.yml`、`scripts/usage_alert.py`）與灌票檢查已隨 Worker 停用移除，見 roadmap P3-5。
- 正式 D1 完整備份在 repo 外：`~/dev/cpbl-d1-backup-2026-11-30.sql`（repo 的上一層，不在任何 git repo 內；含 voter／ip_hash，不可進 repo）。

## 中職官網爬取（www.cpbl.com.tw）

- 只用 `requests.Session` 即可：HiNet CDN 首次回 308 並發 `__chtcdn` cookie，Session 保存 cookie 後正常。不需要 Playwright。
- 一軍名單 `GET /team?ClubNo=X`；二軍名單 `POST /team`，表單帶頁面上的 `__RequestVerificationToken`、`ClubNo`、`KindCode=D`。
- 個人頁 `GET /team/person?Acnt=<10 碼>`：生日、國籍、選秀順位（格式有「2019年第一輪」與「2026第十輪」兩種）。
- 團隊成績 `POST /team/teamscoreaction`（token 取自 `/team/teamscore?ClubNo=X`），`KindCode` A/D × `Position` 01 打擊/02 投球，每隊 4 次請求；成績表連結用小寫 `acnt=`。
