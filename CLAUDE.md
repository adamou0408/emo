# 心靈健身房

下一場難開口的對話，先在這裡練一次。點選情境（跟誰談、談什麼……，可再補充描述）→ AI 現場生成狀況卡（讀懂狀況）→
AI 扮演對方陪練 → 教練回饋。受眾是職場與生活的成長情境：職場（部屬、主管、同事、客戶）與生活（爸媽、伴侶或喜歡的人、孩子、家人、朋友），2026-12-04 D-002 起分兩組。網址 https://emo.aixmoment.com。
使用者主要用手機透過 Claude Code 開發這個專案，看不到終端機輸出，只看得到你的回覆、你傳的截圖和預覽網址。

## 產品方向（2026-11-28 聚焦，用第一性原理與五步驟決定）

- **只做一件事**：幫人準備並練習一場困難的對話（職場或生活）。不加分頁、不加第二個功能，除非使用者明確要求。
- **已刪除，不要加回來**：情緒小夥伴的「開門」記錄、情緒記錄頁、改名、底部選單、「挑一個固定情境」的清單。
  舊程式碼在 git 歷史裡（commit `e452e02` 之前）。
- **點選搭情境＋保留彈性**（2026-11-28 使用者要求）：手機上面對空白框很難開始，所以描述頁用點選的維度搭出情境
  （跟誰談、談什麼、工作類型、對方像哪位小夥伴、想要的結果，定義在 `public/src/scenario.js`），全部可略過，
  下面一格選填的補充描述。選了「跟誰談」和「談什麼」，或寫了描述，就能生成狀況卡。點選不是「挑固定情境」：
  它只提供 AI 會用到的關鍵變數，狀況卡和對方仍由 AI 依點選＋描述現場生成。
- 情緒的理念沒有消失，而是變成這個產品的「語言」和「內容」，不是第二個功能：
  - 狀況卡標出「他的小夥伴」，回饋標出「你的小夥伴」在哪一句出現、它想保護什麼；意圖和影響分開寫。
  - `companions.html`（網址 `/companions`）是公開的「情緒小夥伴圖鑑」（不需要邀請碼），是內容入口：每張卡有「帶著這個情境去練練看」，
    以 `/?situation=` 把例子帶進描述框。衡量它的方式是有多少人從圖鑑點進去練。
  - 社群貼文系列（Threads／LinkedIn）由使用者經營，內容放在 Claude Docs，不放進 repo。
- **情緒小夥伴用來累積資訊、設計健身房的問答內容**（2026-11-28 使用者決定：次數＋自願匿名投稿）：
  - 快速題（`public/src/drills.js`）：對方的一句話 → 主管回一句 → AI 用小夥伴角度解析 → 可轉成完整對練。約 1 分鐘，
    從描述頁「沒有特定要談的事？」進入。這是同一個「練習對話」的短版，不是新功能方向。
  - 累積的資訊只有兩種（`server/store.js`、`server/schema.sql`，Cloudflare D1 綁定名稱 `DB`）：
    次數（圖鑑「說中我了」、狀況卡的他的小夥伴、回饋的你的小夥伴、做了哪一題快速題、描述頁點選了哪些維度選項、走到哪一步與停留分級）與
    使用者自願投稿、確認過的情境改寫版（AI 先去掉人名公司，使用者看過改寫版才送出；不存原文、不存 IP）。
  - 沒有綁定 `DB` 時，計數與投稿安靜停用，其他功能照常。
  - **設計新題目的循環**：定期用 Cloudflare D1 API 查詢 `counts`（哪些小夥伴、哪些題目最多）與 `contributions`，
    挑出常見又沒被涵蓋的情境，改寫成新的快速題（加進 `DRILLS`）或新的情境選項（`scenario.js`），走正常的分支、測試、上線流程。
    不要把投稿原封不動上線：再檢查一次沒有可識別資訊。
