import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../public/', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('manifest 是合法 JSON，圖示檔都存在', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, '/');
  for (const icon of manifest.icons) {
    assert.ok(existsSync(new URL(icon.src.slice(1), root)), `缺少 ${icon.src}`);
  }
});

test('service worker 預先快取的檔案都存在', () => {
  const list = read('sw.js').match(/const SHELL = \[([\s\S]*?)\]/)[1];
  const paths = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((p) => p !== '/');
  assert.ok(paths.length > 0);
  // 沒有副檔名的路徑（例如 /companions）在 Cloudflare Pages 對應到 .html 檔
  for (const p of paths) {
    const file = /\.[a-z]+$/.test(p) ? p.slice(1) : `${p.slice(1)}.html`;
    assert.ok(existsSync(new URL(file, root)), `缺少 ${p}`);
  }
});

test('index.html 引用的本機檔案都存在', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 4);
  for (const ref of refs) assert.ok(existsSync(new URL(ref, root)), `缺少 ${ref}`);
});

test('主管練習室的 Pages Function 存在，並交給 server/coach.js 處理', () => {
  const fn = readFileSync(new URL('../functions/api/practice/[action].js', import.meta.url), 'utf8');
  assert.match(fn, /handlePractice/);
  assert.match(fn, /env/);
});

test('repo 裡沒有寫死的 Anthropic 金鑰', () => {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const skip = new Set(['node_modules', '.git', 'screenshots', 'docs']);
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (skip.has(name)) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(js|mjs|cjs|json|md|html|toml|yml)$|^_headers$/.test(name)) files.push(path);
    }
  };
  walk(repo);
  for (const file of files) assert.ok(!/sk-ant-[a-z0-9]/i.test(readFileSync(file, 'utf8')), `${file} 疑似有金鑰`);
});

test('畫面文案沒有連續天數或懲罰式用語', () => {
  const banned = ['連續', '天數', 'streak', '中斷', '負面', '失敗', '懲罰', '偷懶', '錯過', '落後'];
  const files = [
    'public/index.html',
    'public/companions.html',
    'public/src/app.js',
    'public/src/companions.js',
    'public/src/companions-page.js',
    'public/src/drills.js',
    'public/src/scenario.js',
    'public/src/brand.js',
    'public/src/carry-image.js',
    'public/src/html.js',
    'server/store.js',
    'public/src/practice-view.js',
    'public/src/practice-data.js',
    'public/src/practice-safety.js',
    'public/src/practice.js',
    'server/coach.js',
    'scripts/situations-data.mjs',
    'scripts/build-situations.mjs',
    ...readdirSync(new URL('situations/', root)).map((name) => `public/situations/${name}`),
  ];
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').toLowerCase();
    for (const word of banned) {
      assert.ok(!text.includes(word), `${file} 出現了「${word}」`);
    }
  }
});

test('產品名稱只有一個來源：靜態檔與 brand.js 一致', async () => {
  const { BRAND } = await import('../public/src/brand.js');
  const html = read('index.html');
  assert.match(html, new RegExp(`<title>${BRAND.name}</title>`));
  assert.match(html, new RegExp(`apple-mobile-web-app-title" content="${BRAND.name}"`));
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name, BRAND.name);
  assert.equal(manifest.short_name, BRAND.name);
  assert.ok(read('companions.html').includes(BRAND.name));
  // 程式碼裡不再寫死名稱（brand.js 以外）
  for (const file of ['src/app.js', 'src/practice-view.js', 'src/practice.js', 'src/practice-safety.js', 'src/companions-page.js']) {
    assert.ok(!read(file).includes(BRAND.name), `${file} 應該從 brand.js 讀名稱`);
  }
});

test('共用小工具只有一份：escapeHtml 只定義在 html.js', () => {
  for (const file of ['src/practice-view.js', 'src/companions-page.js', 'src/app.js']) {
    assert.ok(!/function escapeHtml/.test(read(file)), `${file} 應該 import html.js 的 escapeHtml`);
  }
});

test('離線快取清單涵蓋所有頁面程式', () => {
  const list = read('sw.js').match(/const SHELL = \[([\s\S]*?)\]/)[1];
  for (const name of readdirSync(new URL('src/', root))) {
    assert.ok(list.includes(`'/src/${name}'`), `sw.js 的 SHELL 缺少 /src/${name}`);
  }
});

test('service worker 每次都回伺服器確認版本，不受網域的瀏覽器快取設定影響', () => {
  assert.match(read('sw.js'), /fetch\(request, \{ cache: 'no-cache' \}\)/);
});

