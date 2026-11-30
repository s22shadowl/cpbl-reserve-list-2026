# CLAUDE.md

中職六隊 60 人契約保留名單模擬器。專案說明見 `README.md`，開發規劃與決策紀錄見 `roadmap.md`，設計脈絡（使用者、風格、原則）見 `.impeccable.md`。

## 部署

- 前端：GitHub Pages，`main` 分支的 `docs/` → https://s22shadowl.github.io/cpbl-reserve-list-2026/
- 後端：Cloudflare Worker `cpbl-reserve-2026-api` → https://cpbl-reserve-2026-api.cpbl-status.workers.dev ，D1 `cpbl-reserve-2026`，secret `IP_SALT` 已設定。
- 前端在 localhost / 127.0.0.1 開啟時自動改連本機 Worker（`http://localhost:8787`）。

## 更新球員資料

1. `poetry run python -m scraper.build`（可加 `--team XXX`、`--refresh`；個人頁有快取，團隊名單與成績每次重抓）
2. `poetry run python -m scraper.check`，有錯誤就不 commit
3. `roster.json` 有變動時重新部署 Worker：`cd worker && npm run deploy`。**可選球員減少時，先推前端、等 Pages 更新後再部署 Worker**，否則舊頁面送出含已移除球員的名單會被拒絕。部署由使用者執行（Claude 的部署指令會被權限擋下）。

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
- 新增一隊官方名單：`scraper/official/2027.json` 的名單 = 可選名單扣掉新聞列出的名單外球員，必須剛好 60 人，並在 `sources` 記下新聞網址與名單外姓名；接著 `python -m scraper.official`、`scraper.check`。Worker 已全域鎖定（`LOCKED = "true"`，已部署）。
- 本機開啟時讀 `docs/data/official.sample.json`（`poetry run python -m scraper.official --sample` 產生，刻意 commit），正式站開啟後讀 `docs/data/official.json`。
- 上線步驟見 roadmap P1-3。公布後鎖定送出（roadmap P1-6）：`worker/wrangler.toml` 的 `[vars] LOCKED` 改為 `"true"` 並部署 Worker 後，`POST /picks` 回 403 `locked`，`/mine` 回傳 `locked`，前端據此停用送出（Worker 是唯一來源）。**上線時先部署鎖定的 Worker，再推開啟 `FLAGS.official` 的前端**。

## 測試

- 測試：`poetry run pytest`（scraper）、`node --test tests/frontend/*.test.mjs`（前端；Node 24 不接受只給目錄）、`cd worker && npm test`（Worker：vitest + workerd，再以 node --test 跑 `worker/scripts/` 的本機假名單測試）、`cd e2e && npm test`（E2E，Playwright）。
- 前端覆蓋率：`node --test --experimental-test-coverage tests/frontend/*.test.mjs`（測試以 vm 載入 `docs/*.js` 時 `filename` 要給絕對路徑，覆蓋率才會算到該檔）。
- **E2E 必跑**（Worker 固定以 `--var LOCKED:false` 啟動，鎖定流程用 `page.route` 模擬）：改動前端流程（`docs/app.js` 的按鈕、分頁、送出、撤回、統計讀取、localStorage）或 Worker 後，以及 P1-3 開啟對答案上線前，一律跑 `cd e2e && npm test` 並全數通過才合併。單元測試只涵蓋純函式，串接層的 bug（撤回、統計快取）只有 E2E 抓得到。執行前先停掉 `npm run dev`（前端固定連 8787）；E2E 用獨立的 `e2e/.state`，不影響 `worker/.wrangler` 的開發資料。
- E2E 預設在刪減模式（整隊全選）下跑；只有挑選模式的行為（60 人上限 toast、名額不足）透過介面切換，用 `e2e/tests/helpers.mjs` 的 `usePickMode`。
- CSS／版面檢查用兩位富邦球員：帕蘇拉塔基斯利尼安（名字最長）與劉俊豪（標籤只有一列）。
- 統計讀取的 `fresh=1` 請求要同時加 `cache:"no-store"`：Worker 回應帶 `max-age=60`，否則瀏覽器會在 60 秒內對同一網址回舊結果（E2E 抓到：送出後一分鐘內撤回，份數不更新）。

## 本機環境

