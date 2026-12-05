# 常見情境頁（2026-12-06）

- 目的：每個常見的難開口對話有一個固定網址，可被搜尋、方便 LINE 一對一傳。
- 內容唯一來源：`scripts/situations-data.mjs`（14 題，slug、標題、說明、三種開場、帶進練習的 situation 與 dims）。
- 產生：`npm run situations` → `public/situations/*.html`、`public/sitemap.xml`、`public/robots.txt`（產生的檔案要 commit；Pages 沒有建置步驟）。
  `test/site.test.js` 檢查產生的檔案跟資料一致、每頁有 title／description／canonical／OG、sitemap 都列到、dims 是 scenario.js 認得且看得到的選項。
- 練習連結：`/?situation=…&domain=…&relation=…&topic=…`。`practice-view.js` 的 `scenarioFromUrl` 改成也讀 domain、relation、topic（各自驗證，最後 `keepShownDims`），生活組題目才不會被當成職場。
- 入口：首頁頁尾「常見情境」。網址形式：總覽 `/situations/`、單題 `/situations/<slug>`（canonical 用這個形式）。
- 建議主工作階段在 CLAUDE.md 的 SSOT 表加一列：「常見情境頁｜`scripts/situations-data.mjs`｜情境頁、sitemap」。
- og:image 先用 /icons/icon-512.png（LINE 預覽會是方形圖示）。
- 沒做：專屬分享圖、結構化資料（FAQ schema）、Search Console 提交（要 Adam 帳號）。