- **試用回饋（2026-12-03，Adam 同意）**：描述頁可「全部重選」；對練還沒說話時提供 3 種可點的開場說法（狀況卡的 `openers`，
  只有第一句，點了放進輸入框再改，後端驗證不收這欄）；「跟誰談」加「其他人」，AI 依描述判斷對象（當時只限職場；2026-12-04 D-002 起加了生活組）。
- **對方不會改變時（2026-12-03 Adam 決定，D-001）**：不只練怎麼讓他改變，也幫人照顧自己、選自己的路。
  狀況卡在「談過很多次都一樣」時提醒換目標；「想要的結果」有「不再期待他改變，守住我的界線」；「談什麼」有「我想提轉調或離開」。
  AI 不勸留也不勸走。第二個流程「找到自己的路」是使用者明確要求的例外（規格 `docs/specs/self-path.md`，SSOT `public/src/self-path.js`，
  路由 `POST path`，effort `medium`）：點選小夥伴與在意的事 → AI 整理「在你手上的／可以放下的」、四條路（不排名）、這週一小步 →
  每條路可「去練這條路要談的話」帶點選進描述頁。入口在描述頁最下面，以及選了「守住界線」或「提轉調或離開」的回饋頁。
  結果只存在瀏覽器（`emo.path.v1`），伺服器不計數、不儲存。
- **第二輪改善（2026-12-04，Adam 提出）**：
  - 選項依「跟誰談」換說法、拿掉立場對不上的選項（`scenario.js` 的 `labels`、`only`；換關係時 `keepShownDims` 拿掉對不上的點選）。
  - 打錯字送出：他還沒回之前可以「收回這句」（取消請求，不算回合，放回輸入框）；他回了之後才是「這句重練」。
  - 開場說法可以複選，照點的順序接起來，再點一次拿掉。
  - 每個畫面一張插畫（`public/src/illustrations.js`，角色是情緒小夥伴，純 SVG、裝飾用）。
  - RWD：768px 以上版面 760、1100px 以上 1040；對練、狀況卡、作答維持 720 好讀寬度，回饋與四條路改兩欄。smoke 有平板與電腦尺寸。
- **步驟導引與職場／生活兩組（2026-12-04，Adam 提出，D-002）**：
  - 描述、狀況卡、對練、回饋上方都有四步驟列（搭情境→讀懂狀況→對練→看回饋），主要按鈕旁有「下一步」一句話；
    對練說到第 3 句後「結束對練，看回饋」變成主要按鈕；回饋頁標「練習完成」並有「接下來可以」。
  - 描述頁最上面先選「職場」或「生活與感情」（`scenario.js` 的 `domain` 維度，選項的 `domain` 欄位；沒選或舊紀錄當成職場，`domainOf`）。
    生活組不問工作類型、沒有主管快速題與「找到自己的路」入口、不收投稿。
  - `server/coach.js` 的 `domainText`：生活組是人際溝通教練，不提人資與勞動法規，風險改提 113 保護專線；
    表白要尊重對方的回答、不教讓對方非答應不可；孩子依年紀扮演；不涉及性的描寫。
  - 違法意圖關鍵字依組別（`practice-safety.js`）：生活組提到「親她」不擋，跟蹤、偷看手機、對家人動手會擋，提醒換成 113。
- 「這句重練」（2026-11-28 使用者同意）：說過的話是表現，只能重練最新一句。原句留著劃線、標「重練掉的」，
  他不記得那一組（不送給角色扮演），回饋時以〔重練掉〕標示拿來對照，仍算回合。不提供重抽他的回覆。
