// 用手機尺寸的瀏覽器跑一次完整流程並截圖：npm run smoke
// 需要 Playwright（Claude Code 雲端環境已內建）。截圖輸出到 screenshots/（不進 git）。
// 用假的 Claude（scripts/mock-claude.mjs）接上真正的後端程式，不會連到網路。
const assert = require('node:assert/strict');
const { mkdirSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const OUT = join(__dirname, '..', 'screenshots');
const PORT = 5174;

(async () => {
  const { startServer } = await import('./serve.mjs');
  const { handlePractice } = await import('../server/coach.js');
  const { createMockClient, MOCK_FEEDBACK, MOCK_BRIEF, MOCK_HINTS } = await import('./mock-claude.mjs');
  const { focusFromFeedback } = await import('../public/src/practice.js');
  // 這次刻意練的那一點：上次的「下次可以試」去掉開頭的「下次」。
  const MOCK_FOCUS = focusFromFeedback({ nextStep: MOCK_FEEDBACK('').next_step });
  const { createMockD1 } = await import('./mock-d1.mjs');
  const CODE = 'smoke-code';
  const env = {};
  const server = await startServer(PORT, {
    practice: (request, action) => handlePractice(request, env, action, { makeClient: () => createMockClient() }),
  });
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        locale: 'zh-TW',
        colorScheme: scheme,
      });
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${PORT}` });
      // 假的本機中文語音：記下念了什麼（headless 瀏覽器沒有語音）
      await ctx.addInitScript(() => {
        window.__spoken = [];
        const voice = { lang: 'zh-TW', localService: true, name: 'mock-tw' };
        window.SpeechSynthesisUtterance = function (text) { this.text = text; };
        // 假的語音辨識：念出 window.__nextSpeech
        window.__nextSpeech = '';
        window.webkitSpeechRecognition = class {
          start() {
            setTimeout(() => {
              this.onresult?.({ results: [[{ transcript: window.__nextSpeech }]] });
              this.onend?.();
            }, 150);
          }
          stop() {}
        };
        window.SpeechRecognition = window.webkitSpeechRecognition;
        Object.defineProperty(window, 'speechSynthesis', { value: {
          getVoices: () => [voice], speak: (u) => window.__spoken.push(u.text), cancel() {}, addEventListener() {},
        } });
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`${scheme}: ${e}`));
      // 故意輸入錯的邀請碼時，瀏覽器會記一筆 401，這是預期的。
      page.on('console', (m) => m.type() === 'error' && !/status of 401/.test(m.text()) && errors.push(`${scheme}: ${m.text()}`));
      const shot = (name, fullPage = false) => page.screenshot({ path: join(OUT, `${scheme}-${name}.png`), fullPage });
      const noOverflow = async (where) => {
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(extra <= 0, `${where} 不應橫向捲動（多出 ${extra}px）`);
      };
      // 讓某個 AI 請求慢 1.5 秒，才拍得到等待中的畫面
      const slowOnce = new Set();
      await page.route('**/api/practice/*', async (route) => {
        const action = new URL(route.request().url()).pathname.split('/').pop();
        if (slowOnce.delete(action)) await new Promise((r) => setTimeout(r, 1500));
        await route.continue();
      });
      const slow = (action) => slowOnce.add(action);
      const say = async (text) => {
        const before = await page.locator('.msg.report').count();
        await page.fill('#pr-say', text);
        await page.locator('#pr-send').tap();
        await page.locator('.msg.report').nth(before).waitFor();
        return page.locator('.msg.report').nth(before).textContent();
      };

      // 只有一個用途：沒有底部選單，也沒有情緒記錄。
      delete env.ANTHROPIC_API_KEY;
      delete env.ACCESS_CODE;
      delete env.DB;
      await page.goto(`http://localhost:${PORT}/`);
      const { BRAND } = await import('../public/src/brand.js');
      assert.equal(await page.title(), BRAND.name);
      assert.equal(await page.locator('nav, .tab, .card').count(), 0, '不應有分頁選單或小夥伴卡片');
      await page.locator('#pr-not-ready').waitFor();
      assert.match(await page.locator('#pr-not-ready').textContent(), /等待設定/);
      assert.match(await page.locator('#pr-privacy').textContent(), /不儲存、也不記錄/);
      await shot('1-not-ready');
      // 隱私先列三個重點，細節收起來（2026-12-05 Adam）
      assert.equal(await page.locator('#pr-privacy li').count(), 3);
      assert.ok(!(await page.locator('#pr-privacy details p').first().isVisible()), '細節預設收起');
      await page.locator('#pr-privacy summary').tap();
      assert.ok(await page.locator('#pr-privacy details p').first().isVisible());
      await page.locator('#pr-privacy').scrollIntoViewIfNeeded();
      await shot('1b-privacy');
      await page.locator('#pr-privacy summary').tap();

      // 沒設 ACCESS_CODE：開放使用，不用輸入邀請碼（Adam 2026-12-03）
      env.ANTHROPIC_API_KEY = 'mock-key';
      await page.reload();
      await page.locator('#pr-enter').waitFor();
      assert.equal(await page.locator('#pr-code').count(), 0, '開放時不顯示邀請碼欄位');
      assert.match(await page.locator('#pr-enter').textContent(), /開始練習/);
      await shot('1b-open');
      await page.locator('#pr-enter').tap();
      await page.locator('#pr-situation').waitFor();
      await noOverflow('開放模式描述頁');

      // 有設 ACCESS_CODE：要邀請碼
      env.ANTHROPIC_API_KEY = 'mock-key';
      env.ACCESS_CODE = CODE;
      env.DB = createMockD1();
      await page.reload();
      await page.fill('#pr-code', 'wrong');
      await page.locator('#pr-enter').tap();
      await page.locator('#pr-notice').waitFor();
      assert.match(await page.locator('#pr-notice').textContent(), /邀請碼不正確/);
      await page.fill('#pr-code', CODE);
      await page.locator('#pr-enter').tap();

      // 點選情境：每個維度點一下；選了跟誰談＋談什麼就能開始，描述選填
      await page.locator('#pr-situation').waitFor();
      assert.equal(await page.locator('.dimension').count(), 7, '組別＋六個維度（含難度）');
      // 步驟導引：每個主要畫面標出現在在哪一步
      assert.equal(await page.locator('#pr-steps [aria-current="step"]').textContent().then((t) => t.includes('搭情境')), true);
      assert.equal(await page.locator('[data-dim="domain"][data-option="work"]').getAttribute('aria-pressed'), 'true', '沒選組別時是職場');
      assert.ok(await page.locator('#pr-brief').isDisabled(), '什麼都沒選、沒寫時不能送出');
      const pick = (dim, option) => page.locator(`[data-dim="${dim}"][data-option="${option}"]`).tap();
      assert.ok(await page.locator('[data-dim="relation"][data-option="other"]').isVisible(), '清單外的對象可以選「其他人」');
      assert.ok(await page.locator('[data-dim="topic"][data-option="move"]').isVisible(), '可以練習提轉調或離開');
      assert.ok(await page.locator('[data-dim="level"][data-option="hard"]').isVisible(), '可以選難度（D-011）');
      assert.ok(await page.locator('[data-dim="topic"][data-option="appearance"]').isVisible(), '可以練被評論外表或打扮（D-017）');
      assert.ok(await page.locator('[data-dim="goal"][data-option="selfcare"]').isVisible(), '可以選「不再期待他改變」');
      assert.ok(await page.locator('[data-dim="companion"][data-option="unknown"]').isVisible(), '看不出他的心情時可以選「我也看不出來」');
      // 選項依「跟誰談」換說法：跟主管談時是「他同意我的提議」；換成部屬，提轉調消失
      await pick('relation', 'boss');
      assert.ok(await page.locator('[data-dim="goal"][data-option="accept"]').textContent().then((t) => t.includes('他同意我的提議')));
      await pick('topic', 'move');
      await pick('relation', 'report');
      assert.equal(await page.locator('[data-dim="topic"][data-option="move"]').count(), 0, '跟部屬談時沒有「我想提轉調或離開」');
      assert.equal(await page.locator('[data-dim="topic"][aria-pressed="true"]').count(), 0, '換關係後拿掉對不上的點選');
      assert.ok(await page.locator('#pr-brief').isDisabled(), '只選跟誰談還不夠');
      await pick('topic', 'delivery');
      assert.ok(!(await page.locator('#pr-brief').isDisabled()), '跟誰談＋談什麼就能開始');
      await pick('work', 'tech');
      await pick('work', 'tech');
      assert.equal(await page.locator('[data-dim="work"][aria-pressed="true"]').count(), 0, '再點一次取消');
      // 全部重選：清掉所有點選，按鈕消失；再選回來
      await page.locator('#pr-dims-clear').tap();
      assert.equal(await page.locator('.dimension:not(.domain-switch) [aria-pressed="true"]').count(), 0, '全部重選後沒有選項');
      assert.equal(await page.locator('#pr-dims-clear').count(), 0, '沒有選項時不顯示重選');
      assert.ok(await page.locator('#pr-brief').isDisabled());
      // 還不能按時說清楚要先做什麼；另外兩種練法放在有標題的區塊（同事試用：第一次看會疑惑）
      assert.match(await page.locator('#pr-ready-hint').textContent(), /這個按鈕就能按/);
      assert.match(await page.locator('#pr-alt-title').textContent(), /換個方式練/);
      assert.equal(await page.locator('.alt-entries .drill-entry').count(), 2);
      await page.locator('#pr-alt-title').scrollIntoViewIfNeeded();
      await shot('2b-describe-bottom');
      // 生活組（D-002）：選項換成家人、伴侶、孩子……，不問工作類型，沒有快速題
      await pick('domain', 'life');
      assert.equal(await page.locator('.dimension').count(), 6, '生活組不問工作類型');
      assert.equal(await page.locator('[data-dim="relation"][data-option="boss"]').count(), 0);
      await pick('relation', 'child');
      assert.ok(await page.locator('[data-dim="topic"][data-option="teen"]').isVisible(), '可以練跟孩子談手機、功課');
      assert.equal(await page.locator('[data-dim="topic"][data-option="confess"]').count(), 0, '跟孩子談沒有表白');
      await pick('relation', 'partner');
      await pick('topic', 'confess');
      assert.equal(await page.locator('#pr-drill-entry').count(), 0, '生活組沒有主管快速題');
      assert.ok(!(await page.locator('#pr-brief').isDisabled()));
      assert.ok(await page.locator('#pr-ready-hint.next-hint').isVisible(), '可以開始時，告訴他下一步按哪裡');
      await shot('2a-describe-life', true);
      await noOverflow('生活組描述頁');
      await pick('domain', 'life');
      assert.equal(await page.locator('[data-dim="domain"][data-option="life"]').getAttribute('aria-pressed'), 'true', '組別再點一次不會取消');
      await pick('domain', 'work');
      assert.equal(await page.locator('[data-dim="relation"][aria-pressed="true"]').count(), 0, '換回職場拿掉生活的對象');
      assert.ok(await page.locator('#pr-drill-entry').isVisible());
      await pick('relation', 'report');
      await pick('topic', 'delivery');
      await pick('work', 'sales');
      await pick('companion', 'anxiety');
      await pick('goal', 'agreement');
      // 不知道補充什麼：AI 依點選寫三個例子，點一個放進框裡
      await page.locator('#pr-hints').tap();
      await page.locator('#pr-hints-list').waitFor();
      assert.equal(await page.locator('#pr-hints-list .opener').count(), 3, '三個例子');
      await shot('2c-hints');
      await noOverflow('補充細節的例子');
      await page.locator('#pr-hints-list .opener').first().tap();
      assert.equal(await page.inputValue('#pr-situation'), MOCK_HINTS[0], '點了放進補充細節');
      await pick('goal', 'agreement');
      assert.equal(await page.locator('#pr-hints-list').count(), 0, '點選變了，例子要重想');
      await pick('goal', 'agreement');
      await page.fill('#pr-situation', '他負責的報表已經晚了一週，每次問都說快好了。');
      await shot('2-describe', true);
      await noOverflow('描述頁');

      // 描述裡有違法意圖：不生成，給提醒
      await page.fill('#pr-situation', '想讓他自己辭職，這樣不用付資遣費');
      await page.locator('#pr-brief').tap();
      await page.locator('#pr-notice.unlawful').waitFor();
      assert.match(await page.locator('#pr-notice').textContent(), /人資或法務/);

      // 現場生成狀況卡（點選的情境一起送出）；等待時有進度條與依序換的說明
      await page.fill('#pr-situation', '他負責的報表已經晚了一週，每次問都說快好了。客戶下週五要看。');
      slow('brief');
      await page.locator('#pr-brief').tap();
      await page.locator('#pr-progress[data-progress="brief"]').waitFor();
      await page.waitForTimeout(500);
      await shot('2b-brief-progress');
      await page.locator('#pr-brief-card').waitFor();
      assert.match(await page.locator('#pr-brief-title').textContent(), /進度延遲/);
      assert.match(await page.locator('#pr-steps [aria-current="step"]').textContent(), /讀懂狀況/);
      assert.match(await page.locator('#pr-next-hint').textContent(), /開始對練/, '狀況卡告訴他下一步');
      for (const id of ['person', 'state', 'blindSpot']) {
        assert.ok(await page.locator(`[data-brief="${id}"]`).isVisible(), `狀況卡缺少 ${id}`);
      }
      assert.match(await page.locator('[data-brief="state"] .who-chip').textContent(), /他的小旋（焦慮）/);
      await shot('3-brief');
      await noOverflow('狀況卡');
      // 從狀況卡回去改選項，點選還在
      await page.locator('#pr-back-describe').tap();
      assert.equal(await page.locator('[data-dim="relation"][data-option="report"]').getAttribute('aria-pressed'), 'true', '回去改時點選還在');
      await page.locator('#pr-brief').tap();
      await page.locator('#pr-brief-card').waitFor();

      // 對練：語氣不同，部屬反應不同
      await page.locator('#pr-start').tap();
      assert.match(await page.locator('#pr-opening .msg-act').textContent(), /抱著筆電/, '開場的動作用小字');
      assert.match(await page.locator('#pr-opening p').textContent(), /^主管，是要談報表的事嗎？$/, '他的開場是靠左的泡泡');
      assert.match(await page.locator('#pr-opening .msg-who').textContent(), /他/);
      assert.equal(await page.locator('#pr-focus').count(), 0, '第一次練沒有刻意練的重點');
      assert.match(await page.locator('#pr-chat-hint').textContent(), /結束對練，看回饋/, '對練一開始就說怎麼結束');

      // 第一句可以點選開場說法，放進輸入框再改；說了第一句之後就不再出現
      assert.equal(await page.locator('#pr-openers .opener').count(), 3, '三種開場說法');
      await shot('4c-openers');
      await noOverflow('開場說法');
      assert.equal(await page.locator('[data-scene="chat"]').count(), 1, '還沒開口時有對練插畫');
      // 複選：照點的順序接起來，再點一次拿掉
      await page.locator('#pr-openers .opener').nth(2).tap();
      await page.locator('#pr-openers .opener').nth(0).tap();
      assert.equal(await page.inputValue('#pr-say'), MOCK_BRIEF.openers[2] + MOCK_BRIEF.openers[0], '依點選順序組合');
      assert.equal(await page.locator('#pr-openers .opener').nth(0).locator('.order').textContent(), '2');
      await shot('4d-openers-multi');
      await page.locator('#pr-openers .opener').nth(2).tap();
      assert.equal(await page.inputValue('#pr-say'), MOCK_BRIEF.openers[0], '再點一次就拿掉');
      assert.equal(await page.locator('#pr-openers .opener').nth(0).locator('.order').textContent(), '1');
      assert.ok(!(await page.locator('#pr-send').isDisabled()), '點了說法就能送出');
      await page.fill('#pr-say', '');

      // 用說的（先讓我看）：說完放進輸入框不送出，可以重說
      assert.equal(await page.locator('[data-act="mic-mode"][data-mode="review"]').getAttribute('aria-pressed'), 'true', '預設先讓我看');
      await page.evaluate(() => { window.__nextSpeech = '我們來談談禁度'; });
      // 第一次用說的：先問要不要念出他的回覆（D-006），答完就開始聽
      await page.locator('#pr-mic').tap();
      await page.locator('#pr-voice-ask').waitFor();
      await shot('4g-voice-ask');
      await noOverflow('第一次用說的');
      await page.locator('#pr-voice-no').tap();
      await page.locator('#pr-mic-redo').waitFor();
      assert.equal(await page.inputValue('#pr-say'), '我們來談談禁度', '說的話放進輸入框');
      assert.equal(await page.locator('#pr-chat .msg:not(.opening)').count(), 0, '先讓我看：不會自動送出');
      await page.evaluate(() => { window.__nextSpeech = '我們來談談進度'; });
      await page.locator('#pr-mic-redo').tap();
      await page.waitForFunction(() => document.querySelector('#pr-say').value === '我們來談談進度');
      await shot('4f-mic-review');
      await noOverflow('用說的');
      await page.fill('#pr-say', '');
      // 用說的（自動送出）：說完就送；聽錯了用「收回這句」
      await page.locator('[data-act="mic-mode"][data-mode="auto"]').tap();
      slow('turn');
      await page.evaluate(() => { window.__nextSpeech = '我們來談談禁度'; });
      await page.locator('#pr-mic').tap();
      await page.locator('#pr-unsend').waitFor();
      assert.equal(await page.locator('.msg.manager').count(), 1, '自動送出');
      await page.locator('#pr-unsend').tap();
      assert.equal(await page.inputValue('#pr-say'), '我們來談談禁度', '收回後放回輸入框可以改');
      await page.waitForTimeout(1700);
      assert.equal(await page.locator('#pr-chat .msg:not(.opening)').count(), 0);
      // 切到別的 App（頁面隱藏）時關掉麥克風
      await page.evaluate(() => { const P = window.webkitSpeechRecognition.prototype; P.__start = P.start; P.start = function () {}; });
      await page.locator('#pr-mic').tap();
      assert.equal(await page.locator('#pr-mic').getAttribute('aria-pressed'), 'true');
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.visibilityState;
      });
      assert.equal(await page.locator('#pr-mic').getAttribute('aria-pressed'), 'false', '頁面隱藏時停止收音');
      await page.evaluate(() => { const P = window.webkitSpeechRecognition.prototype; P.start = P.__start; });
      await page.locator('[data-act="mic-mode"][data-mode="review"]').tap();
      await page.fill('#pr-say', '');

      // 打錯字送出：他還沒回之前可以收回，這句不算，放回輸入框
      slow('turn');
      await page.fill('#pr-say', '我們來談談禁度');
      await page.locator('#pr-send').tap();
      await page.locator('#pr-unsend').waitFor();
      await shot('4e-unsend');
      await page.locator('#pr-unsend').tap();
      assert.equal(await page.inputValue('#pr-say'), '我們來談談禁度', '收回的句子放回輸入框');
      assert.equal(await page.locator('#pr-chat .msg:not(.opening)').count(), 0, '收回的那句不留在對話裡');
      assert.match(await page.locator('#pr-turns').textContent(), /已說 0／12 句/, '收回不算回合');
      await page.waitForTimeout(1700);
      assert.equal(await page.locator('#pr-chat .msg:not(.opening)').count(), 0, '原本的回覆到了也不會出現');
      await page.fill('#pr-say', '');

      // 對練中可以展開狀況卡，不用離開對話；重畫後仍保持展開
      const peekOpen = () => page.locator('#pr-brief-peek').evaluate((el) => el.open);
      assert.equal(await peekOpen(), false, '一開始是收合的');
      assert.ok(!(await page.locator('#pr-brief-card').isVisible()));
      await page.locator('#pr-brief-peek summary').tap();
      assert.ok(await page.locator('#pr-brief-card').isVisible());
      assert.ok((await page.locator('#pr-brief-card').textContent()).includes(MOCK_BRIEF.person.slice(0, 12)));
      assert.equal(await page.locator('#pr-brief-card').count(), 1, '對練畫面只有一份狀況卡');
      await shot('4b-brief-peek');
      await noOverflow('對練中的狀況卡');
      // 念出他的回覆（D-006）：剛才選了不用；打開時先念一次（去掉括號裡的動作），之後只念用說的那句之後的回覆
      assert.equal(await page.locator('#pr-voice').getAttribute('aria-checked'), 'false', '剛才選了不用');
      await page.locator('[data-act="replay"][data-index="-1"]').tap();
      assert.equal(await page.evaluate(() => window.__spoken.length), 1, '開場可以再聽一次');
      await page.locator('#pr-voice').tap();
      assert.equal(await page.locator('#pr-voice').getAttribute('aria-checked'), 'true');
      assert.equal(await page.evaluate(() => window.__spoken.length), 2, '打開時念他的開場');
      assert.ok(!(await page.evaluate(() => window.__spoken[1])).includes('（'), '不念括號裡的動作');
      await page.evaluate(() => { window.__nextSpeech = '你到底為什麼又晚了！'; });
      await page.locator('#pr-mic').tap();
      await page.locator('#pr-mic-redo').waitFor();
      await page.locator('#pr-send').tap();
      await page.locator('.msg.report').nth(1).waitFor();
      assert.match(await page.locator('.msg.report').nth(1).textContent(), /怪我/, '被逼急時應該防衛');
      assert.match(await page.evaluate(() => window.__spoken.at(-1)), /怪我/, '用說的那句，他的回覆有念出來');
      await shot('4h-his-bubble');
      assert.equal(await page.locator('#pr-openers').count(), 0, '說了第一句後不再提供開場說法');
      assert.equal(await peekOpen(), true, '送出一句、他回覆之後仍是展開的');
      await page.locator('#pr-brief-peek summary').tap();
      assert.equal(await peekOpen(), false);
      const spokenBefore = await page.evaluate(() => window.__spoken.length);
      assert.match(await say('我想聽聽你覺得卡在哪裡，這陣子辛苦了。'), /放鬆/, '被理解時應該軟化');
      assert.equal(await page.evaluate(() => window.__spoken.length), spokenBefore, '打字送出的那句不念');
      await page.locator('.msg.report').nth(2).locator('.replay').tap();
      assert.match(await page.evaluate(() => window.__spoken.at(-1)), /卡在規格/, '每句都可以再聽一次');
      await page.locator('#pr-voice').tap();
      assert.match(await page.locator('#pr-turns').textContent(), /已說 2／12 句/);

      // 這句重練：原句放回輸入框、畫面保留並劃線、他不記得，重練掉的那句也算回合
      await page.locator('#pr-retract').tap();
      assert.equal(await page.inputValue('#pr-say'), '我想聽聽你覺得卡在哪裡，這陣子辛苦了。');
      assert.equal(await page.locator('.msg.retracted').count(), 2);
      assert.equal(await page.locator('#pr-retract').count(), 0, '重練後要先說新的一句');
      assert.match(await say('謝謝你願意說，我想聽聽你覺得卡在哪裡。'), /放鬆/);
      assert.match(await page.locator('#pr-turns').textContent(), /已說 3／12 句/);
      await page.screenshot({ path: join(OUT, `${scheme}-4a-redo.png`), fullPage: true });

      // 違法的做法：不協助，這句不算進對話
      await page.fill('#pr-say', '不然我就扣他薪水');
      await page.locator('#pr-send').tap();
      await page.locator('#pr-notice.unlawful').waitFor();
      assert.equal(await page.locator('.msg.manager').count(), 3);
      await shot('4-chat');
      await page.fill('#pr-say', '');

      // 回饋（結束前把狀況卡展開，確認下一次對練會回到收合）
      await page.locator('#pr-brief-peek summary').tap();
      assert.equal(await page.locator('#pr-brief-peek').evaluate((el) => el.open), true);
      await page.locator('#pr-finish').tap();
      await page.locator('#pr-fb-feelings').waitFor();
      for (const id of ['#pr-fb-feelings', '#pr-fb-strengths', '#pr-fb-adjust', '#pr-fb-rewrite', '#pr-fb-next']) {
        assert.ok(await page.locator(id).isVisible(), `回饋缺少 ${id}`);
      }
      assert.equal(await page.locator('#pr-fb-strengths li').count(), 2);
      assert.match(await page.locator('#pr-fb-rewrite').textContent(), /你到底為什麼又晚了/);
      // 「你說的」一定是真的說過的話（後端用逐字稿把關）
      assert.equal(await page.locator('#pr-fb-rewrite .quote.before').count(), 1);
      assert.match(await page.locator('#pr-fb-rewrite .quote.before').textContent(), /你到底為什麼又晚了/);
      assert.match(await page.locator('#pr-fb-companion').textContent(), /你的小焰（生氣）/);
      assert.match(await page.locator('#pr-steps [aria-current="step"]').textContent(), /看回饋/);
      // 檢查清單：做到幾項，做到的引用說過的話；第一次練沒有「上次」
      assert.match(await page.locator('#pr-fb-checks h2').textContent(), /這次做到 1／5 項/);
      assert.match(await page.locator('[data-check="ask"]').textContent(), /「我想聽聽你覺得卡在哪裡」/);
      assert.equal(await page.locator('#pr-checks-prev').count(), 0);
      assert.match(await page.locator('#pr-next-steps').textContent(), /接下來可以/, '回饋頁說清楚練完了、接下來做什麼');
      await noOverflow('回饋頁');
      await shot('5-feedback', true);

      // 帶進真實對話的小抄：三句話，可以複製
      await page.locator('#pr-fb-carry').waitFor();
      assert.equal(await page.locator('#pr-fb-carry [data-carry]').count(), 3);
      assert.match(await page.locator('#pr-fb-carry [data-carry]').first().textContent(), /晚了兩天/);
      await page.locator('#pr-fb-carry').scrollIntoViewIfNeeded();
      await shot('5b-carry');
      await noOverflow('小抄');
      await page.locator('#pr-fb-carry [data-act="copy-carry"]').tap();
      await page.waitForFunction(() => /已複製|已選取/.test(document.querySelector('#pr-fb-carry [data-act="copy-carry"]').textContent));
      // 小抄存成圖片：能分享檔案就交給 navigator.share；不行就下載 PNG。都在瀏覽器裡畫，不呼叫 API。
      assert.match(await page.locator('#pr-fb-carry .carry-note').textContent(), /分享前看一眼/);
      const apiBefore = env.DB ? [...env.DB.counts.keys()].length : 0;
      await page.evaluate(() => {
        window.__shared = [];
        navigator.canShare = (data) => Boolean(data?.files?.length);
        navigator.share = async (data) => { window.__shared.push(data.files.map((f) => [f.name, f.type, f.size])); };
      });
      await page.locator('#pr-fb-carry [data-act="save-carry"]').tap();
      await page.waitForFunction(() => window.__shared.length === 1);
      const [[sharedName, sharedType, sharedSize]] = await page.evaluate(() => window.__shared[0]);
      assert.equal(sharedName, 'emo-carry.png');
      assert.equal(sharedType, 'image/png');
      assert.ok(sharedSize > 1000, '分享的圖片不應是空的');
      assert.equal(await page.locator('#pr-fb-carry [data-act="save-carry"]').textContent(), '已分享');
      await page.evaluate(() => { navigator.canShare = undefined; navigator.share = undefined; });
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('#pr-fb-carry [data-act="save-carry"]').tap(),
      ]);
      assert.equal(download.suggestedFilename(), 'emo-carry.png');
      const pngPath = join(OUT, `${scheme}-5c-carry-image.png`);
      await download.saveAs(pngPath);
      const png = require('node:fs').readFileSync(pngPath);
      assert.equal(png.subarray(1, 4).toString(), 'PNG');
      assert.equal(png.readUInt32BE(16), 1080, '圖片寬 1080px');
      assert.equal(env.DB ? [...env.DB.counts.keys()].length : 0, apiBefore, '存成圖片不送任何計數');

      assert.match(await page.locator('#pr-sales a').getAttribute('href'), /^mailto:sales@aixmoment\.com\?subject=/, '職場組回饋頁有商業合作');
      // 匿名貢獻給題庫：先看改寫版，確認後才存
      await page.locator('#pr-contribute-preview').tap();
      await page.locator('#pr-contribute-text').waitFor();
      await page.locator('#pr-contribute-text').scrollIntoViewIfNeeded();
      await shot('5c-contribute');
      assert.equal(env.DB.contributions.length, 0, '預覽時不存');
      await page.locator('#pr-contribute-save').tap();
      await page.locator('#pr-contribute-done').waitFor();
      assert.equal(env.DB.contributions.length, 1);
      assert.ok(!env.DB.contributions[0].scenario.includes('你到底為什麼'), '不存逐字稿');

      // 用同樣的狀況再練一次：帶著上次「下次可以試」的那一點，並用完 12 回合
      await page.locator('#pr-retry').tap();
      assert.equal(await page.locator('#pr-chat .msg:not(.opening)').count(), 0);
      assert.match(await page.locator('.chat-title').textContent(), /進度延遲/);
      await page.locator('#pr-focus').waitFor();
      const focusBody = () => page.locator('#pr-focus').evaluate((el) => el.textContent.slice(el.querySelector('span').textContent.length).trim());
      assert.equal(await focusBody(), MOCK_FOCUS, '對練畫面列出這次刻意練的那一點');
      assert.ok(!(await focusBody()).startsWith('下次'), '「這次刻意練」的內文不以「下次」開頭');
      assert.equal(await page.locator('#pr-brief-peek').evaluate((el) => el.open), false, '再練一次時狀況卡回到收合');
      await shot('6-focus-chat');
      await noOverflow('刻意練的重點');
      for (let i = 1; i <= 11; i++) await say(`第 ${i} 句，我們來談談進度`);
      // 第 12 句：他回完就自動開始分析，不用按「結束對練」；等待時有會動的進度條
      slow('feedback');
      await page.fill('#pr-say', '第 12 句，我們來談談進度');
      await page.locator('#pr-send').tap();
      await page.locator('#pr-progress[data-progress="feedback"]').waitFor();
      assert.equal(await page.locator('#pr-say').count(), 0, '12 回合後不能再輸入');
      assert.equal(await page.locator('#pr-finish').count(), 0, '分析中不再顯示「結束對練」');
      assert.ok(await page.locator('#pr-progress .progress-bar span').evaluate((el) => getComputedStyle(el).animationName.includes('progress-fill')), '進度條會動');
      await page.waitForTimeout(500);
      await shot('6a-auto-feedback');
      await page.locator('#pr-fb-feelings').waitFor();
      await page.locator('#pr-fb-focus').waitFor();
      assert.match(await page.locator('#pr-checks-prev').textContent(), /上次做到 1 項/, '再練一次時對照上次');
      // 引用的是這次真的說過的話（後端用逐字稿把關）
      assert.match(await page.locator('#pr-fb-focus').textContent(), /「第 1 句，我們來談談進度」/);
      assert.doesNotMatch(await page.locator('#pr-fb-focus').textContent(), /我想聽聽你覺得卡在哪裡/);
      assert.ok((await page.locator('#pr-fb-focus .hint').textContent()).includes(MOCK_FOCUS));
      assert.ok(await page.locator('#pr-fb-focus').evaluate((el) => {
        const carry = document.querySelector('#pr-fb-carry');
        return Boolean(carry && (el.compareDocumentPosition(carry) & Node.DOCUMENT_POSITION_FOLLOWING));
      }), '刻意練的區塊排在小抄之前');
      await page.locator('#pr-fb-focus').scrollIntoViewIfNeeded();
      await shot('6b-focus-feedback');
      await noOverflow('刻意練的回饋');

      // 練另一件事：回到空白描述，點選也清空
      await page.locator('[data-act="new"]').tap();
      assert.equal(await page.inputValue('#pr-situation'), '');
      assert.equal(await page.locator('.dimension:not(.domain-switch) [aria-pressed="true"]').count(), 0);

      // 快速題：一句話、看解析、可以轉成完整對練
      await page.locator('#pr-drill-entry').tap();
      await page.locator('#pr-drill-line').waitFor();
      assert.ok(await page.locator('#pr-drill-send').isDisabled());
      await page.fill('#pr-drill-answer', '我知道這有點突然，我們先看看要怎麼分工。');
      await page.locator('#pr-drill-send').tap();
      await page.locator('#pr-drill-better').waitFor();
      assert.match(await page.locator('#pr-drill-need .who-chip').textContent(), /他的/);
      await shot('6-drill', true);
      await noOverflow('快速題');
      const drillLine = await page.locator('#pr-drill-line').textContent();
      await page.locator('#pr-drill-full').tap();
      assert.ok((await page.inputValue('#pr-situation')).includes(drillLine), '轉成完整對練時應帶著這題的情境');
      assert.equal(await page.locator('[data-dim="relation"][data-option="report"]').getAttribute('aria-pressed'), 'true');
      await page.locator('#pr-drill-entry').tap();
      await page.locator('#pr-drill-next').waitFor({ state: 'detached' }).catch(() => {});
      await page.locator('[data-act="home"]').tap();
      await page.locator('[data-act="new"]').count();
      await page.fill('#pr-situation', '');

      // 找到自己的路：點選小夥伴與在意的事 → 整理四條路（不排名）→ 帶著一條路去練
      await page.locator('#pr-path-entry').tap();
      await page.locator('#pr-path-companions').waitFor();
      assert.ok(await page.locator('#pr-path-make').isDisabled(), '什麼都沒選、沒寫時不能整理');
      const pathPick = (kind, id) => page.locator(`[data-act="path-${kind}"][data-id="${id}"]`).tap();
      await pathPick('companion', 'anger');
      await pathPick('companion', 'tired');
      for (const v of ['respect', 'growth', 'time', 'fairness']) await pathPick('value', v);
      assert.equal(await page.locator('#pr-path-values [aria-pressed="true"]').count(), 3, '在意的事最多 3 個');
      await page.fill('#pr-path-note', '主管每次開會都當眾否定我的提案，私下談過三次都一樣。');
      await shot('10-path', true);
      await noOverflow('找到自己的路');
      slow('path');
      await page.locator('#pr-path-make').tap();
      await page.locator('#pr-progress[data-progress="path"]').waitFor();
      await page.locator('#pr-path-roads').waitFor();
      assert.equal(await page.locator('#pr-path-roads .road').count(), 4, '四條路都出現');
      assert.deepEqual(await page.locator('#pr-path-roads .road').evaluateAll((els) => els.map((e) => e.dataset.road)), ['stay', 'adjust', 'transfer', 'outside']);
      assert.doesNotMatch(await page.locator('main').textContent(), /你應該|最適合你/, '不排名、不推薦');
      await shot('10b-path-result', true);
      await noOverflow('我的路');
      await page.locator('[data-road="transfer"] [data-act="path-practice"]').tap();
      await page.locator('#pr-situation').waitFor();
      assert.equal(await page.locator('[data-dim="topic"][data-option="move"]').getAttribute('aria-pressed'), 'true', '帶著「提轉調或離開」去練');
      assert.equal(await page.locator('[data-dim="relation"][data-option="boss"]').getAttribute('aria-pressed'), 'true');
      await page.locator('#pr-dims-clear').tap();

      // 危機訊號：停止，提供 1925
      await page.fill('#pr-situation', '老實說我最近也撐不下去，不想活了');
      await page.locator('#pr-brief').tap();
      await page.locator('#pr-crisis').waitFor();
      assert.match(await page.locator('#pr-crisis').textContent(), /1925/);
      assert.equal(await page.locator('#pr-crisis a[href="tel:1925"]').count(), 1);
      await shot('7-crisis');

      // 重新整理：已存的邀請碼自動通過，直接回到描述頁；過去的練習仍在
      await page.reload();
      await page.locator('#pr-situation').waitFor();
      await page.locator('[data-act="records"]').tap();
      assert.equal(await page.locator('.record:not(.path-record)').count(), 2, '應有 2 筆練習紀錄');
      assert.equal(await page.locator('.path-record').count(), 1, '整理過的路也在紀錄裡');
      assert.ok(await page.locator('.record .carry').first().isVisible(), '小抄在展開回饋之前就看得到');
      assert.equal(await page.locator('.record details .carry').count(), 0, '同一張小抄不重複出現');
      await page.locator('.record details summary').first().tap();
      await shot('8-records');
      await noOverflow('練習紀錄');
      const stored = await page.evaluate(() => localStorage.getItem('emo.practice.v2'));
      // 回饋本身會引用原話（例如 focusCheck），但逐字稿不存：沒被回饋引用的句子不應出現
      assert.ok(!stored.includes('這陣子辛苦了') && !stored.includes('第 12 句') && !stored.includes('"messages"'), '不應存逐字稿');
      const storedLines = Array.from({ length: 12 }, (_, i) => `第 ${i + 1} 句，`).filter((t) => stored.includes(t));
      assert.ok(storedLines.length <= 1, `第二次對練的 12 句裡，最多只有被引用的那句出現在紀錄裡（實際 ${storedLines.length} 句）`);

      // 沒有小抄的舊紀錄照常顯示
      await page.evaluate(() => {
        const records = JSON.parse(localStorage.getItem('emo.practice.v2'));
        const { carry, ...oldFeedback } = records[0].feedback;
        records.push({ ...records[0], id: 'old-no-carry', at: '2026-01-01T00:00:00.000Z', title: '沒有小抄的舊紀錄', feedback: oldFeedback });
        localStorage.setItem('emo.practice.v2', JSON.stringify(records));
      });
      await page.locator('[data-act="home"]').tap();
      await page.locator('[data-act="records"]').tap();
      assert.equal(await page.locator('.record:not(.path-record)').count(), 3);
      const oldRecord = page.locator('.record').filter({ hasText: '沒有小抄的舊紀錄' });
      assert.equal(await oldRecord.locator('.carry').count(), 0);
      await oldRecord.locator('details summary').tap();
      assert.ok(await oldRecord.locator('[data-act="retry-record"]').isVisible());

      // 涉及去留的紀錄：「先跟人資確認」的提醒不收在「看回饋」裡，而且排在「開場可以說」之前
      await page.evaluate(() => {
        const records = JSON.parse(localStorage.getItem('emo.practice.v2'));
        const feedback = { ...records[0].feedback, riskNote: '「如果再這樣就不用來了」可能被理解成要他離職，實際談之前先跟人資確認程序。' };
        records.push({ ...records[0], id: 'risk-record', at: '2026-01-02T00:00:00.000Z', title: '有風險提醒的紀錄', feedback });
        localStorage.setItem('emo.practice.v2', JSON.stringify(records));
      });
      await page.locator('[data-act="home"]').tap();
      await page.locator('[data-act="records"]').tap();
      const riskRecord = page.locator('.record').filter({ hasText: '有風險提醒的紀錄' });
      assert.equal(await riskRecord.locator('details').evaluate((el) => el.open), false);
      assert.ok(await riskRecord.locator('.fb.risk').isVisible(), '不展開回饋也看得到風險提醒');
      assert.equal(await riskRecord.locator('.fb.risk').count(), 1, '風險提醒不重複出現');
      assert.ok(await riskRecord.locator('.fb.risk').evaluate((el) => {
        const carry = el.parentElement.querySelector('.carry');
        return Boolean(carry && (el.compareDocumentPosition(carry) & Node.DOCUMENT_POSITION_FOLLOWING));
      }), '風險提醒排在小抄之前');
      await riskRecord.scrollIntoViewIfNeeded();
      await shot('8b-record-risk');

      // 從紀錄再練一次：不用重新生成狀況卡，也帶著那次的「下次可以試」
      await page.locator('[data-act="retry-record"]').first().tap();
      await page.locator('#pr-say').waitFor();
      assert.match(await page.locator('.chat-title').textContent(), /進度延遲/);
      assert.equal(await focusBody(), MOCK_FOCUS);

      // 從紀錄再練、但要先輸入邀請碼：輸入後一樣帶著那一點
      await page.evaluate(() => localStorage.removeItem('emo.practice.code.v1'));
      await page.reload();
      await page.locator('#pr-code').waitFor();
      await page.locator('[data-act="records"]').tap();
      await page.locator('[data-act="retry-record"]').first().tap();
      await page.locator('#pr-code').waitFor();
      assert.match(await page.locator('#pr-notice').textContent(), /先輸入邀請碼/);
      await page.fill('#pr-code', CODE);
      await page.locator('#pr-enter').tap();
      await page.locator('#pr-say').waitFor();
      assert.match(await page.locator('.chat-title').textContent(), /進度延遲/);
      assert.equal(await focusBody(), MOCK_FOCUS, '先輸入邀請碼的那條路也保留刻意練的那一點');

      // 情緒小夥伴圖鑑：公開頁面，六位小夥伴，每位都能帶著情境去練
      await page.goto(`http://localhost:${PORT}/companions`);
      await page.locator('.companion').first().waitFor();
      assert.equal(await page.locator('.companion').count(), 6);
      assert.equal(await page.locator('.companion .practice-link').count(), 6);
      await page.locator('[data-resonate="tired"]').tap();
      await page.locator('[data-resonate="tired"]:disabled').waitFor();
      await page.waitForFunction(() => true);
      await new Promise((r) => setTimeout(r, 300));
      assert.ok([...env.DB.counts.keys()].some((k) => k.endsWith('|resonate|tired')), '「說中我了」應被記下');
      // 走到哪一步、停多久（D-015）：只記步驟與分級
      const keys = [...env.DB.counts.keys()];
      for (const step of ['describe', 'brief', 'chat', 'chat3', 'feedback']) {
        assert.ok(keys.some((k) => k.endsWith(`|step|${step}`)), `應記下到了 ${step}`);
      }
      assert.ok(keys.some((k) => /\|dwell\|describe_(lt1|1to3|3to10|gt10)$/.test(k)), '應記下描述頁停多久');
      await shot('9-companions');
      await noOverflow('圖鑑頁');
      await page.locator('#anger .practice-link').tap();
      await page.locator('#pr-situation').waitFor();
      assert.match(await page.inputValue('#pr-situation'), /當眾反駁我的安排/, '應帶著小焰的情境進到描述頁');
      assert.equal(await page.locator('[data-dim="companion"][data-option="anger"]').getAttribute('aria-pressed'), 'true', '應預選小焰');
      assert.equal(new URL(page.url()).search, '', '網址不應留著描述內容');
      await page.locator('#pr-guide').waitFor();

      // 常見情境頁（/situations/）：靜態頁可被搜尋，「用這題開始練」帶好生活組的點選與描述
      const xml = await page.request.get(`http://localhost:${PORT}/sitemap.xml`);
      assert.match(xml.headers()['content-type'], /xml/);
      assert.match(await xml.text(), /<loc>https:\/\/emo\.aixmoment\.com\/situations\/move-out<\/loc>/);
      await page.goto(`http://localhost:${PORT}/`);
      await page.locator('.made-by a[href="situations/"]').tap();
      await page.locator('.situation-links a').first().waitFor();
      assert.equal(await page.locator('.situation-links a').count(), 14);
      await noOverflow('常見情境總覽');
      await shot('10a-situations', true);
      await page.locator('a[href="/situations/move-out"]').tap();
      await page.locator('#practice-link').waitFor();
      assert.match(await page.title(), /跟爸媽說要搬出去住｜/);
      assert.equal(await page.locator('.say-list li').count(), 3);
      await noOverflow('情境頁');
      await shot('10b-situation', true);
      await page.locator('#practice-link').tap();
      await page.locator('#pr-situation').waitFor();
      assert.match(await page.inputValue('#pr-situation'), /搬出去自己住/, '應帶著情境頁的描述進到描述頁');
      for (const [dim, option] of [['domain', 'life'], ['relation', 'parent'], ['topic', 'choice']]) {
        assert.equal(await page.locator(`[data-dim="${dim}"][data-option="${option}"]`).getAttribute('aria-pressed'), 'true', `應預選 ${dim}=${option}`);
      }
      assert.equal(new URL(page.url()).search, '', '網址不應留著描述內容');
      await shot('10c-situation-describe', true);
      await ctx.close();
    }
    // 平板與電腦：版面放寬、不橫向捲動，插畫在
    env.ANTHROPIC_API_KEY = 'mock-key';
    delete env.ACCESS_CODE;
    for (const [name, viewport] of [['tablet', { width: 820, height: 1180 }], ['desktop', { width: 1366, height: 900 }]]) {
      const page = await browser.newPage({ viewport });
      page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
      await page.goto(`http://localhost:${PORT}/`);
      await page.locator('#pr-enter').click();
      await page.locator('#pr-situation').waitFor();
      assert.equal(await page.locator('[data-scene="describe"]').count(), 1);
      const appWidth = await page.locator('.app').evaluate((el) => el.getBoundingClientRect().width);
      assert.ok(appWidth > 600, `${name} 版面要比手機寬（${appWidth}px）`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} 不應橫向捲動`);
      await page.screenshot({ path: join(OUT, `${name}-describe.png`), fullPage: true });
      await page.locator('[data-dim="relation"][data-option="report"]').click();
      await page.locator('[data-dim="topic"][data-option="delivery"]').click();
      await page.locator('#pr-brief').click();
      await page.locator('#pr-start').click();
      await page.fill('#pr-say', '你到底為什麼又晚了！');
      await page.locator('#pr-send').click();
      await page.locator('.msg.report:not(.opening)').waitFor();
      await page.locator('#pr-finish').click();
      await page.locator('#pr-fb-feelings').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} 回饋頁不應橫向捲動`);
      await page.screenshot({ path: join(OUT, `${name}-feedback.png`), fullPage: true });
      await page.close();
    }
    assert.deepEqual(errors, [], '瀏覽器不應有錯誤');
    console.log(`smoke OK，截圖在 ${OUT}`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
