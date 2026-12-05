// 產品名稱的單一事實來源。靜態檔（index.html、companions.html、manifest）無法 import，
// 由 test/site.test.js 檢查它們跟這裡一致；改名時改這裡，再依測試的提示改那幾個檔案。
export const BRAND = {
  name: '心靈健身房',
  tagline: '下一場難開口的對話，先在這裡練一次。',
  // 贊助連結（2026-12-05 D-009 第一階段）：空字串就不顯示。
  // Adam 12-05：贊助頁 https://portaly.cc/aixmoment（公司共用），金流審核通過後才填進來。只放在回饋頁最下面，文案不催促、不讓人有罪惡感。
  donateUrl: '',
  // 商業合作信箱（2026-12-05 Adam 提供）：頁尾（index.html，由 test/site.test.js 檢查一致）與職場組回饋頁。
  salesEmail: 'sales@aixmoment.com',
};