- **成長與滿足的四個機制**（2026-11-28，顧問工作流程提出、跑偏審查後實作）：
  - 回饋有根據：strengths／adjustments 每點先「」引用使用者說過的話；`groundQuote` 比對逐字稿，
    rewrite.original 與 focus_check 的引用對不上就不顯示，不會讓人看到「我沒說過的話」。狀況卡分清事實與推想，不下「你想太多」的結論。
  - 「帶進真實對話」小抄（carry：開場可以說／如果他說／你可以接），在回饋最上方，可複製；紀錄頁不展開也看得到，人資提醒排在它前面。
  - 再練一次帶著上次的 next_step 當「這次刻意練」（focus），只送給回饋、不送給角色扮演；回饋用 focus_check 描述有沒有做到，不打分數。
  - 檢查清單（2026-12-04 Adam 選，D-004）：不打 1–10 分，改成五個看得到的動作（`practice-data.js` 的 `CHECKS`：事實、感受、問他、接住他、下一步），
    回饋寫「這次做到 N／5 項」，做到的每項都引用使用者說過的話（`checksFrom` 用 `groundQuote` 把關，重練掉的不算）；
    再練一次時顯示「上次做到 X 項」。舊紀錄沒有這欄就不顯示。
  - 對練中可以展開狀況卡（不呼叫 AI）。
  - 補充細節的例子（2026-12-04 Adam 選，D-004）：選了跟誰談和談什麼後，按「看看三個例子」才呼叫 AI（路由 `POST hints`，effort `low`，
    只送點選、不送使用者寫的字，不計數、不儲存）；點一個放進補充細節。點選變了例子就清掉。
  - 「對方像哪位小夥伴」有「我也看不出來」（2026-12-04 Adam），AI 推想並在 state 寫出一兩種可能。
  - 刻意不做（審查者否決）：練完滿意度問卷、主動追問「談過了嗎」、揭曉「他其實在意的是」、新增伺服器計數。
- 衡量的是「有沒有真的去談、談得比較好」，不是使用次數。

## 單一事實來源（SSOT，2026-11-28 使用者要求）

每一種資料或文字只定義在一個地方，其他地方都從那裡讀；新增功能前先找有沒有現成的來源。

| 什麼 | 唯一來源 | 誰在用 |
|---|---|---|
| 情境維度與選項 | `public/src/scenario.js` | 描述頁、AI 提示、後端驗證、資料庫計數（`dim_*`） |
| 情緒小夥伴 | `public/src/companions.js` | 圖鑑、情境維度、狀況卡、回饋、計數 |
| 快速題 | `public/src/drills.js` | 快速題畫面、提示、計數 |
| 上限、狀況卡欄位、回饋檢查清單 | `public/src/practice-data.js` | 前後端驗證與畫面 |
| 安全關鍵字與提醒文案 | `public/src/practice-safety.js` | 前後端 |
| AI 訊號種類 | `server/coach.js` 的 `SIGNALS` | 所有 JSON schema 與解析 |
| 產品名稱與標語 | `public/src/brand.js` | 畫面、本機伺服器；靜態檔由 `test/site.test.js` 檢查一致 |
| HTML 跳脫 | `public/src/html.js` | 所有畫面 |
| 插畫 | `public/src/illustrations.js` | 每個畫面 |
| 念出回覆、用說的 | `public/src/voice.js` | 對練畫面 |
| 找到自己的路（在意的事、四條路） | `public/src/self-path.js` | 畫面、提示、驗證、紀錄 |
| 確認是真人（Turnstile 網站金鑰、通行證） | `public/src/human.js` | API 呼叫、後端驗證 |
| 走到哪一步、停留分級 | `public/src/journey.js` | 畫面計數、後端驗證（`COUNT_KINDS`） |
| 常見情境頁（14 題、sitemap） | `scripts/situations-data.mjs`（改完跑 `npm run situations`，產生檔要 commit） | `/situations/*`、`sitemap.xml` |
| 小抄圖片 | `public/src/carry-image.js` | 回饋頁、過去紀錄的「存成圖片」 |
| 離線快取清單 | `public/sw.js` 的 `SHELL` | 測試檢查涵蓋 `public/src/` 每個檔案 |

改選項時保留舊 id（它們存在練習紀錄與資料庫裡）。

## 產品原則（改任何文案或功能前都要守）

