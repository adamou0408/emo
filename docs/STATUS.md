# 目前狀態（給任何接手的 AI 先讀）

> 由 bdinfo 主工作階段維護，最後更新 2026-12-03。接手時：先讀本檔、`CLAUDE.md`、`docs/handoff/` 最新的檔案；做完更新本檔的「現況」「下一步」，並回報 bdinfo 主工作階段（找不到就只更新本檔）。全局方向、Adam 的決定與待辦在 adamou0408/bdinfo 的 `docs/flywheel/GOAL.md`、`docs/OWNER-TODO.md`、決策單 https://claude.ai/artifact/FpQxbPbSeGoLLoMKtQKQZE 。

## 這是什麼
心靈健身房（AI 應用）

## 全局決定（影響本 repo）
- 詔雲主軸：「把專業做成產品」的工作室；團圓是累積核心。AI 主動開發全力放在自有流量，其他產品線只回應訊號。
- 合併：AI 驗證（照本 repo 規則跑測試、建置、截圖）後可自行合併（Adam 2026-11-29）。

## 現況
- 頁尾導流連結：PR adamou0408/emo#3。
- 頁面瀏覽計數接上 biz.aixmoment.com（t.js，只送路徑不含 query）：見 docs/handoff/biz-intake.md。本站目前沒有 CSP。
- 講師合作包在 bdinfo docs/outreach/emo/，等 Adam 給講師名單。
- **flywheel 0.5.1（core）已安裝（2026-12-03，Adam 同意）**：`.flywheel/`、`AGENTS.md`、`.claude/skills/fly-*`、`.claude/settings.json`（hook 與權限），CLAUDE.md 加標記區塊（原檔備份在 `.flywheel/backup/`）。check 指令設成 `npm test`。卸載：`python3 .flywheel/bin/flywheel.py uninstall`。下一個在本 repo 開的工作階段會由 flywheel 帶上手（fly-onboard）。
- **開放使用（2026-12-03，Adam 決定）**：`ACCESS_CODE` 改成選用，沒設就不需要邀請碼（status 回 `codeRequired: false`，入口只顯示「開始練習」）。正式站要刪掉 Cloudflare Pages Production 的 `ACCESS_CODE` 才生效；費用由 Anthropic Console 對該金鑰設的每月花費上限控管。目前沒有每人次數限制，被大量呼叫時會先撞到花費上限、當月停用。

- **朋友試用回饋（2026-12-03）已上線**：選項可全部重選、對練第一句可點選 3 種開場說法、回饋手機排版、「跟誰談」加「其他人」（範圍仍只限職場）。PR #10。上線後用正式站實測一次「其他人＋分工」：AI 判斷出是跨部門主管，三種開場說法通順可用。

- **自動分析與進度條（2026-12-03）**：12 句說完自動開始回饋；等狀況卡、回饋、快速題時有會動的進度條與依序換的說明（純 CSS）。
- **對方不會改變時（D-001）**：A、B、C 已上線；D「找到自己的路」已上線（2026-12-04，規格 docs/specs/self-path.md）。

- **第二輪改善（2026-12-04）**：RWD（平板、電腦）、選項依「跟誰談」換說法、等他回覆時可收回打錯的句子、開場說法複選、每個畫面一張插畫。

## 下一步
- **讓產品變好（Adam 2026-12-03 交給本 repo 的工作階段，用 flywheel 帶）**：先跑 fly-onboard（目的、階段、驗收），再挑改進項目。「好」的標準是使用者練完真的去談、談得比較好，不是使用次數。
  - bdinfo 顧問報告重點（docs/advisor/2026-12-03-emo-positioning.md）：流程完整、付費 0；本週約 11 位訪客、主要來自 Facebook；單場 API 成本推算 US$0.25–0.75（Opus）；建議定位「講師課堂工具」，開放使用當試用入口。
  - 可以考慮的改進方向（由本 repo 工作階段與 Adam 決定）：用真 Claude 跑 10 個常見情境做品質評測（狀況卡、對練擬真度、回饋引用、小抄可用度）；只記步驟次數的漏斗（不存內容，要先問 Adam）；手機新手體驗走查。
  - Adam 的定位決定在 bdinfo 決策單（q-emo-position、q-emo-cost、q-emo-cap-hit 12-10 逾期照建議做），結果由 bdinfo 主工作階段寫回本檔。

## 待同步回 bdinfo

- 2026-12-03 Adam 決定（D-001）：心靈健身房擴大到「對方不會改變時，找到自己的路」，第二個流程（D）先寫規格。
- 2026-12-03 Adam 決定：心靈健身房「跟誰談」維持職場範圍，不加家人或伴侶，改加「其他人」。
- 2026-12-04 Adam 決定（D-002）：改成「職場」「生活」兩組，生活組收家人、伴侶或喜歡的人、孩子、朋友（取代上一行）；練習畫面加步驟導引。
- 2026-12-04 Adam 決定（D-003）：語音先做「念出他的回覆」（本機語音）；免手動開車模式之後做，全程只靠聲音。
- 2026-12-04 Adam 決定（D-004）：補充細節加 AI 寫的三個例子；回饋加「做到幾項」檢查清單（不打分數）。
- 2026-12-04 Adam 決定（D-005）：對練加網頁麥克風「用說的」，先讓我看／自動送出兩種模式；聲音經手機或瀏覽器（Apple、Google）轉文字。
- 2026-12-05 Adam 決定（D-006）：依體感問卷改對練畫面：他的話改泡泡＋頭像、每句可再聽、第一次用說的時問要不要念（之後只念用說的那句）。