test('每個畫面都有插畫，插畫是裝飾、不帶文字資訊（2026-12-04）', async () => {
  const { SCENE_IDS, illustration } = await import('../public/src/illustrations.js');
  for (const id of ['welcome', 'describe', 'brief', 'chat', 'feedback', 'drill', 'path', 'records', 'care']) {
    assert.ok(SCENE_IDS.includes(id), `缺少 ${id} 插畫`);
    const html = illustration(id);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /<svg viewBox="0 0 320 160"/);
  }
  assert.equal(illustration('nope'), '');
});

test('贊助連結（D-009）：空的就不顯示，有的話只能是 https', async () => {
  const { BRAND } = await import('../public/src/brand.js');
  assert.ok(BRAND.donateUrl === '' || /^https:\/\/[^\s"'<>]+$/.test(BRAND.donateUrl));
});

test('商業合作信箱只有一個來源：頁尾跟 brand.js 一致', async () => {
  const { BRAND } = await import('../public/src/brand.js');
  assert.ok(read('index.html').includes(`mailto:${BRAND.salesEmail}?`));
});

// 常見情境頁（2026-12-06）：靜態頁由 scripts/build-situations.mjs 產生，要跟資料一致、可被搜尋。
test('常見情境頁跟 situations-data.mjs 一致（改了資料要跑 npm run situations）', async () => {
  const { buildSituationFiles } = await import('../scripts/build-situations.mjs');
  const files = buildSituationFiles();
  for (const [path, content] of Object.entries(files)) {
    assert.ok(existsSync(new URL(path, root)), `缺少 public/${path}，請跑 npm run situations`);
    assert.equal(read(path).replace(/\r\n/g, '\n'), content, `public/${path} 跟資料不一致，請跑 npm run situations`);
  }
  const pages = readdirSync(new URL('situations/', root));
  assert.equal(pages.length, Object.keys(files).filter((p) => p.startsWith('situations/')).length, 'public/situations/ 有多出來的舊檔案');
});

test('每個情境頁有標題、說明、canonical、Open Graph，並列在 sitemap 裡', async () => {
  const { ORIGIN, INDEX_PATH, pagePath } = await import('../scripts/build-situations.mjs');
  const { SITUATIONS, GROUPS } = await import('../scripts/situations-data.mjs');
  const sitemap = read('sitemap.xml');
  assert.match(read('robots.txt'), new RegExp(`Sitemap: ${ORIGIN}/sitemap.xml`));
  assert.ok(sitemap.includes(`<loc>${ORIGIN}${INDEX_PATH}</loc>`));
  assert.equal(SITUATIONS.length, 14);
  assert.equal(new Set(SITUATIONS.map((s) => s.slug)).size, SITUATIONS.length, 'slug 不能重複');
  assert.equal(new Set(SITUATIONS.map((s) => s.title)).size, SITUATIONS.length, '標題不能重複');
  for (const s of SITUATIONS) {
    assert.match(s.slug, /^[a-z0-9-]+$/);
    assert.ok(GROUPS.some((g) => g.id === s.group));
    assert.equal(s.openers.length, 3, `${s.slug} 要有三種開場說法`);
    const html = read(`situations/${s.slug}.html`);
    const url = `${ORIGIN}${pagePath(s)}`;
    assert.match(html, /<title>[^<]+｜心靈健身房<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]{20,}">/);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(html.includes(`<meta property="og:url" content="${url}">`));
    assert.match(html, /<meta property="og:title" content="[^"]+">/);
    assert.match(html, /<meta property="og:description" content="[^"]+">/);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), `sitemap 缺少 ${s.slug}`);
    assert.ok(html.includes('href="/situations/"'), `${s.slug} 要連回總覽`);
    assert.ok(read('situations/index.html').includes(`href="${pagePath(s)}"`), `總覽缺少 ${s.slug}`);
  }
});

test('「用這題開始練」帶的點選都是 scenario.js 認得、而且在那個關係下看得到的選項', async () => {
  const { practiceHref } = await import('../scripts/build-situations.mjs');
  const { SITUATIONS } = await import('../scripts/situations-data.mjs');
  const { cleanDims, keepShownDims, domainOf } = await import('../public/src/scenario.js');
  const { MAX_SITUATION_CHARS } = await import('../public/src/practice-data.js');
  for (const s of SITUATIONS) {
    assert.deepEqual(cleanDims(s.dims), s.dims, `${s.slug} 有不認得的選項`);
    assert.deepEqual(keepShownDims(s.dims), s.dims, `${s.slug} 的選項在這個關係下不會出現`);
    assert.equal(domainOf(s.dims), s.dims.domain);
    assert.ok([...s.situation].length <= MAX_SITUATION_CHARS);
    const params = new URL(practiceHref(s), 'https://x').searchParams;
    assert.equal(params.get('situation'), s.situation);
    assert.equal(params.get('relation'), s.dims.relation);
  }
});

test('首頁頁尾有「常見情境」入口', () => {
  assert.match(read('index.html'), /<a href="situations\/">常見情境<\/a>/);
});