- 語氣是教練，不是審判；不貼「霸凌者」「情緒勒索」這類標籤，只描述行為與影響。
- 不做連續天數、不做任何懲罰、催促或讓人有罪惡感的文案。`test/site.test.js` 會掃描禁用字詞。
- 隱私：你寫的內容只即時轉給 Claude，後端不儲存、不記錄（不要在 `server/` 加會印出請求內容的 log）；
  練習紀錄只存狀況描述、狀況卡與回饋，不存逐字稿，而且只存在使用者自己的瀏覽器。
  伺服器端只存上面說的次數與自願投稿的改寫版；要多存任何東西，先問使用者。
- 安全：危機訊號一律停止並提供 1925 安心專線；想違法處理部屬時不協助，提醒勞動法規、建議找人資或法務；
  涉及去留、調職、懲處、調薪等，狀況卡與回饋要提醒「先跟人資確認程序」。
  生活組：跟蹤、監控、強迫、對家人動手時不協助，提醒 113 保護專線。

## 技術

- 前端是純靜態網頁，原生 ES modules，零依賴，沒有建置步驟。不要引入框架或打包工具，除非使用者要求。
- 唯一的 npm 依賴是後端用的官方 `@anthropic-ai/sdk`。前端不 import 它。
- 對外公開的網站檔案都在 `public/`，只有這個資料夾會被部署。測試、腳本、文件放在外面。
- `public/src/app.js`：進入點（儲存空間、事件轉接）。`public/src/practice-view.js`：所有畫面與流程。
- `public/src/companions.js`：六位情緒小夥伴（名字、造型、保護什麼、職場上的樣子、練習情境）。圖鑑頁、狀況卡、回饋共用；
  `public/companions.html` + `public/src/companions-page.js` 是圖鑑頁。
- `public/src/drills.js`：快速題題庫。`server/store.js`：次數與投稿的儲存（D1）。`scripts/mock-d1.mjs`：假的 D1。
- `public/src/practice-data.js`：上限（12 回合、每則 500 字、描述 600 字）、狀況卡欄位。前後端共用。
- `public/src/scenario.js`：情境維度（SSOT）。`public/src/brand.js`：產品名稱。`public/src/html.js`：畫面共用工具。
- `public/src/practice-safety.js`：危機與違法意圖的關鍵字判斷與提醒文案。前後端共用。
- `public/src/practice.js`：練習紀錄（`emo.practice.v2`，舊版 v1 唯讀相容）、邀請碼、呼叫後端（不碰 DOM）。
- `server/coach.js`：後端邏輯（驗證、組提示、呼叫 Claude、解析）。`functions/api/practice/[action].js` 只是把
  Cloudflare Pages Function 的請求轉進去。路由：`GET /api/practice/status`、`POST verify`、`brief`、`turn`、`feedback`、`drill`、
  `hints`、`path`、`contribute`（`mode: preview | save`）、`count`（只接受圖鑑的 `resonate`，不需要邀請碼）。邀請碼放在 `x-access-code` 標頭。後端不存狀態：情境（`situation`＋`dims`）與狀況卡由前端每次帶回來，後端驗證。
- `scripts/mock-claude.mjs`：假的 Claude client，測試和 smoke 用，不連網路。
- 模型：`claude-opus-5-5`（Claude Opus 5.5）。理由：claude-api skill 的預設就是它，角色扮演要能細膩地依主管語氣
  調整反應、回饋要具體又不貼標籤，需要最好的判斷力；價格比上一代 Opus 低。參數：
  - 思考用 adaptive（Opus 5.5 不能關閉思考）；狀況卡 effort `medium`，對練回合 `low`（要快），回饋 `high`（品質優先）。
  - 三種請求都用結構化輸出（`output_config.format` JSON schema）：狀況卡回 `{signal, title, person, state, blind_spot, risk, opening, companion}`，
    對練回 `{signal, reply}`，`signal` 讓 AI 回報危機或違法意圖；回饋回固定欄位加 `risk_note` 與 `companion {id, note}`。
    `companion` 是小夥伴 id 的 enum；解析時不合法就省略，不影響其他內容。
  - 拒答備援：`betas: ['server-side-fallback-2026-07-01']` + `fallbacks: 'default'`，仍拒答時回友善訊息。
  - system prompt 加 `cache_control`，同一次對練的後續回合可以命中快取。