- 這台機器的 rtk hook 會改寫 `npx wrangler ...`（曾被改成 `npm run dev` 而失敗）：一律用 `worker/` 的 npm scripts（`dev`、`db:init`、`db:reset`、`deploy`）或 `./node_modules/.bin/wrangler`。
- 本機假球迷名單：`cd worker && npm run db:seed`（需先 `db:init`），每隊寫入 50 份刻意偏向的名單到**本機** D1 並清空 tally，用來看對答案、共識與爆冷（P1-3）；可重複執行。
- 換了 D1 後本機資料庫是空的，`npm run dev` 前先 `npm run db:init`。
- 本機預覽：`cd worker && npm run dev` 加 `python3 -m http.server -d docs 8080`；http.server 會讓瀏覽器快取舊的 JS／CSS，預覽與 Playwright 檢查前要強制重新整理（Ctrl+Shift+R 或停用快取）。
- 停背景伺服器用 PID，不要用 `pkill -f <pattern>`：pattern 會比對到執行中的 shell 指令本身而把 shell 殺掉。subagent 回報「已停止」後要用 `ps` 確認，曾有 wrangler dev／workerd 殘留。
- Cloudflare 會對 Python 預設 User-Agent 回 403；用 curl 加瀏覽器 UA 驗證 API。
- ECC 的 block-no-verify hook 會把同一行指令裡的 `grep -n`、`--no-edit` 或含「略過鉤子」旗標字樣的文字誤判為略過鉤子的提交而擋下：`git commit` 單獨一行執行，含這類字樣的文件改用編輯工具寫入。
- rtk 改寫後的 `git log`／`git commit` 輸出可能不完整（曾看起來像合併沒建立）：要確認就用 `git --no-pager log --format=...` 或 `git reflog`。
- Playwright MCP 只能寫入啟動目錄；從 `~/dev/cpbl-reserve-list` 啟動時，截圖改用 `e2e/node_modules/@playwright/test` 的 node 腳本存到本 repo 的 `.playwright-mcp/`（已在 `.git/info/exclude`），不要寫進原作者 repo。

## 用量告警

Workers 免費方案每帳號每天 10 萬次請求，UTC 0 點（台灣 8 點）重置，超過回 1027。`.github/workflows/usage-alert.yml` 在台灣 10:00–23:30 每半小時跑 `scripts/usage_alert.py`，查整個帳號當天請求數，達 `THRESHOLD`（7 萬）時開一個當天（UTC）的 issue，GitHub 只寄一次信；查詢失敗才讓 workflow 失敗。需要 repo secrets `CF_API_TOKEN`（Account Analytics: Read）與 `CF_ACCOUNT_ID`。每次執行的用量寫在該 run 的 summary。

## 灌票檢查（手動，原 P3-1）

不做定期機制，11/30 前後流量高峰時手動查一次正式 D1（`--remote` 需 wrangler 已登入；時間為 UTC；撤回的名單已刪除，不會出現）：

```bash
cd worker
# 每隊每日新增名單數，看有沒有異常暴增
./node_modules/.bin/wrangler d1 execute DB --remote --command "SELECT team, substr(created_at,1,10) AS day, count(*) AS new_lists FROM picks GROUP BY team, day ORDER BY day DESC, team LIMIT 40"
# 同一 IP 雜湊送出 5 份以上的隊伍（Worker 上限是每隊每 IP 每天 50 份新名單）
./node_modules/.bin/wrangler d1 execute DB --remote --command "SELECT team, substr(ip_hash,1,8) AS ip, count(*) AS lists FROM picks WHERE ip_hash IS NOT NULL GROUP BY team, ip_hash HAVING count(*) >= 5 ORDER BY lists DESC LIMIT 20"
```

異常時再考慮 Cloudflare Turnstile。

## 中職官網爬取（www.cpbl.com.tw）

- 只用 `requests.Session` 即可：HiNet CDN 首次回 308 並發 `__chtcdn` cookie，Session 保存 cookie 後正常。不需要 Playwright。
- 一軍名單 `GET /team?ClubNo=X`；二軍名單 `POST /team`，表單帶頁面上的 `__RequestVerificationToken`、`ClubNo`、`KindCode=D`。
- 個人頁 `GET /team/person?Acnt=<10 碼>`：生日、國籍、選秀順位（格式有「2019年第一輪」與「2026第十輪」兩種）。
- 團隊成績 `POST /team/teamscoreaction`（token 取自 `/team/teamscore?ClubNo=X`），`KindCode` A/D × `Position` 01 打擊/02 投球，每隊 4 次請求；成績表連結用小寫 `acnt=`。
