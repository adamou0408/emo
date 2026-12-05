# 小抄存成圖片（2026-12-06）

- 位置：`practice-view.js` 的 `carryHtml`（回饋頁最上面與紀錄頁都會出現）多一個「存成圖片」按鈕與一行提醒。
- 畫圖：`public/src/carry-image.js`（新檔，已加進 `sw.js` 的 SHELL，CACHE 升到 emo-v18）。canvas 1080 寬、固定淺色、中文逐字換行，角落「心靈健身房 emo.aixmoment.com」。
- 存法：點擊當下同步產生 PNG（`toDataURL`），`navigator.canShare({files})` 可以就 `navigator.share`；使用者取消不做事；不支援或出錯就下載 `emo-carry.png`。
- 隱私：不經伺服器、不上傳、不送任何計數（`test/carry-image.test.js` 檢查原始碼沒有 fetch／sendBeacon／journey；smoke 檢查計數沒有變）。
- 建議主工作階段在 CLAUDE.md 的 SSOT 表加一列：「小抄圖片｜`public/src/carry-image.js`｜回饋頁、紀錄頁」。
- 沒做：iOS Safari／Android 真機分享沒有實測（headless 沒有 share，smoke 用假的 share 與下載兩條路驗證）。