- 快速題 effort `low`、投稿改寫 effort `low`，都用結構化輸出，也都有 crisis／unlawful 訊號。
- 環境變數（Cloudflare Pages 專案設定，Production 和 Preview 都要設，用加密的 Secret）：
  `ANTHROPIC_API_KEY`；`ACCESS_CODE`（邀請碼）選用：有設才要邀請碼，沒設就開放使用（Adam 2026-12-03：開放，費用用 Anthropic Console 的花費上限控管）。絕不寫進 repo。沒有金鑰時畫面顯示「等待設定」。
  本機 `ANTHROPIC_API_KEY=... npm start` 也能真的對練（加 `ACCESS_CODE=...` 就要邀請碼）。
- `public/sw.js` 是先走網路的 service worker。新增會在離線時用到的檔案時，加進它的 `SHELL` 清單（有測試檢查清單裡的檔案存在）。
- 改了 `sw.js` 的快取內容結構時，把 `CACHE` 版本號加一。

## 開發循環

1. 在功能分支上開發，不要直接 push 到 `main`。
2. 改完跑 `npm test`（全部要過）和 `npm run smoke`（手機尺寸、淺色與深色各跑一次完整流程，截圖輸出到 `screenshots/`）。新功能要在 `scripts/smoke.cjs` 裡加上對應的步驟。
3. 用 SendUserFile 把關鍵畫面的截圖傳給使用者，深淺色挑重要的就好。
4. push 分支後，Cloudflare 會自動部署預覽，約 1 分鐘。回覆使用者預覽網址：
   `https://<分支別名>.emo-aixmoment.pages.dev`
   分支別名是分支名稱轉小寫、非英數字元換成 `-`、取前 28 個字元，
   例如 `claude/partner-profile` → `https://claude-partner-profile.emo-aixmoment.pages.dev`。
   給網址前先確認部署成功（見下方「查部署狀態」），並實際打開確認回應 200。
5. 使用者說可以上線時，開 PR 到 `main`。合併後 `https://emo.aixmoment.com` 會自動更新。

## 多個工作階段的協作（2026-11-28 定）

同一時間可能有不只一個 Claude 工作階段在改這個 repo。為了不互相覆蓋：

- **只有一個主工作階段**：負責產品決定（改名、刪功能、資料收集範圍）、跟使用者確認，以及合併到 `main`。
  目前的主工作階段是「情緒APP核心概念設計」。其他工作階段都是子工作階段，只做被指派的一件事。
- **開工前先同步**：`git fetch origin`，從最新的 `origin/main` 開自己的分支，一個工作階段一個分支、名稱不重複。
- **不要直接 push `main`**：子工作階段做完就 push 自己的分支並回報主工作階段（或開 PR），由主工作階段合併。
- **合併前再同步一次**：`main` 有新提交時，先把 `main` 合併進自己的分支，重跑 `npm test` 和 `npm run smoke`，全過才合併。
  合併一律用快轉或 PR，不改寫已經 push 的歷史。
- **避免同時改共用檔**：`CLAUDE.md`、`public/src/practice-view.js`、`server/coach.js`、`scripts/smoke.cjs`、`public/styles.css`
  幾乎每個功能都會動到。同一時間只讓一個工作階段改這些檔案；要並行時，事先分好各自負責的檔案。
- **產品決定只寫在 `CLAUDE.md`**：子工作階段跟使用者討論出的提案，交回主工作階段，跟使用者確認後再寫進來。
- **子工作階段做完就封存**：回報結果與未完成事項後，由主工作階段請使用者封存，不要讓閒置的工作階段之後又動 repo。
- 開新工作階段時，第一件事是讀這份 `CLAUDE.md` 並 `git fetch`，看 `main` 最近的提交，確認自己不是在舊版本上工作。

