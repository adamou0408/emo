# 接上 biz.aixmoment.com 流量計數（2026-11-29）

分支 `claude/biz-intake`。由 bdinfo 主工作階段指派。

## 做了什麼
- `public/index.html`、`public/companions.html` 的 `<head>` 加 `<script src="https://biz.aixmoment.com/t.js" defer></script>`。
- 隱私說明（`public/src/practice-view.js` 的 `PRIVACY`）補一句：頁面瀏覽次數由詔雲自家的 biz.aixmoment.com 計數，只記頁面路徑與來源，不含練習內容、不用 cookie。

## 查證
- t.js 只送 `location.pathname`（不含 query）、`document.referrer`、`utm_source`、`utm_campaign`；DNT／GPC 開著就不送。
  所以 `/?situation=...` 的使用者文字不會送出。用 Playwright 攔截 `/api/track` 確認：`/?situation=王小明…` 送出的是 `{"path":"/"}`。
- `sw.js` 的 `SHELL` 沒加外部檔（照指示）。

## 跟指示不同的地方
- **本站沒有 CSP**：`public/_headers` 和 HTML 都沒有 `Content-Security-Policy`，所以沒有 script-src／connect-src 可以加，也就沒有 CSP 錯誤。
  沒有自行新增 CSP（新增是新的決定，可能擋到現有功能）。若要加，交回主工作階段決定。

## 留意
- referrer 是外站帶進來的完整網址，可能含對方網站的 query；這是 biz 端的事，要的話由 biz 只留來源網域。
