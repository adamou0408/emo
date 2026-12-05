import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITE_LINE, wrapText, dataUrlToBytes } from '../public/src/carry-image.js';

const measure = (t) => [...t].length * 10; // 每個字 10px

test('小抄圖片：中文逐字換行，每行不超過寬度，字都在', () => {
  const text = '上個月有兩個交付比約定晚了一週，我想先聽聽你那邊的狀況。';
  const lines = wrapText(text, 100, measure);
  assert.ok(lines.length > 1);
  for (const line of lines) assert.ok(measure(line) <= 100, line);
  assert.equal(lines.join(''), text);
});

test('小抄圖片：英文單字不從中間拆開，空字串回一行空白', () => {
  const lines = wrapText('請看 report 第三頁', 80, measure);
  assert.ok(lines.some((l) => l.includes('report')));
  assert.deepEqual(wrapText('', 100, measure), ['']);
});

test('小抄圖片：角落是網站名稱與網址；只在瀏覽器產生，不上傳、不計數', () => {
  assert.equal(SITE_LINE, '心靈健身房 emo.aixmoment.com');
  const src = readFileSync(new URL('../public/src/carry-image.js', import.meta.url), 'utf8');
  assert.ok(!/fetch\(|sendBeacon|XMLHttpRequest|practice\.js|journey/.test(src), 'carry-image.js 不應送出任何資料');
  assert.deepEqual([...dataUrlToBytes('data:image/png;base64,AQID')], [1, 2, 3]);
});