## 開發注意事項（各工作階段累積的經驗）

- Preview 和 Production 的環境變數是分開設的。2026-12-05 Adam 選 A：Preview 放一把測試用的 `ANTHROPIC_API_KEY`（Console 裡另一把，花費分開看），
  真實 AI 的測試在預覽網址做，不在正式網站做；預覽分支（`*.emo-aixmoment.pages.dev`）不計數、不收投稿（`coach.js` 的 `isPreviewHost`）。
  改完要重新部署才生效。給預覽網址前先打 `/api/practice/status` 看 `ready`、`missing`。
- 等部署時不要用 sleep 輪詢；用 until 迴圈查部署狀態，條件是 `latest_stage` 為 deploy/success 或 failure。
- smoke 裡故意用錯的邀請碼會在 console 留一筆 401，console 錯誤過濾要排除 `status of 401`。
- 禁用字詞測試會掃情境、例子、題目、註解，連「負面回饋」「失敗時」也會擋；改寫成「需要改進的回饋」「寫不進去時」。
- 確認 Functions 能打包：`npx wrangler pages functions build`；本機用 workerd 跑後端：`wrangler pages dev public --binding ...`。
- 分支若是在舊版上做的，先跟使用者確認方向再移植，不要直接合併；要讓分支內容等於 `main` 又不強制 push，可用 `git merge -s ours` 再快轉。
- aixmoment.com 網域在 Cloudflare 有「瀏覽器快取 TTL 4 小時」，會把 `/src/*.js` 的 Cache-Control 改成 max-age=14400
  （`emo-aixmoment.pages.dev` 不受影響）。所以 `sw.js` 用 `fetch(request, { cache: 'no-cache' })` 每次回伺服器確認版本。
  上線後使用者說沒看到新版時，先請他重新整理一次（新的 service worker 接手後就正常）。pages.dev 正式網址看得到畫面，但不能練習（見下一條）。
  根本解法是在 Cloudflare 的 aixmoment.com → 快取 → 設定，把「瀏覽器快取 TTL」改成「遵循現有標頭」（會影響整個網域，要使用者決定）。
- 用說的（2026-12-04 Adam 決定，D-005，取代原本「只用鍵盤聽寫」）：對練輸入框下有「按一下，用說的」（`voice.js` 的 `listen`，瀏覽器的
  SpeechRecognition，`_headers` 改成 `microphone=(self)`）。聲音由手機或瀏覽器轉成文字（可能經過 Apple 或 Google），隱私說明有寫；
  本站只收到文字。兩種模式可切換（`emo.mic.v1`）：「先讓我看」（預設，說完放進輸入框，可「重說」回到說之前的字）與「自動送出」
  （聽錯用「收回這句」）。瀏覽器不支援就不顯示按鈕，鍵盤聽寫仍可用。smoke 用假的 SpeechRecognition（要同時蓋掉有前綴和沒前綴的）。
- 走到哪一步、停多久（2026-12-05 Adam 選，D-015）：`public/src/journey.js` 是步驟與分級的唯一來源。換畫面時記 `step`（每次造訪每步一次）
  與上一步的 `dwell`（`<步驟>_lt1|1to3|3to10|gt10`），關網頁時記 `dwell_exit`；對練說到第 3 句記 `step` `chat3`。走 `POST count`（不需邀請碼）。
  不追蹤是誰、不用 cookie。看漏斗：`SELECT kind, key, SUM(n) n FROM counts WHERE kind IN ('step','dwell','dwell_exit') GROUP BY kind, key ORDER BY kind, n DESC`。
  iOS 直接滑掉 App 時 `pagehide` 不一定觸發，`dwell_exit` 會偏少，以 `step` 的人數落差為主。
