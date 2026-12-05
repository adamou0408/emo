# LEDGER：資源帳本

> 每個任務結束時由 lead 新增一列（`handoff` 或 `verify` 之後）。只增不改。
> 目的：看得出算力花在哪、哪裡在重工、每次花費留下了什麼可以重複使用的資產。
> 模式：full（多角色）／single（單一 session）／low。中斷次數：因為逾時、服務不穩、額度用完而被迫換模型或重來的次數。
> 規模：S（一次對話內完成）／M（需要交接一次）／L（多次交接）。有實際 token 數就寫在備註。

| 日期 | 任務 | 角色 | 模式 | 模型層級 | 地端或雲端 | 規模 | 退回次數 | 問使用者次數 | 中斷次數 | 留下的資產 | 備註 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-03 | 試用回饋 1～3：重選、開場說法、回饋排版 | lead | single | 高 | 雲端 | S | 0 | 1 | 0 | smoke 新增重選與開場說法步驟；狀況卡 openers 欄位 | 第 4 點轉 OQ-001 |
| 2026-12-03 | 12 句說完自動分析＋會動的進度條 | lead | single | 高 | 雲端 | S | 0 | 0 | 0 | progressHtml 共用元件；smoke 的 slow() 可拍等待畫面 | |
| 2026-12-04 | D-001 對方不會改變時：A/B/C 提示與選項、D 找到自己的路 | lead | single | 高 | 雲端 | M | 0 | 2 | 1 | self-path.js SSOT；docs/specs/self-path.md；test/self-path.test.js | 中斷一次（工作程序重啟），從檔案接續 |
| 2026-12-04 | 第二輪改善：RWD、選項立場、收回、開場複選、插畫 | lead | single | 高 | 雲端 | M | 0 | 1 | 1 | illustrations.js；scenario labels/only；smoke 平板與電腦尺寸 | |
| 2026-12-04 | UX 步驟導引＋職場／生活兩組（D-002） | lead | single | 高 | 雲端 | M | 0 | 1 | 0 | scenario domain/domainOf；coach domainText；safety 依組別判斷；stepsHtml/nextHint | |
| 2026-12-04 | 小夥伴「我也看不出來」＋念出他的回覆（D-003） | lead | single | 高 | 雲端 | S | 0 | 1 | 1 | voice.js（本機語音、可測的 pickVoice）；smoke 假語音 | 中斷一次（工作程序重啟），從檔案接續 |
| 2026-12-04 | 補充細節例子＋回饋檢查清單（D-004） | lead | single | 高 | 雲端 | M | 0 | 1 | 1 | checksFrom 用 groundQuote 把關；hints 路由只送點選 | 中斷一次，從檔案接續 |
| 2026-12-04 | 用說的（兩種模式，D-005） | lead | single | 高 | 雲端 | S | 0 | 1 | 1 | voice.js listen/transcriptFrom；smoke 假 SpeechRecognition | 中斷一次，從檔案接續；Chromium 有無前綴的 SpeechRecognition，mock 要兩個都蓋 |
| 2026-12-05 | 體感問卷（4 位模擬使用者＋比較）→ 對練畫面 5 項（D-006） | lead＋5 agents | multi | 高 | 雲端 | M | 0 | 1 | 1 | 問卷與比較結果在 scratchpad survey/；smoke 的麥克風 mock 改成還原 start | 比較結果只當假設，要真人試用驗證 |
| 2026-12-05 | 色系研究（4 位模擬使用者＋配色師 3 方案＋示意圖）→ 方案 A（D-007） | lead＋2 agents | multi | 高 | 雲端 | S | 0 | 1 | 1 | 方案與對比計算在 scratchpad color/；示意圖產生器 preview.js | — |
| 2026-12-05 | 匿名貢獻簡化（D-008） | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | smoke 加 5c-contribute 截圖 | — |
| 2026-12-05 | 第一階段：贊助連結（D-009） | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | brand.js donateUrl（空的就不顯示） | Cloudflare 連接器沒有改 WAF 的權限，流量保護規則沒建成 |
| 2026-12-05 | 商業合作聯絡入口（D-010） | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | brand.js salesEmail＋site.test 檢查頁尾一致 | — |
| 2026-12-05 | 對方扮演研究（16 位模擬使用者）→ 扮演規則、難度、選項（D-011） | lead＋3 agents | multi | 高 | 雲端 | M | 0 | 1 | 1 | 研究在 scratchpad persona/；LEVEL_TEXT 可延伸 | 模擬只照規則推演，真實模型效果要上線後驗 |
| 2026-12-05 | 防盜用（D-014） | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | blockedOrigin＋測試 | — |
| 2026-12-05 | 描述頁下方文案與分區（同事試用疑惑） | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | smoke 2b-describe-bottom 截圖 | — |
| 2026-12-05 | 隱私說明改成三個重點＋詳細說明 | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | smoke 1b-privacy 截圖 | — |
| 2026-12-05 | 走到哪一步與停留分級計數（D-015） | lead | single | 高 | 雲端 | S | 0 | 1 | 1 | journey.js＋漏斗查詢語法寫進 CLAUDE.md | iOS 直接滑掉 App 時 pagehide 不一定觸發，dwell_exit 會偏少 |
| 2026-12-05 | 預覽分支不計數（D-016） | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | isPreviewHost＋測試 | — |
| 2026-12-05 | 外表或打扮選項（D-017） | lead | single | 高 | 雲端 | XS | 0 | 1 | 1 | TOPIC_TEXT 可放其他談什麼的注意事項 | — |
| 2026-12-05 | Turnstile 確認是真人（D-014 第二步） | lead | single | 高 | 雲端 | S | 0 | 1 | 1 | human.js＋HMAC 通行證＋測試 | 正式網址才能實測 Turnstile |
