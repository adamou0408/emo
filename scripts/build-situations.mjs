// 產生常見情境頁（靜態 HTML）、sitemap.xml、robots.txt：npm run situations
// 內容的唯一來源是 scripts/situations-data.mjs；產生的檔案要 commit（Cloudflare Pages 沒有建置步驟，只部署 public/）。
// test/site.test.js 會用 buildSituationFiles() 比對 public/ 裡的檔案，忘了重新產生時測試會提醒。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '../public/src/brand.js';
import { escapeHtml } from '../public/src/html.js';
import { GROUPS, SITUATIONS } from './situations-data.mjs';

export const ORIGIN = 'https://emo.aixmoment.com';
export const INDEX_PATH = '/situations/';
export const pagePath = (s) => `/situations/${s.slug}`;

// 「用這題開始練」：首頁用 ?situation= 帶進補充細節，?domain=&relation=&topic= 帶好點選（practice-view.js 的 scenarioFromUrl）。
export function practiceHref(s) {
  const params = new URLSearchParams({ situation: s.situation, ...s.dims });
  return `/?${params}`;
}

const attr = (text) => escapeHtml(text);

function head({ title, description, path, type = 'website' }) {
  const url = `${ORIGIN}${path}`;
  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#FBF6EE" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#1F1A17" media="(prefers-color-scheme: dark)">
  <title>${escapeHtml(title)}｜${BRAND.name}</title>
  <meta name="description" content="${attr(description)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="${type}">
  <meta property="og:site_name" content="${BRAND.name}">
  <meta property="og:locale" content="zh_TW">
  <meta property="og:title" content="${attr(title)}">
  <meta property="og:description" content="${attr(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${ORIGIN}/icons/icon-512.png">
  <meta name="twitter:card" content="summary">
  <link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
  <link rel="stylesheet" href="/styles.css">
  <script src="https://biz.aixmoment.com/t.js" defer></script>
</head>`;
}

const FOOTER = `<footer class="made-by"><a href="https://aixmoment.com/?utm_source=emo&amp;utm_campaign=situations">由詔雲科技製作</a></footer>`;
const NOTE = '<p class="hint situation-note">這些說法是起點，不是標準答案；每段關係都不一樣，用你自己的話說。這裡是練習說話的地方，不是諮商或醫療服務。</p>';

function groupLinks(list, current = null) {
  return GROUPS.map((g) => {
    const items = list.filter((s) => s.group === g.id && s !== current);
    if (!items.length) return '';
    return `<h3>${g.label}</h3>
      <ul class="situation-links">${items.map((s) => `<li><a href="${pagePath(s)}">${escapeHtml(s.title)}</a></li>`).join('')}</ul>`;
  }).join('\n      ');
}

export function situationPage(s) {
  return `${head({ title: s.title, description: s.description, path: pagePath(s), type: 'article' })}
<body>
  <div class="app">
    <main id="guide" class="situation-page">
      <a class="back" href="/situations/">← 常見情境</a>
      <h1>${escapeHtml(s.title)}</h1>
      <p class="sub">${escapeHtml(s.description)}</p>
      <section class="situation-card">
        <h2>為什麼難開口</h2>
        <p>${escapeHtml(s.why)}</p>
      </section>
      <section class="situation-card">
        <h2>對方可能在想什麼</h2>
        <p>${escapeHtml(s.them)}</p>
        <p>${escapeHtml(s.tip)}</p>
      </section>
      <section class="situation-card">
        <h2>三種開場說法</h2>
        <p class="hint">挑一句最像你會說的，＿＿的地方換成你的實際狀況。</p>
        <ol class="say-list">${s.openers.map((o) => `<li>「${escapeHtml(o)}」</li>`).join('')}</ol>
      </section>
      <section class="situation-card situation-cta">
        <h2>說出口之前，先練一次</h2>
        <p class="hint">AI 會扮演對方陪你練，練完給你具體的回饋。你在練習裡寫的字只即時轉給 AI，伺服器不保存。</p>
        <a class="btn primary block" id="practice-link" href="${attr(practiceHref(s))}">用這題開始練</a>
      </section>
      ${NOTE}
      <nav class="situation-more" aria-label="其他情境">
        <h2>其他難開口的對話</h2>
      ${groupLinks(SITUATIONS, s)}
        <p><a class="back" href="/situations/">看全部常見情境</a></p>
      </nav>
    </main>
    ${FOOTER}
  </div>
</body>
</html>
`;
}

export function indexPage() {
  const description = '跟部屬談績效、跟主管談加薪、跟爸媽說要搬出去、過年被問結婚……每一題都有對方可能在想什麼、三種開場說法，還可以找 AI 扮演對方先練一次。';
  return `${head({ title: '常見的難開口對話', description, path: INDEX_PATH })}
<body>
  <div class="app">
    <main id="guide" class="situation-page">
      <a class="back" href="/">← ${BRAND.name}</a>
      <h1>常見的難開口對話</h1>
      <p class="sub">挑一題，看看對方可能在想什麼、第一句可以怎麼說，再找 AI 扮演對方先練一次。</p>
      <nav class="situation-more situation-index" aria-label="常見情境">
      ${groupLinks(SITUATIONS)}
      </nav>
      ${NOTE}
      <a class="btn ghost block" href="/">沒有找到你的情況？自己描述一個來練</a>
    </main>
    ${FOOTER}
  </div>
</body>
</html>
`;
}

export function sitemap() {
  const paths = ['/', '/companions', INDEX_PATH, ...SITUATIONS.map(pagePath)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `  <url><loc>${ORIGIN}${p}</loc></url>`).join('\n')}
</urlset>
`;
}

export function robots() {
  return `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${ORIGIN}/sitemap.xml
`;
}

// { 'public/ 底下的路徑': 內容 }
export function buildSituationFiles() {
  return {
    'situations/index.html': indexPage(),
    ...Object.fromEntries(SITUATIONS.map((s) => [`situations/${s.slug}.html`, situationPage(s)])),
    'sitemap.xml': sitemap(),
    'robots.txt': robots(),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../public/', import.meta.url);
  for (const [path, content] of Object.entries(buildSituationFiles())) {
    const file = fileURLToPath(new URL(path, root));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  console.log(`已產生 ${SITUATIONS.length} 個情境頁、總覽、sitemap.xml、robots.txt`);
}