- 外表或打扮（2026-12-05 Adam，D-017）：「談什麼」有「他評論我的外表或打扮」（跟部屬、孩子談時不出現）。不做美妝或穿搭建議，練的是怎麼回應評論；
  `coach.js` 的 `TOPIC_TEXT` 依談什麼補提示，職場帶性意味或反覆評論身材時提醒記錄與申訴管道。
- 防盜用（2026-12-05 Adam）：`coach.js` 的 `blockedOrigin`：別的網站的網頁（Origin 不同或 `sec-fetch-site: cross-site`）呼叫 API 回 403；
  `emo-aixmoment.pages.dev` 正式網址不給呼叫 API（它不經過 aixmoment.com 的流量規則），預覽分支與本機不受影響。
  擋程式大量呼叫靠 Cloudflare 速率限制（EM3，Adam 設）與 Turnstile（2026-12-05 上線）：`public/src/human.js` 只在 `emo.aixmoment.com` 載入小工具
  （interaction-only，需要時才出現），token 經 `POST human` 換一張 1 小時的 HMAC 通行證，之後要用 AI 的路由都帶 `x-human-pass`；
  被拒（`human_required`）時 `createApi` 重驗一次。後端只在正式網址且有 `TURNSTILE_SECRET_KEY`（Production Secret）時檢查；預覽、本機、沒密鑰都不驗證。
- 對方扮演與難度（2026-12-05 Adam 選，D-011，依 16 位模擬使用者）：`scenario.js` 的 `level` 維度（好說話／一般／很難談，沒選＝一般），
  `coach.js` 的 `levelText` 放進扮演提示；扮演規則要求慢慢鬆動、保留個性、不把狀況卡的推想當內情說出、依年紀世代與中文程度說話、不稱讚使用者。
  職場風險提醒：小店改提勞動法規或勞工局，跟主管或客戶談自己的薪資付款時改提準備依據與替代方案。
- 色系（2026-12-05 Adam 選，D-007，方案 A）：變數都在 `public/styles.css` 開頭。主按鈕用 `--accent-strong`（白字對比 ≥4.5），
  `--accent` 只當邊框與點綴；已選用 `--selected-bg`／`--selected-ink`；連結用 `--link`；危機畫面用 `--crisis`；正向用 `--positive`（藍，色弱可分）；
  生活組由 `main[data-domain="life"]` 換成 `--life-accent` 系列。小夥伴的顏色只用在頭像，不整頁變色。改顏色要重算對比。
- 對練畫面（2026-12-05 Adam 選，D-006，依 4 位模擬使用者的體感問卷）：他的話（含開場）是靠左泡泡，標「他」與他的小夥伴頭像，
  括號裡的動作用小字（`voice.js` 的 `splitStage`），每句有「再聽一次」。第一次按「用說的」時問一次要不要念出他的回覆（`voiceAsked`），
  之後只在用說的那句之後念，打字送出不念。開場說法卡是虛線＋「＋」。問卷只看截圖，結論要靠真人試用驗證。
- 念出他的回覆（2026-12-04 Adam 選，D-003）：對練畫面的「念出他的回覆」開關（`public/src/voice.js`，記在 `emo.voice.v1`，預設關），
  只用 `localService` 的本機中文語音，沒有就不顯示開關；念之前拿掉括號裡的動作。之後若做免手動模式（開車），
  Adam 已決定：全程只靠聲音、畫面不用看，開始前提醒先設定好再上路，回饋等停好車再看。

## 部署

- Cloudflare Pages 專案 `emo-aixmoment`，已連結 GitHub `adamou0408/emo`：
  正式分支 `main`，其他分支自動產生預覽。建置指令 `npm ci`（只為了安裝 Functions 的依賴），輸出目錄 `public`。
- 正式網址：`https://emo.aixmoment.com`（也可用 `https://emo-aixmoment.pages.dev`）。
- Cloudflare 帳戶 ID：`6e40aedcc7035de56fd9ed7a02b0ef77`。
- `emo` 雲端環境存了 `api.cloudflare.com` 的 Cloudflare Pages token，由網路代理自動帶入，
  curl 時不用自己加 Authorization 標頭。
- 查部署狀態：
  `curl -s https://api.cloudflare.com/client/v4/accounts/6e40aedcc7035de56fd9ed7a02b0ef77/pages/projects/emo-aixmoment/deployments`
- `functions/` 由 Cloudflare Pages 在部署時用 wrangler 打包。Pages 沒有建置指令時不會安裝依賴，
  所以專案的建置指令設為 `npm ci`（2026-11-27 經 API 設定），SDK 才會被打包進去；輸出目錄仍是 `public`。本機可用 `npx wrangler pages functions build` 確認能打包。
- 不要用 `wrangler pages deploy`：直接上傳會被網路代理擋下（它會換掉上傳用的臨時憑證）。一律透過 git push 部署。
- `public/_headers` 設定 Cloudflare Pages 的回應標頭。
- 累積資訊的資料庫：Cloudflare D1 `emo-insights`（id `b841d125-3dad-4bc8-a3d3-297ad1a4a5f8`），
  已綁定到 Production 與 Preview（綁定名稱 `DB`），資料表由 `server/schema.sql` 建立。token 有 D1 Edit 權限。
  查詢（設計新題目時用，只讀）：
  `curl -s -X POST https://api.cloudflare.com/client/v4/accounts/6e40aedcc7035de56fd9ed7a02b0ef77/d1/database/b841d125-3dad-4bc8-a3d3-297ad1a4a5f8/query -H 'Content-Type: application/json' -d '{"sql":"SELECT kind, key, SUM(n) AS n FROM counts GROUP BY kind, key ORDER BY n DESC"}'`
  改了綁定或環境變數後，要重新部署（例如對 `/deployments` POST `branch=main`）才會生效。
  Cloudflare API 偶爾回 `971` 要求放慢速度，等幾十秒再試即可。

## 飛輪銜接（由 adamou0408/bdinfo 主工作階段管理）

- **接手先讀 `docs/STATUS.md`**（目前狀態與下一步），做完更新它。

- 產品：心靈健身房；產品線：AI 應用（見 bdinfo `docs/portfolio-overview.md`）
- 規則來源：bdinfo `docs/flywheel/GOAL.md`、`docs/flywheel/new-project.md`。和本檔衝突時，以本 repo 自己的規則為準，並回報主工作階段。
- Adam 要做的事：寫在 bdinfo `docs/OWNER-TODO.md`，本 repo 不另開清單（例外：Adam 只開本 repo 時，見下一行）。
- Adam 只開本 repo 時做的決定：記進本 repo 的 `docs/open-questions.md`（沒有就建）或 `docs/decisions/`，並在 `docs/STATUS.md` 的「待同步回 bdinfo」清單加一行（日期＋一句話）；Adam 的新待辦也先寫那裡，由 bdinfo 主工作階段同步後清空。
- 網址、金鑰名稱、費用：登記在 bdinfo `docs/flywheel/resources.md`（只記名稱，不記值）。
- 工作方式：由主工作階段開子工作階段處理，分支 `claude/<主題>`；完成寫 `docs/handoff/<主題>.md`，並用 send_message 回報開出你的主工作階段。
- 合併：AI 驗證後可自行合併（Adam 2026-11-29 決策單）；照本 repo 自己的驗證規則跑完才合併。
- 部署：emo.aixmoment.com（Cloudflare Pages＋D1，邀請制）
- 健康檢查：https://emo.aixmoment.com
- 對外：只寫 Adam、詔雲科技 / aixmoment；不寫客戶、機關、競品、Adam 任職公司名稱；示範資料一律虛構；`.env` 與金鑰不進版控。
- 回覆 Adam 用繁體中文，需要決定的事用選擇題（最多 4 題，建議放第一個）。

<!-- flywheel:begin（由 fly 管理，請勿手改；移除請執行 fly uninstall） -->
@AGENTS.md
<!-- flywheel:end -->
