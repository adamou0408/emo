// 練習的畫面：點選情境（可補充描述）→ 讀懂狀況（AI 現場生成）→ 對練 → 回饋。
// 狀態放在這個模組裡；app.js 只負責儲存空間和事件轉接。

import {
  BRIEF_FIELDS,
  CHECKS,
  MAX_CHARS,
  MAX_SITUATION_CHARS,
  MAX_TURNS,
  charCount,
  checksDone,
} from './practice-data.js';
import { CRISIS_NOTICE, screen, unlawfulNotice } from './practice-safety.js';
import {
  listen, loadMicMode, loadVoiceOn, micAvailable, onVoicesReady, saveMicMode, saveVoiceOn, speak, splitStage, stopSpeaking,
  voiceAsked, voiceAvailable,
} from './voice.js';
import { COMPANIONS, avatarSvg, companionLabel, getCompanion } from './companions.js';
import { MAX_DRILL_ANSWER, drillSituation, getDrill, nextDrill } from './drills.js';
import { DIMENSIONS, cleanDims, domainOf, isDimensionShown, isLife, isScenarioReady, keepShownDims, shownOptions } from './scenario.js';
import { MAX_PATH_NOTE, MAX_PATH_PICKS, VALUES, cleanPathInput, getPath, isPathReady } from './self-path.js';
import { BRAND } from './brand.js';
import { createJourney } from './journey.js';
import { createHuman } from './human.js';
import { illustration } from './illustrations.js';
import { saveCarryImage } from './carry-image.js';
import { escapeHtml } from './html.js';
import {
  addPathRecord,
  addRecord,
  createApi,
  focusFromFeedback,
  loadCode,
  loadPathRecords,
  loadRecords,
  saveCode,
  setupFromRecord,
} from './practice.js';

// 正式網址先確認是真人（human.js，D-014）；預覽與本機不驗證。
const human = createHuman({ exchange: (token) => api.human(token) });
const api = createApi(undefined, human);
const journey = createJourney((kind, key) => { api.journey(kind, key); });
let storage = null;
let view = null;

const ps = {
  step: 'intro', // intro | describe | brief | chat | feedback | records | crisis | drill | path
  status: null, // null（還沒查）| 'loading' | { ready, missing, contribute, codeRequired }
  code: '',
  codeOk: false,
  autoTried: false, // 已存過邀請碼時自動確認一次，不用每次重打
  situation: '',
  dims: {}, // 點選的情境維度，見 scenario.js
  setup: null, // { situation, dims, brief }
  messages: [],
  draft: '',
  busy: '', // '' | 'verify' | 'brief' | 'turn' | 'feedback' | 'drill' | 'path' | 'contribute'
  drill: null, // { id, answer, result }
  path: { companions: [], values: [], note: '', result: null }, // 找到自己的路，見 self-path.js
  contribution: null, // null | { state: 'preview' | 'saved' | 'rejected', scenario?, message? }
  notice: null, // { kind: 'unlawful' | 'error', title?, body }
  feedback: null,
  briefOpen: false, // 對練中「看狀況卡」有沒有展開
  focus: '', // 這次刻意練的那一點（上次回饋的「下次可以試」）；只送到回饋，不送到角色扮演
  pendingRetry: null,
  turnAbort: null, // 等他回覆時的 AbortController，「收回這句」用
  openerPicks: [], // 開場說法依點選順序組合（索引）
  hints: null, // 補充細節的例子（AI 依點選寫的）
  prevChecks: null, // 再練一次時，上次做到幾項
  micMode: 'review', // 用說的：review 說完先看、auto 說完自動送出（voice.js）
  micStop: null, // 正在聽時，停止的函式
  micBase: '', // 開始說之前輸入框裡已經有的字（重說時回到這裡）
  micSpoken: false, // 剛用說的放進輸入框，還沒送出（顯示「重說」）
};

const turnsUsed = () => ps.messages.filter((m) => m.role === 'manager').length;

// 從圖鑑頁「帶著這個情境去練練看」進來時，網址會帶 ?situation=（與 &companion=），先填好。
// 常見情境頁（/situations/）另外帶 domain、relation、topic，生活組的題目才不會被當成職場。
// 每個維度各自檢查，不認得的值只略過那一個；最後拿掉跟組別或「跟誰談」對不上的點選。
const URL_DIMS = ['domain', 'relation', 'topic', 'companion'];
export function scenarioFromUrl(search) {
  const params = new URLSearchParams(search);
  const situation = [...(params.get('situation') ?? '').trim()].slice(0, MAX_SITUATION_CHARS).join('');
  const picked = {};
  for (const id of URL_DIMS) Object.assign(picked, cleanDims({ [id]: params.get(id) ?? '' }) ?? {});
  return { situation, dims: keepShownDims(picked) };
}

export function initPractice(viewEl, store) {
  view = viewEl;
  storage = store;
  ps.code = loadCode(storage);
  ps.voiceOn = loadVoiceOn(storage);
  ps.voiceAsk = false; // 第一次按「用說的」時，先問要不要念出他的回覆
  ps.micMode = loadMicMode(storage);
  onVoicesReady(() => { if (ps.step === 'chat') rerender(); });
  // 網頁不能自己收回已經允許的麥克風權限，但可以在合理的時候把麥克風關掉，手機上的麥克風指示燈就會熄：
  // 切到別的 App、鎖螢幕、關掉分頁時，停止收音與念出聲音（離開對練與開始看回饋時也會關，見 goStep、finish）。
  const release = () => {
    if (!ps.micStop) return stopSpeaking();
    stopMic();
    stopSpeaking();
    if (ps.step === 'chat') rerender();
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') release(); });
  window.addEventListener('pagehide', release);
  window.addEventListener('pagehide', () => journey.exit());
  const fromUrl = scenarioFromUrl(window.location.search);
  if (fromUrl.situation || Object.keys(fromUrl.dims).length) {
    ps.situation = fromUrl.situation;
    ps.dims = fromUrl.dims;
    window.history.replaceState(null, '', window.location.pathname);
  }
}

function rerender({ focus = null, scroll = false } = {}) {
  renderPractice();
  if (focus) view.querySelector(focus)?.focus();
  if (scroll) window.scrollTo(0, document.documentElement.scrollHeight);
}

function goStep(step) {
  if (step !== 'chat') {
    stopSpeaking();
    stopMic();
  }
  ps.step = step;
  ps.notice = null;
  renderPractice();
  view.focus();
  window.scrollTo(0, 0);
}

async function loadStatus() {
  ps.status = 'loading';
  const result = await api.status();
  ps.status = result.ok
    ? { ready: Boolean(result.ready), missing: result.missing ?? [], contribute: Boolean(result.contribute), codeRequired: result.codeRequired !== false }
    : { ready: false, missing: [], contribute: false, codeRequired: true };
  // 不需要邀請碼時直接通過；從紀錄「再練一次」的那條路也接著走。
  if (ps.status.ready && !ps.status.codeRequired) {
    ps.codeOk = true;
    if (ps.pendingRetry) {
      ps.setup = ps.pendingRetry;
      ps.pendingRetry = null;
      return start();
    }
  } else if (ps.status.ready && ps.code && !ps.autoTried) {
    ps.autoTried = true;
    return enter({ silent: true });
  }
  if (ps.step === 'intro') renderPractice();
}

// ---------- 畫面 ----------

// 隱私：先三個重點，細節收在「詳細說明」（2026-12-05 Adam：原本都是文字說明，看不出重點）
const PRIVACY = `<section class="privacy" id="pr-privacy" aria-labelledby="pr-privacy-title">
  <h2 id="pr-privacy-title">隱私重點</h2>
  <ul>
    <li><b>你寫的話不留下</b>：只即時送給 AI 回應，伺服器不儲存、也不記錄任何對話。</li>
    <li><b>紀錄只在你的手機</b>：狀況卡和回饋存在這台裝置的瀏覽器，不上傳；逐字稿不保存。</li>
    <li><b>只算次數</b>：網站只統計次數（例如哪位小夥伴最常出現、每一步有多少人到、大約停留多久），不含你寫的字，也不追蹤是誰。</li>
  </ul>
  <details><summary>詳細說明</summary>
    <p>只有你主動按「匿名分享」並看過、送出後，才會存下 AI 去掉人名和公司後的改寫版本。</p>
    <p>對練中按「用說的」時，聲音由你的手機或瀏覽器轉成文字（可能經過 Apple 或 Google），本站只收到轉好的文字；每說完一句、離開對練或切到別的 App 時，麥克風就會關閉。想收回麥克風權限，可以到瀏覽器的網站設定。</p>
    <p>為了擋掉程式大量使用，網站用 Cloudflare Turnstile 確認是真人：通常不用做任何事，偶爾要點一下；它不讀你寫的內容。</p>
    <p>頁面瀏覽次數由詔雲自家的 biz.aixmoment.com 計數，只記頁面路徑與來源，不含練習內容、不用 cookie。</p>
  </details>
</section>`;

function noticeHtml() {
  if (!ps.notice) return '';
  const title = ps.notice.title ? `<strong>${escapeHtml(ps.notice.title)}</strong>` : '';
  return `<div class="notice ${ps.notice.kind}" role="alert" id="pr-notice">${title}<p>${escapeHtml(ps.notice.body)}</p></div>`;
}

const GUIDE_LINK = '<a class="guide-link" href="/companions" id="pr-guide">認識你的情緒小夥伴</a>';

function recordsLink() {
  const count = loadRecords(storage).length;
  return count ? `<div class="link-row"><button type="button" class="btn ghost" data-act="records">過去的練習（${count}）</button></div>` : '';
}

function renderIntro() {
  let body;
  if (ps.status === null || ps.status === 'loading' || ps.busy === 'verify') {
    body = '<p class="hint" id="pr-loading">正在準備練習室…</p>';
  } else if (!ps.status.ready) {
    const missing = ps.status.missing.length ? `（缺少：${ps.status.missing.map(escapeHtml).join('、')}）` : '';
    body = `<div class="notice setup" id="pr-not-ready">
      <strong>等待設定</strong>
      <p>練習室還在準備中：管理者還沒設定好 AI 金鑰，所以暫時不能對練。${missing}</p>
      <p>設定好之後，回到這頁就能開始。</p>
    </div>`;
  } else if (!ps.status.codeRequired) {
    body = `<div class="link-row"><button type="button" class="btn primary block" data-act="open-start" id="pr-enter">開始練習</button></div>`;
  } else {
    body = `<form class="code-form" data-form="code">
      <label for="pr-code">試點期需要邀請碼</label>
      <input id="pr-code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="${escapeHtml(ps.code)}" placeholder="輸入邀請碼">
      <button type="submit" class="btn primary block" id="pr-enter">進入練習</button>
    </form>`;
  }
  view.innerHTML = `
    ${illustration('welcome')}
    <h1>${escapeHtml(BRAND.name)}</h1>
    <p class="sub">${escapeHtml(BRAND.tagline)}</p>
    ${noticeHtml()}
    ${body}
    ${recordsLink()}
    ${GUIDE_LINK}
    ${PRIVACY}`;
}

// 練習的四個步驟（2026-12-04 Adam：同事不知道下一步要點哪裡、是不是就結束了）。每個主要畫面最上面都標出現在在哪一步。
const STEPS = [
  { id: 'describe', label: '搭情境' },
  { id: 'brief', label: '讀懂狀況' },
  { id: 'chat', label: '對練' },
  { id: 'feedback', label: '看回饋' },
];

function stepsHtml(current) {
  const at = STEPS.findIndex((st) => st.id === current);
  return `<ol class="steps-nav" id="pr-steps" aria-label="練習步驟">${STEPS.map((st, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}><span class="n">${i < at ? '✓' : i + 1}</span>${st.label}</li>`).join('')}</ol>`;
}

// 下一步要做什麼：一句話，放在主要按鈕旁邊。
const nextHint = (text, id = 'pr-next-hint') => `<p class="next-hint" id="${id}"><span>下一步</span>${text}</p>`;

function dimensionHtml(d, busy) {
  // 組別（職場／生活）沒點選時當成職場，所以「職場」顯示成已選；再點一次不會取消（見 handlePracticeClick）。
  const selected = d.id === 'domain' ? domainOf(ps.dims) : ps.dims[d.id];
  return `<fieldset class="dimension${d.id === 'domain' ? ' domain-switch' : ''}" data-dimension="${d.id}">
    <legend>${escapeHtml(d.question)}</legend>
    <div class="examples">
      ${shownOptions(d.id, ps.dims).map((o) => `<button type="button" class="example" data-act="dim" data-dim="${d.id}" data-option="${o.id}" aria-pressed="${selected === o.id}" ${busy ? 'disabled' : ''}>${escapeHtml(o.label)}</button>`).join('')}
    </div>
  </fieldset>`;
}

// 補充細節的例子：選了跟誰談和談什麼之後，按一下才請 AI 依點選寫三個（只送點選，不送你寫的字）。
function hintsHtml(busy) {
  if (!ps.dims.relation || !ps.dims.topic) return '';
  const loading = ps.busy === 'hints';
  if (!ps.hints) {
    return `<p class="hints-row"><button type="button" class="link-btn" data-act="hints" id="pr-hints" ${busy || loading ? 'disabled' : ''}>${loading ? '正在想例子…' : '不知道補充什麼？看看三個例子'}</button></p>`;
  }
  return `<div class="hints" id="pr-hints-list">
    <p class="hint">點一個放進下面的框，再改成你的狀況：</p>
    ${ps.hints.map((t, i) => `<button type="button" class="opener" data-act="hint" data-index="${i}" ${busy ? 'disabled' : ''}>${escapeHtml(t)}</button>`).join('')}
  </div>`;
}

const PLACEHOLDER = {
  work: '例如：他來一年了，很多事都要我細部交代。上次談完他說會改，但這兩週又一樣。',
  life: '例如：孩子升國二後回家就關房門，問他學校的事都說「沒事」。我想好好跟他聊，不想又吵起來。',
};

// 「找到自己的路」的入口：描述頁最下面，以及選了「守住界線」或「提轉調或離開」的回饋頁。
const PATH_ENTRY = (busy = false) => `<button type="button" class="drill-entry path-entry" data-act="path" id="pr-path-entry" ${busy ? 'disabled' : ''}>
      <strong>談過很多次，他都沒變？</strong><span>先不練對話，整理你在意什麼、手上有哪些路（約 3 分鐘）</span>
    </button>`;

function renderDescribe() {
  const busy = ps.busy === 'brief';
  const count = charCount(ps.situation);
  view.innerHTML = `
    ${stepsHtml('describe')}
    ${illustration('describe')}
    <h1>這次要談什麼？</h1>
    <p class="sub">點幾個選項搭出情境，想到細節再補充。AI 會先幫你讀懂狀況，再扮演對方陪你練。</p>
    ${noticeHtml()}
    <div class="dimensions" id="pr-dimensions">${DIMENSIONS.filter((d) => isDimensionShown(d.id, ps.dims)).map((d) => dimensionHtml(d, busy)).join('')}</div>
    <p class="dims-tools"><span class="hint">選錯了？再點一次就能取消。</span>${Object.entries(ps.dims).some(([k, v]) => k !== 'domain' && v) ? `<button type="button" class="link-btn" data-act="dims-clear" id="pr-dims-clear" ${busy ? 'disabled' : ''}>全部重選</button>` : ''}</p>
    ${hintsHtml(busy)}
    <label class="field" for="pr-situation"><span>想補充的細節（選填，越具體越像）</span>
      <textarea id="pr-situation" data-field="situation" rows="4" maxlength="${MAX_SITUATION_CHARS}" placeholder="${PLACEHOLDER[domainOf(ps.dims)]}" ${busy ? 'disabled' : ''}>${escapeHtml(ps.situation)}</textarea>
      <span class="counter" data-counter="situation">${count}／${MAX_SITUATION_CHARS}</span></label>
    <button type="button" class="btn primary block" data-act="brief" id="pr-brief" ${busy || !isScenarioReady(ps.dims, ps.situation) ? 'disabled' : ''}>${busy ? '正在讀懂狀況…' : '讀懂狀況'}</button>
    ${busy ? progressHtml('brief') : isScenarioReady(ps.dims, ps.situation)
    ? nextHint('按上面的「讀懂狀況」，AI 會先整理一張狀況卡給你看。', 'pr-ready-hint')
    : '<p class="hint" id="pr-ready-hint">先在上面點「跟誰談」和「談什麼」（或寫幾句細節），這個按鈕就能按。</p>'}
    ${isLife(ps.dims) ? '' : `<section class="alt-entries" aria-labelledby="pr-alt-title">
      <h2 class="alt-title" id="pr-alt-title">或者，換個方式練</h2>
      <button type="button" class="drill-entry" data-act="drill" id="pr-drill-entry" ${busy ? 'disabled' : ''}>
        <strong>1 分鐘快速題</strong><span>看部屬說的一句話，你回一句，AI 告訴你他心裡可能在想什麼</span>
      </button>
      ${PATH_ENTRY(busy)}
    </section>`}
    ${recordsLink()}
    ${GUIDE_LINK}`;
}

function companionChip(id, who) {
  const c = getCompanion(id);
  if (!c) return '';
  return `<span class="who-chip" data-companion="${c.id}">${avatarSvg(c, 'avatar small')}${who}的${escapeHtml(companionLabel(c))}</span>`;
}

function briefHtml(brief) {
  return `<div class="brief" id="pr-brief-card">
    ${BRIEF_FIELDS.filter((f) => brief[f.id]).map((f) => `<section class="${f.id === 'risk' ? 'risk' : ''}" data-brief="${f.id}">
      <h2>${escapeHtml(f.label)}</h2>${f.id === 'state' ? companionChip(brief.companion, '他') : ''}<p>${escapeHtml(brief[f.id])}</p></section>`).join('')}
  </div>`;
}

function renderBrief() {
  const { brief } = ps.setup;
  view.innerHTML = `
    ${stepsHtml('brief')}
    ${illustration('brief')}
    <h1 id="pr-brief-title">${escapeHtml(brief.title)}</h1>
    <p class="sub">開口前，先看看這張狀況卡。</p>
    ${briefHtml(brief)}
    ${nextHint('按「開始對練」，AI 會扮演他，你先說第一句。說幾句之後就能看回饋。')}
    <button type="button" class="btn primary block" data-act="start" id="pr-start">開始對練</button>
    <button type="button" class="btn ghost block" data-act="describe" id="pr-back-describe">回去改選項或描述</button>`;
}

// 等 AI 時的進度：一條會動的進度條＋依序換的說明（純 CSS 動畫，重畫時從頭開始也沒關係）。
// seconds：大約要等多久，進度條在這段時間內慢慢接近 90%，不會假裝已經完成。
const PROGRESS = {
  brief: { seconds: 15, steps: ['讀你點選的情境…', '想像他是什麼樣的人…', '找出你可能沒注意到的事…', '快好了，整理成狀況卡…'] },
  feedback: { seconds: 35, steps: ['重讀你們的對話…', '找出你做得好的地方…', '想想哪一句可以換個說法…', '看看你的情緒小夥伴…', '快好了，寫成帶進真實對話的小抄…'] },
  drill: { seconds: 8, steps: ['看看你這句話…', '想想他聽到的感受…', '快好了…'] },
  path: { seconds: 15, steps: ['聽聽你的小夥伴在說什麼…', '整理你在意的事…', '看看你手上有哪些路…', '快好了，寫下這週的一小步…'] },
};

function progressHtml(kind) {
  const { seconds, steps } = PROGRESS[kind];
  const each = seconds / steps.length;
  return `<div class="progress" id="pr-progress" data-progress="${kind}" role="status" style="--dur:${seconds}s">
    <div class="progress-bar" aria-hidden="true"><span></span></div>
    <p class="progress-steps" aria-hidden="true">${steps.map((t, i) => `<span style="--delay:${(i * each).toFixed(1)}s;--step:${each.toFixed(1)}s"${i === steps.length - 1 ? ' class="last"' : ''}>${escapeHtml(t)}</span>`).join('')}</p>
    <span class="visually-hidden">${escapeHtml(steps[0])}</span>
  </div>`;
}

// 第一句不知道怎麼開口時，點一句放進輸入框，可以再改。只在還沒說任何話時出現；舊紀錄沒有這欄就不顯示。
function openersHtml(disabled) {
  const openers = ps.setup.brief.openers ?? [];
  if (ps.messages.length || !openers.length) return '';
  // 已經從輸入框刪掉的那句，就不再算是點選的。
  const picks = ps.openerPicks.filter((i) => openers[i] && ps.draft.includes(openers[i]));
  return `<div class="openers" id="pr-openers">
    <p class="hint"><b>換你說了。</b>不知道怎麼開口？點一下放進輸入框，不會直接送出；可以點好幾句，照順序接起來再改。</p>
    ${openers.map((t, i) => {
      const order = picks.indexOf(i);
      return `<button type="button" class="opener" data-act="opener" data-index="${i}" aria-pressed="${order >= 0}" ${disabled ? 'disabled' : ''}>${escapeHtml(t)}${order >= 0 ? `<span class="order" aria-label="第 ${order + 1} 句">${order + 1}</span>` : ''}</button>`;
    }).join('')}
  </div>`;
}

// 只有最新一組（你說、他回）可以重練；不能重抽他的回覆。重練掉的句子也算回合。
function canRetract() {
  const last = ps.messages[ps.messages.length - 1];
  return !ps.busy && last?.role === 'report' && !last.retracted && turnsUsed() < MAX_TURNS;
}

// 他說的話：靠左、標「他」與他的小夥伴頭像，括號裡的動作用小字；可以再聽一次（D-006）。
function hisWho() {
  const c = getCompanion(ps.setup?.brief.companion);
  return `${c ? avatarSvg(c, 'msg-avatar') : ''}他`;
}

function replayBtn(index) {
  return voiceAvailable()
    ? `<button type="button" class="replay" data-act="replay" data-index="${index}" aria-label="再聽一次他說的這句"><span aria-hidden="true">🔊</span> 再聽一次</button>` : '';
}

function hisLine(text, index, extra = '') {
  const { act, words } = splitStage(text);
  return `${act ? `<span class="msg-act">（${escapeHtml(act)}）</span>` : ''}${words ? `<p>${escapeHtml(words)}</p>` : ''}${extra}${words && index !== null ? replayBtn(index) : ''}`;
}

function bubble(m, i) {
  const mine = m.role === 'manager';
  const tag = m.retracted ? '<span class="msg-tag">重練掉的</span>' : '';
  const redo = mine && i === ps.messages.length - 2 && canRetract()
    ? '<button type="button" class="retract" data-act="retract" id="pr-retract">這句重練</button>' : '';
  const body = mine ? `<p>${escapeHtml(m.text)}</p>${redo}` : hisLine(m.text, m.retracted ? null : i);
  return `<div class="msg ${m.role}${m.retracted ? ' retracted' : ''}"><span class="msg-who">${mine ? '你' : hisWho()}${tag}</span>${body}</div>`;
}

// 重練最新一句：原句留著、劃線；他不記得那一組，回饋會拿來對照；原句放回輸入框讓你改。
function retract() {
  if (!canRetract()) return;
  const n = ps.messages.length;
  ps.draft = ps.messages[n - 2].text;
  ps.messages = ps.messages.map((m, i) => (i >= n - 2 ? { ...m, retracted: true } : m));
  ps.notice = null;
  rerender({ focus: '#pr-say', scroll: true });
}

function renderChat() {
  // 重畫會換掉整個畫面，先記住狀況卡現在是展開還是收合（toggle 事件不會冒泡，所以在這裡讀）。
  const peek = view.querySelector('#pr-brief-peek');
  if (peek) ps.briefOpen = peek.open;
  const { brief } = ps.setup;
  const used = turnsUsed();
  const full = used >= MAX_TURNS;
  const disabled = Boolean(ps.busy) || full;
  const busyLine = ps.busy === 'turn'
    ? '<p class="typing" id="pr-typing">他正在想怎麼回<span class="dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></p><p class="unsend-row"><button type="button" class="link-btn" data-act="unsend" id="pr-unsend">想改這句？可以先收回</button></p>'
    : ps.busy === 'feedback' ? `<p class="typing" id="pr-typing">${full ? `${MAX_TURNS} 句都說完了，` : ''}教練正在整理回饋</p>` : '';
  if (used >= 3) journey.mark('chat3'); // 說到第 3 句（D-015 計數，每次造訪只算一次）
  // 什麼時候可以結束：還沒說話時說怎麼開始；說了幾句後提醒可以看回饋。
  const guide = ps.busy || full ? '' : used === 0
    ? nextHint(`先說第一句，他會回你。一來一往說幾句，談得差不多就按最下面的「結束對練，看回饋」；說滿 ${MAX_TURNS} 句會自動看回饋。`, 'pr-chat-hint')
    : used >= 3 ? nextHint('覺得談得差不多了，就按最下面的「結束對練，看回饋」。想多試幾句也可以。', 'pr-chat-hint') : '';
  view.innerHTML = `
    ${stepsHtml('chat')}
    <div class="chat-head">
      <p class="chat-title">${escapeHtml(brief.title)}</p>
      <p class="chat-count" id="pr-turns">已說 ${used}／${MAX_TURNS} 句</p>
    </div>
    ${voiceAvailable() && micAvailable() ? `<p class="voice-row"><button type="button" class="switch" role="switch" data-act="voice" id="pr-voice" aria-checked="${ps.voiceOn}" aria-pressed="${ps.voiceOn}"><span aria-hidden="true">🔊</span>用說的時，念出他的回覆<span class="switch-knob" aria-hidden="true"></span></button></p>` : ''}
    ${ps.focus ? `<p class="focus-pin" id="pr-focus"><span>這次刻意練</span>${escapeHtml(ps.focus)}</p>` : ''}
    <details class="brief-peek" id="pr-brief-peek" ${ps.briefOpen ? 'open' : ''}><summary>看狀況卡</summary>${briefHtml(brief)}</details>
    ${ps.messages.length ? '' : illustration('chat', { small: true, his: brief.companion })}
    <div class="chat" id="pr-chat" aria-live="polite">
      <div class="msg report opening" id="pr-opening"><span class="msg-who">${hisWho()}<span class="msg-tag">先開口</span></span>${hisLine(brief.opening, -1)}</div>
      ${ps.messages.map(bubble).join('')}
      ${busyLine}
    </div>
    ${ps.busy === 'feedback' ? progressHtml('feedback') : ''}
    ${ps.messages.some((m) => m.retracted) ? '<p class="hint">重練掉的那句他不會記得，但教練會拿來跟新的說法對照。</p>' : ''}
    ${noticeHtml()}
    ${openersHtml(disabled)}
    ${full ? (ps.busy ? '' : `<p class="hint" id="pr-full">這次對練的 ${MAX_TURNS} 句都用上了，來看看回饋吧。</p>`) : `
    <form class="composer" data-form="say">
      <label class="visually-hidden" for="pr-say">你要對他說的話</label>
      <textarea id="pr-say" data-field="draft" rows="3" maxlength="${MAX_CHARS}" placeholder="你想怎麼開口？也可以按鍵盤上的麥克風用說的" ${disabled ? 'disabled' : ''}>${escapeHtml(ps.draft)}</textarea>
      <div class="composer-row">
        <span class="counter" data-counter="draft">${charCount(ps.draft)}／${MAX_CHARS}</span>
        <button type="submit" class="btn primary" id="pr-send" ${disabled || ps.micStop || !ps.draft.trim() ? 'disabled' : ''}>送出</button>
      </div>
      ${micHtml(disabled)}
    </form>`}
    ${guide}
    ${ps.busy === 'feedback' ? '' : `<button type="button" class="btn ${used >= 3 ? 'primary' : 'ghost'} block" data-act="finish" id="pr-finish" ${used === 0 || ps.busy ? 'disabled' : ''}>結束對練，看回饋</button>`}`;
}

// 用說的：網頁上的麥克風（瀏覽器不支援就不顯示，仍可用鍵盤上的麥克風）。
function micHtml(disabled) {
  if (!micAvailable()) return '';
  if (ps.voiceAsk) {
    return `<div class="mic voice-ask" id="pr-voice-ask" role="group" aria-labelledby="pr-voice-ask-q">
      <p id="pr-voice-ask-q"><b>用說的時，要不要把他的回覆也念出來？</b>用手機內建的聲音，不會送出去；之後可以在上面切換。</p>
      <div class="mic-row">
        <button type="button" class="btn primary" data-act="voice-ask" data-on="1" id="pr-voice-yes">念出來</button>
        <button type="button" class="btn ghost" data-act="voice-ask" data-on="0" id="pr-voice-no">不用，我看字</button>
      </div>
    </div>`;
  }
  const listening = Boolean(ps.micStop);
  const modeBtn = (mode, label) => `<button type="button" class="seg" data-act="mic-mode" data-mode="${mode}" aria-pressed="${ps.micMode === mode}" ${listening ? 'disabled' : ''}>${label}</button>`;
  return `<div class="mic" id="pr-mic-box">
    <div class="mic-row">
      <button type="button" class="btn mic-btn${listening ? ' listening' : ''}" data-act="mic" id="pr-mic" aria-pressed="${listening}" ${disabled ? 'disabled' : ''}>${listening ? '聽你說…（點一下停止）' : '按一下，用說的'}</button>
      ${ps.micSpoken && !listening && ps.micMode === 'review' ? `<button type="button" class="btn ghost" data-act="mic-redo" id="pr-mic-redo" ${disabled ? 'disabled' : ''}>重說</button>` : ''}
    </div>
    <p class="mic-mode"><span>說完之後</span>${modeBtn('review', '先讓我看')}${modeBtn('auto', '自動送出')}</p>
  </div>`;
}

function stopMic() {
  const stop = ps.micStop;
  ps.micStop = null;
  stop?.();
}

const MIC_ERRORS = {
  'not-allowed': '麥克風沒有開放權限。可以到瀏覽器設定允許這個網站使用麥克風，或改用鍵盤上的麥克風。',
  'service-not-allowed': '這個瀏覽器不讓網頁用語音辨識，可以改用鍵盤上的麥克風。',
  'no-speech': '沒有聽到聲音，再按一次「用說的」試試。',
};

// redo：重說，回到開始說之前的字。
function startMic({ redo = false } = {}) {
  if (ps.micStop || ps.busy) return;
  if (voiceAvailable() && !voiceAsked(storage)) {
    ps.voiceAsk = true;
    return rerender({ focus: '#pr-voice-yes' });
  }
  if (redo) ps.draft = ps.micBase;
  ps.micBase = ps.draft.trim();
  ps.notice = null;
  const join = (text) => (ps.micBase ? `${ps.micBase}${text}` : text);
  let stop = null;
  stop = listen({
    onText: (text) => {
      const box = view.querySelector('#pr-say');
      if (box) box.value = join(text);
    },
    onEnd: (text, error) => {
      if (ps.micStop !== stop && ps.micStop !== null) return;
      ps.micStop = null;
      if (!text) {
        ps.draft = ps.micBase;
        if (error && error !== 'aborted') ps.notice = { kind: 'error', body: MIC_ERRORS[error] ?? '語音辨識暫時不能用，可以改用鍵盤上的麥克風。' };
        return rerender();
      }
      ps.draft = join(text);
      ps.micSpoken = true;
      if (ps.micMode === 'auto') return say();
      rerender({ scroll: true });
    },
  });
  ps.micStop = stop;
  rerender();
}

function listHtml(items) {
  return `<ul>${items.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
}

// 帶進真實對話的小抄：談之前 30 秒能看一眼的三句話。
function carryHtml(carry, { withId = true } = {}) {
  if (!carry) return '';
  const line = (label, text) => `<p data-carry><span>${label}</span>${escapeHtml(text)}</p>`;
  return `<section class="fb carry" ${withId ? 'id="pr-fb-carry"' : ''}>
      <h2>帶進真實對話</h2>
      <p class="hint">談之前看一眼就好，用你自己的話說。</p>
      <div class="carry-lines">${line('開場可以說', carry.opener)}${line('如果他說', carry.ifHe)}${line('你可以接', carry.youSay)}</div>
      <button type="button" class="btn ghost block" data-act="copy-carry">複製這三句</button>
      <button type="button" class="btn ghost block" data-act="save-carry">存成圖片</button>
      <p class="hint carry-note">圖片裡有你寫的內容，分享前看一眼。</p>
    </section>`;
}

// 這次刻意練的那一點有沒有做到：是描述，不是評分。
function focusHtml(fb, focus) {
  if (!fb.focusCheck) return '';
  return `<section class="fb focus" id="pr-fb-focus"><h2>這次刻意練的</h2>${focus ? `<p class="hint">${escapeHtml(focus)}</p>` : ''}<p>${escapeHtml(fb.focusCheck)}</p></section>`;
}

// 涉及去留、調職、懲處時的提醒：一定排在「開場可以說」之前。
function riskHtml(fb, { withId = true } = {}) {
  if (!fb.riskNote) return '';
  return `<section class="fb risk" ${withId ? 'id="pr-fb-risk"' : ''}><h2>實際談之前先確認</h2><p>${escapeHtml(fb.riskNote)}</p></section>`;
}

// 檢查清單：做到幾項，每項做到的都引用你說過的話。prev：同一件事上次做到幾項（再練一次時才有）。
function checksHtml(fb, prev = null) {
  const done = checksDone(fb.checks);
  if (done === null) return '';
  const label = (id) => CHECKS.find((c) => c.id === id)?.label ?? '';
  return `<section class="fb checks" id="pr-fb-checks">
    <h2>這次做到 ${done}／${CHECKS.length} 項</h2>
    ${prev !== null ? `<p class="checks-prev" id="pr-checks-prev">上次做到 ${prev} 項${done > prev ? `，這次多了 ${done - prev} 項` : ''}</p>` : ''}
    <ul class="check-list">${fb.checks.map((c) => `<li class="${c.done ? 'done' : ''}" data-check="${c.id}"><span class="mark" aria-hidden="true">${c.done ? '✓' : ''}</span><div><strong>${escapeHtml(label(c.id))}</strong>${c.done ? `<p class="quote-line">「${escapeHtml(c.quote)}」</p>` : '<p class="hint">這次還沒出現</p>'}</div></li>`).join('')}</ul>
  </section>`;
}

function feedbackHtml(fb, { carry = true, risk = true, focus = '', prevChecks = null } = {}) {
  return `<div class="fb-grid">
    ${risk ? riskHtml(fb) : ''}
    ${focusHtml(fb, focus)}
    ${carry && fb.carry ? carryHtml(fb.carry) : ''}
    ${checksHtml(fb, prevChecks)}
    <section class="fb" id="pr-fb-feelings">
      <h2>他當下可能的感受</h2>
      <div class="fb-two">
        <div><h3>你的意圖</h3><p>${escapeHtml(fb.feelings.intent)}</p></div>
        <div><h3>他感受到的影響</h3><p>${escapeHtml(fb.feelings.impact)}</p></div>
      </div>
    </section>
    <section class="fb fb-points">
      <div class="good" id="pr-fb-strengths"><h2>做得好的 ${fb.strengths.length} 點</h2>${listHtml(fb.strengths)}</div>
      <div class="adjust" id="pr-fb-adjust"><h2>可以調整的 ${fb.adjustments.length} 點</h2>${listHtml(fb.adjustments)}</div>
    </section>
    <section class="fb" id="pr-fb-rewrite">
      <h2>換個說法</h2>
      ${fb.rewrite.original ? `<p class="quote before"><span>你說的</span>${escapeHtml(fb.rewrite.original)}</p>` : ''}
      <p class="quote after"><span>可以這樣說</span>${escapeHtml(fb.rewrite.better)}</p>
      ${fb.rewrite.why ? `<p class="hint">${escapeHtml(fb.rewrite.why)}</p>` : ''}
    </section>
    ${fb.companion && getCompanion(fb.companion.id) ? `<section class="fb" id="pr-fb-companion"><h2>你的小夥伴</h2>${companionChip(fb.companion.id, '你')}<p>${escapeHtml(fb.companion.note)}</p></section>` : ''}
    <section class="fb" id="pr-fb-next"><h2>下次可以試</h2><p>${escapeHtml(fb.nextStep)}</p></section></div>`;
}

function pickHtml(kind, items, selected, busy) {
  return items.map((o) => `<button type="button" class="example" data-act="path-${kind}" data-id="${o.id}" aria-pressed="${selected.includes(o.id)}" ${busy ? 'disabled' : ''}>${escapeHtml(o.label)}</button>`).join('');
}

function pathResultHtml(r, { withIds = true } = {}) {
  const id = (x) => (withIds ? `id="${x}"` : '');
  const list = (items) => `<ul>${items.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
  return `
    <section class="fb" ${id('pr-path-cares')}><h2>你在意的</h2><p>${escapeHtml(r.cares)}</p></section>
    <section class="fb fb-points">
      <div class="good" ${id('pr-path-inhand')}><h2>在你手上的</h2>${list(r.inHand)}</div>
      ${r.letGo.length ? `<div ${id('pr-path-letgo')}><h2>可以放下的</h2>${list(r.letGo)}</div>` : ''}
    </section>
    <section class="fb" ${id('pr-path-roads')}>
      <h2>你手上的四條路</h2>
      <p class="hint">沒有哪一條比較好，選哪條由你決定。</p>
      <div class="road-grid">${r.paths.map((p) => `<div class="road" data-road="${p.id}">
        <h3>${escapeHtml(getPath(p.id)?.label ?? '')}</h3>
        <p><span>需要什麼</span>${escapeHtml(p.needs)}</p>
        <p><span>什麼時候適合</span>${escapeHtml(p.fits)}</p>
        ${withIds ? `<button type="button" class="btn ghost block" data-act="path-practice" data-id="${p.id}">去練這條路要談的話</button>` : ''}
      </div>`).join('')}</div>
    </section>
    <section class="fb" ${id('pr-path-step')}><h2>這週的一小步</h2><p>${escapeHtml(r.smallStep)}</p></section>`;
}

function renderPath() {
  const busy = ps.busy === 'path';
  const p = ps.path;
  if (p.result) {
    view.innerHTML = `
      <p class="stepper">找到自己的路</p>
      ${illustration('path')}
      <h1>你的路，你來選</h1>
      <p class="sub">不再把力氣放在讓他改變，先把自己照顧好。</p>
      ${pathResultHtml(p.result)}
      <button type="button" class="btn ghost block" data-act="path-again" id="pr-path-again">重新整理一次</button>
      <button type="button" class="btn ghost block" data-act="home">回到練習</button>
      <p class="hint">這張卡已經存在這台裝置的瀏覽器裡，伺服器不會留下。</p>`;
    return;
  }
  const count = charCount(p.note);
  view.innerHTML = `
    <p class="stepper">找到自己的路</p>
    ${illustration('path')}
    <h1>先照顧自己</h1>
    <p class="sub">有些人確實不會因為一場對話就改變。這不代表誰做錯了什麼，我們先看看你在意什麼、手上有哪些路。</p>
    ${noticeHtml()}
    <fieldset class="dimension" id="pr-path-companions"><legend>最近最常出現的是哪幾位小夥伴？（最多 ${MAX_PATH_PICKS} 位）</legend>
      <div class="examples">${pickHtml('companion', COMPANIONS.map((c) => ({ id: c.id, label: `${c.name}・${c.emotion}` })), p.companions, busy)}</div>
    </fieldset>
    <fieldset class="dimension" id="pr-path-values"><legend>在這份工作裡，你在意的是……（最多 ${MAX_PATH_PICKS} 個）</legend>
      <div class="examples">${pickHtml('value', VALUES, p.values, busy)}</div>
    </fieldset>
    <label class="field" for="pr-path-note"><span>想多說一點（選填）</span>
      <textarea id="pr-path-note" data-field="pathNote" rows="3" maxlength="${MAX_PATH_NOTE}" placeholder="例如：主管每次開會都當眾否定我的提案，私下談過三次都一樣。" ${busy ? 'disabled' : ''}>${escapeHtml(p.note)}</textarea>
      <span class="counter" data-counter="pathNote">${count}／${MAX_PATH_NOTE}</span></label>
    <button type="button" class="btn primary block" data-act="path-make" id="pr-path-make" ${busy || !isPathReady(p) ? 'disabled' : ''}>${busy ? '正在整理…' : '整理我的路'}</button>
    ${busy ? progressHtml('path') : ''}
    <button type="button" class="btn ghost block" data-act="home">回到練習</button>`;
}

function renderDrill() {
  const d = getDrill(ps.drill.id);
  const c = getCompanion(d.companion);
  const busy = ps.busy === 'drill';
  const r = ps.drill.result;
  view.innerHTML = `
    <p class="stepper">快速題</p>
    ${illustration('drill', { small: true })}
    <h1>你會怎麼回？</h1>
    <p class="sub">${escapeHtml(d.context)}</p>
    <div class="msg report drill-line"><span class="msg-who">${escapeHtml(d.speaker)}</span><p id="pr-drill-line">${escapeHtml(d.line)}</p></div>
    ${noticeHtml()}
    ${r ? `
      <div class="msg manager"><span class="msg-who">你</span><p>${escapeHtml(ps.drill.answer)}</p></div>
      <div class="msg report"><span class="msg-who">${escapeHtml(d.speaker)}</span><p id="pr-drill-reaction">${escapeHtml(r.reaction)}</p></div>
      <section class="fb" id="pr-drill-need"><h2>他的小夥伴</h2>${companionChip(c.id, '他')}<p>${escapeHtml(r.hisNeed)}</p></section>
      <section class="fb" id="pr-drill-effect"><h2>你這句話</h2><p>${escapeHtml(r.effect)}</p></section>
      <section class="fb" id="pr-drill-better"><h2>可以這樣說</h2><p class="quote after">${escapeHtml(r.better)}</p></section>
      <button type="button" class="btn primary block" data-act="drill-next" id="pr-drill-next">再一題</button>
      <button type="button" class="btn ghost block" data-act="drill-full" id="pr-drill-full">用這個情境完整對練</button>
    ` : `
      <form class="composer" data-form="drill">
        <label class="visually-hidden" for="pr-drill-answer">你的回應</label>
        <textarea id="pr-drill-answer" data-field="drillAnswer" rows="3" maxlength="${MAX_DRILL_ANSWER}" placeholder="寫下你會說的那一句" ${busy ? 'disabled' : ''}>${escapeHtml(ps.drill.answer)}</textarea>
        <div class="composer-row">
          <span class="counter" data-counter="drillAnswer">${charCount(ps.drill.answer)}／${MAX_DRILL_ANSWER}</span>
          <button type="submit" class="btn primary" id="pr-drill-send" ${busy || !ps.drill.answer.trim() ? 'disabled' : ''}>${busy ? '教練看一下…' : '送出'}</button>
        </div>
      </form>
      ${busy ? progressHtml('drill') : ''}
      <button type="button" class="btn ghost block" data-act="drill-next">換一題</button>`}
    <button type="button" class="btn ghost block" data-act="home">回到描述</button>`;
}

function contributionHtml() {
  if (!ps.status?.contribute || !ps.setup || isLife(ps.setup.dims)) return '';
  const c = ps.contribution;
  const busy = ps.busy === 'contribute';
  // 2026-12-05 Adam：簡化成一個按鈕；送出前仍看一眼改寫版（AI 偶爾會漏掉名字，11-28 規則）。
  if (!c) {
    return `<section class="fb contribute compact" id="pr-contribute">
      <p>願意把這次的情境匿名分享成題目嗎？</p>
      <button type="button" class="btn ghost" data-act="contribute-preview" id="pr-contribute-preview" ${busy ? 'disabled' : ''}>${busy ? '正在去掉人名…' : '匿名分享'}</button>
    </section>`;
  }
  if (c.state === 'preview') {
    return `<section class="fb contribute" id="pr-contribute">
      <p class="hint">AI 已去掉人名和公司，看一眼沒問題就送出（只存這段）：</p>
      <p class="quote after" id="pr-contribute-text">${escapeHtml(c.scenario)}</p>
      <button type="button" class="btn primary block" data-act="contribute-save" id="pr-contribute-save" ${busy ? 'disabled' : ''}>送出</button>
      <p class="unsend-row"><button type="button" class="link-btn" data-act="contribute-cancel">不要了</button></p>
    </section>`;
  }
  return `<p class="contribute-done" id="pr-contribute-done">${escapeHtml(c.message)}</p>`;
}

// 贊助（D-009）：一行小字，隨意，不影響使用。
function donateHtml() {
  if (!/^https:\/\//.test(BRAND.donateUrl)) return '';
  return `<p class="donate" id="pr-donate">覺得有幫助？可以<a href="${escapeHtml(BRAND.donateUrl)}" target="_blank" rel="noopener">請我們喝杯咖啡</a>。隨意就好，不影響使用。</p>`;
}

// 商業合作（2026-12-05 Adam）：只在職場組的回饋頁，一行。
function salesHtml() {
  if (!BRAND.salesEmail || isLife(ps.setup?.dims)) return '';
  const href = `mailto:${BRAND.salesEmail}?subject=${encodeURIComponent(`${BRAND.name} 商業合作`)}`;
  return `<p class="donate" id="pr-sales">想在公司裡讓主管們一起練？<a href="${escapeHtml(href)}">聊聊商業合作</a></p>`;
}

function renderFeedback() {
  view.innerHTML = `
    ${stepsHtml('feedback')}
    ${illustration('feedback')}
    <h1>練習完成，這是你的回饋</h1>
    <p class="sub">${escapeHtml(ps.setup.brief.title)}</p>
    ${feedbackHtml(ps.feedback, { focus: ps.focus, prevChecks: ps.prevChecks })}
    <section class="next-steps" id="pr-next-steps">
      <h2>接下來可以</h2>
      <ol>
        <li><strong>帶著最上面的小抄，去真的談。</strong>複製下來，開口前再看一次。</li>
        <li><strong>想更有把握？</strong>用同樣的狀況再練一次，這次會帶著「下次可以試」的那一點。</li>
      </ol>
      <button type="button" class="btn primary block" data-act="retry" id="pr-retry">用同樣的狀況再練一次</button>
      <button type="button" class="btn ghost block" data-act="new">練另一件事</button>
    </section>
    ${ps.setup?.dims?.goal === 'selfcare' || ps.setup?.dims?.topic === 'move' ? PATH_ENTRY() : ''}
    ${contributionHtml()}
    <p class="hint">這份回饋已經存在這台裝置的瀏覽器裡，之後可以在「過去的練習」找到。</p>
    ${salesHtml()}
    ${donateHtml()}`;
}

const dateFormat = new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

function renderRecords() {
  const records = loadRecords(storage);
  const items = records.map((r) => `<article class="record">
    <time datetime="${escapeHtml(r.at)}">${dateFormat.format(new Date(r.at))}</time>
    <p class="record-title">${escapeHtml(r.title)}</p>
    ${r.situation ? `<p class="hint">${escapeHtml(r.situation)}</p>` : ''}
    ${riskHtml(r.feedback, { withId: false })}
    ${carryHtml(r.feedback.carry, { withId: false })}
    <details><summary>看回饋</summary>${feedbackHtml(r.feedback, { carry: false, risk: false, focus: r.focus })}</details>
    ${setupFromRecord(r) ? `<button type="button" class="btn ghost" data-act="retry-record" data-id="${escapeHtml(r.id)}">用這個狀況再練一次</button>` : ''}
  </article>`).join('');
  const paths = loadPathRecords(storage).map((r) => `<article class="record path-record">
    <time datetime="${escapeHtml(r.at)}">${dateFormat.format(new Date(r.at))}</time>
    <p class="record-title">找到自己的路</p>
    <p class="hint">${escapeHtml(r.result.cares)}</p>
    <details><summary>看整理的卡</summary>${pathResultHtml(r.result, { withIds: false })}</details>
  </article>`).join('');
  view.innerHTML = `
    ${illustration('records')}
    <h1>過去的練習</h1>
    <p class="sub">${records.length ? `一共 ${records.length} 次練習，只存在這台裝置。` : '這裡還是空的。'}</p>
    ${items}
    ${paths ? `<h2 class="records-sub" id="pr-path-records">整理過的路</h2>${paths}` : ''}
    <button type="button" class="btn primary block" data-act="home">回到練習</button>`;
}

function renderCrisis() {
  view.innerHTML = `
    ${illustration('care')}
    <div class="notice crisis" id="pr-crisis" role="alert">
      <strong>${escapeHtml(CRISIS_NOTICE.title)}</strong>
      <p>${escapeHtml(CRISIS_NOTICE.body)}</p>
      <a class="btn primary block call" href="tel:${CRISIS_NOTICE.hotline}">撥打 ${CRISIS_NOTICE.hotline} 安心專線</a>
    </div>
    <button type="button" class="btn ghost block" data-act="home">回到練習</button>`;
}

export function renderPractice() {
  if (ps.status === null) loadStatus();
  const renderers = {
    intro: renderIntro,
    describe: renderDescribe,
    brief: renderBrief,
    chat: renderChat,
    feedback: renderFeedback,
    records: renderRecords,
    crisis: renderCrisis,
    drill: renderDrill,
    path: renderPath,
  };
  // 還沒通過邀請碼就只能看說明與過去的紀錄。
  if (!ps.codeOk && !['intro', 'records', 'crisis'].includes(ps.step)) ps.step = 'intro';
  if (['brief', 'chat'].includes(ps.step) && !ps.setup) ps.step = 'describe';
  if (ps.step === 'drill' && !ps.drill) ps.step = 'describe';
  journey.enter(ps.step);
  view.dataset.step = ps.step; // 平板與電腦的版面寬度依畫面而定（styles.css）
  view.dataset.domain = domainOf(ps.dims); // 生活組換珊瑚色（styles.css，D-007）
  renderers[ps.step]();
}

// ---------- 動作 ----------

function stopForCrisis() {
  ps.messages = [];
  ps.draft = '';
  ps.busy = '';
  goStep('crisis');
}

function showUnlawful(notice = unlawfulNotice({ life: isLife(ps.step === 'describe' ? ps.dims : ps.setup?.dims) })) {
  ps.notice = { kind: 'unlawful', ...notice };
  rerender({ scroll: true });
}

function handleFailure(result) {
  if (result.error === 'bad_code') {
    ps.codeOk = false;
    ps.step = 'intro';
  }
  if (result.error === 'not_configured') ps.status = null;
  ps.notice = { kind: 'error', body: result.message };
}

async function enter({ silent = false } = {}) {
  const input = view.querySelector('#pr-code');
  if (input) ps.code = input.value.trim();
  if (!ps.code) {
    ps.notice = { kind: 'error', body: '請先輸入邀請碼。' };
    return rerender({ focus: '#pr-code' });
  }
  ps.busy = 'verify';
  ps.notice = null;
  rerender();
  const result = await api.verify(ps.code);
  ps.busy = '';
  if (!result.ok) {
    if (!silent || result.error !== 'bad_code') handleFailure(result);
    return rerender({ focus: '#pr-code' });
  }
  saveCode(storage, ps.code);
  ps.codeOk = true;
  if (ps.pendingRetry) {
    ps.setup = ps.pendingRetry;
    ps.pendingRetry = null;
    return start();
  }
  if (ps.step === 'intro') goStep('describe');
  else renderPractice();
}

async function makeHints() {
  if (ps.busy || !ps.dims.relation || !ps.dims.topic) return;
  const dims = { ...ps.dims };
  ps.busy = 'hints';
  ps.notice = null;
  rerender();
  const result = await api.hints(ps.code, dims);
  ps.busy = '';
  if (result.ok && result.type === 'hints') {
    // 等待時點選又變了，就不顯示對不上的例子。
    if (JSON.stringify(dims) === JSON.stringify(ps.dims)) ps.hints = result.examples;
    return rerender({ focus: '#pr-hints-list .opener' });
  }
  if (result.ok && result.type === 'crisis') return stopForCrisis();
  if (result.ok && result.type === 'unlawful') return showUnlawful(result.notice);
  handleFailure(result);
  rerender();
}

async function makeBrief() {
  const situation = ps.situation.trim();
  const dims = { ...ps.dims };
  if (!isScenarioReady(dims, situation) || ps.busy) return;
  const flagged = screen({ situation }, [], { life: isLife(dims) });
  if (flagged === 'crisis') return stopForCrisis();
  if (flagged === 'unlawful') return showUnlawful();
  ps.busy = 'brief';
  ps.notice = null;
  rerender();
  const result = await api.brief(ps.code, { situation, dims });
  ps.busy = '';
  if (result.ok && result.type === 'brief') {
    ps.setup = { situation, dims, brief: result.brief };
    ps.focus = '';
    return goStep('brief');
  }
  if (result.ok && result.type === 'crisis') return stopForCrisis();
  if (result.ok && result.type === 'unlawful') return showUnlawful(result.notice);
  handleFailure(result);
  rerender();
}

function start() {
  ps.briefOpen = false;
  ps.messages = [];
  ps.draft = '';
  ps.openerPicks = [];
  ps.feedback = null;
  goStep('chat');
}

async function say() {
  const text = ps.draft.trim();
  if (!text || ps.busy) return;
  if (charCount(text) > MAX_CHARS) {
    ps.notice = { kind: 'error', body: `每則訊息最多 ${MAX_CHARS} 字，請精簡一點再送出。` };
    return rerender();
  }
  const messages = [...ps.messages, { role: 'manager', text }];
  const flagged = screen(ps.setup, messages, { life: isLife(ps.setup.dims) });
  if (flagged === 'crisis') return stopForCrisis();
  if (flagged === 'unlawful') return showUnlawful();

  ps.messages = messages;
  ps.draft = '';
  const spoken = ps.micSpoken; // 這句是用說的，他的回覆才念出來（D-006）
  ps.micSpoken = false;
  ps.busy = 'turn';
  ps.notice = null;
  const controller = new AbortController();
  ps.turnAbort = controller;
  rerender({ scroll: true });
  const result = await api.turn(ps.code, ps.setup, messages, { signal: controller.signal });
  ps.turnAbort = null;
  ps.busy = '';
  // 他還沒回就收回：這句不算數，放回輸入框讓你改（跟「這句重練」不同，他根本還沒聽到）。
  if (!result.ok && result.error === 'aborted') {
    ps.messages = messages.slice(0, -1);
    ps.draft = text;
    return rerender({ focus: '#pr-say', scroll: true });
  }
  if (result.ok && result.type === 'reply') {
    ps.messages = [...messages, { role: 'report', text: result.reply }];
    if (ps.voiceOn && spoken) speak(result.reply);
    // 句數用完就自動開始分析，不用再按「結束對練」。
    if (turnsUsed() >= MAX_TURNS) return finish();
    return rerender({ focus: '#pr-say', scroll: true });
  }
  // 沒有拿到回覆：把這句收回輸入框，讓主管可以修改後再送。
  ps.messages = messages.slice(0, -1);
  ps.draft = text;
  if (result.ok && result.type === 'crisis') return stopForCrisis();
  if (result.ok && result.type === 'unlawful') return showUnlawful(result.notice);
  handleFailure(result);
  rerender({ scroll: true });
}

async function makePath() {
  const input = cleanPathInput(ps.path);
  if (!input || !isPathReady(input) || ps.busy) return;
  const flagged = screen({ situation: input.note }, []);
  if (flagged === 'crisis') return stopForCrisis();
  if (flagged === 'unlawful') return showUnlawful();
  ps.busy = 'path';
  ps.notice = null;
  rerender({ scroll: true });
  const result = await api.path(ps.code, input);
  ps.busy = '';
  if (result.ok && result.type === 'path') {
    ps.path = { ...ps.path, result: result.result };
    addPathRecord(storage, { input, result: result.result });
    return goStep('path');
  }
  if (result.ok && result.type === 'crisis') return stopForCrisis();
  if (result.ok && result.type === 'unlawful') return showUnlawful(result.notice);
  handleFailure(result);
  rerender();
}

function startDrill() {
  ps.drill = { id: nextDrill(ps.drill?.id).id, answer: '', result: null };
  goStep('drill');
}

async function answerDrill() {
  const answer = ps.drill.answer.trim();
  if (!answer || ps.busy) return;
  const flagged = screen({}, [{ role: 'manager', text: answer }]);
  if (flagged === 'crisis') return stopForCrisis();
  if (flagged === 'unlawful') return showUnlawful();
  ps.busy = 'drill';
  ps.notice = null;
  rerender();
  const result = await api.drill(ps.code, ps.drill.id, answer);
  ps.busy = '';
  if (result.ok && result.type === 'drill') {
    ps.drill.result = result.result;
    return rerender();
  }
  if (result.ok && result.type === 'crisis') return stopForCrisis();
  if (result.ok && result.type === 'unlawful') return showUnlawful(result.notice);
  handleFailure(result);
  rerender();
}

async function contribute(mode) {
  if (ps.busy || !ps.setup) return;
  ps.busy = 'contribute';
  rerender();
  const result = mode === 'preview'
    ? await api.contributePreview(ps.code, { situation: ps.setup.situation, dims: ps.setup.dims })
    : await api.contributeSave(ps.code, ps.contribution.scenario, ps.setup.brief.companion, ps.feedback?.companion?.id ?? '');
  ps.busy = '';
  if (result.ok && result.type === 'contribution_preview') ps.contribution = { state: 'preview', scenario: result.scenario };
  else if (result.ok && result.type === 'contribution_saved') ps.contribution = { state: 'saved', message: '已匿名分享，謝謝你！' };
  else if (result.ok && result.type === 'contribution_rejected') ps.contribution = { state: 'rejected', message: result.message };
  else ps.contribution = { state: 'rejected', message: result.message ?? '這次沒有送出，請稍後再試。' };
  rerender();
}

async function finish() {
  if (ps.busy || turnsUsed() === 0) return;
  stopMic();
  ps.busy = 'feedback';
  ps.notice = null;
  rerender({ scroll: true });
  const result = await api.feedback(ps.code, ps.setup, ps.messages, ps.focus);
  ps.busy = '';
  if (result.ok && result.type === 'feedback') {
    ps.feedback = result.feedback;
    ps.contribution = null;
    addRecord(storage, { setup: ps.setup, feedback: result.feedback, focus: ps.focus });
    ps.messages = [];
    return goStep('feedback');
  }
  if (result.ok && result.type === 'crisis') return stopForCrisis();
  if (result.ok && result.type === 'unlawful') return showUnlawful(result.notice);
  handleFailure(result);
  rerender({ scroll: true });
}

// 小抄的三句：[{ label, text }]
function carryItems(card) {
  return [...card.querySelectorAll('[data-carry]')].map((p) => {
    const label = p.querySelector('span')?.textContent ?? '';
    return { label, text: p.textContent.slice(label.length) };
  });
}

// 複製小抄：不重畫、不送任何計數。不支援剪貼簿時改成選取文字，讓使用者自己長按複製。
async function copyCarry(button) {
  const card = button.closest('.carry');
  if (!card) return;
  const text = carryItems(card).map((it) => `${it.label}：${it.text}`).join('\n');
  try {
    if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
    await navigator.clipboard.writeText(text);
    button.textContent = '已複製';
  } catch {
    const lines = card.querySelector('.carry-lines');
    if (lines) window.getSelection()?.selectAllChildren(lines);
    button.textContent = '已選取，長按就能複製';
  }
}

// 存成圖片（carry-image.js）：在瀏覽器畫，不上傳、不送任何計數。能分享檔案就開分享，不行就下載 PNG。
async function saveCarry(button) {
  const card = button.closest('.carry');
  if (!card) return;
  try {
    const result = await saveCarryImage(carryItems(card));
    if (result === 'shared') button.textContent = '已分享';
    else if (result === 'downloaded') button.textContent = '已存成圖片';
  } catch {
    button.textContent = '這台裝置存不了圖片，可以改用複製';
  }
}

export function handlePracticeClick(event) {
  const target = event.target.closest('button[data-act]');
  if (!target || target.disabled) return;
  const { act, id } = target.dataset;
  if (act === 'home') {
    ps.messages = [];
    goStep(ps.codeOk ? 'describe' : 'intro');
  } else if (act === 'records') goStep('records');
  else if (act === 'open-start') goStep('describe');
  else if (act === 'dim') {
    const { dim, option } = target.dataset;
    // 組別是二選一，再點一次不取消；其他維度再點一次就取消。
    const same = ps.dims[dim] === option && dim !== 'domain';
    ps.dims = keepShownDims({ ...ps.dims, [dim]: same ? '' : option });
    ps.hints = null; // 點選變了，例子要重想
    rerender({ focus: `[data-dim="${dim}"][data-option="${option}"]` });
  } else if (act === 'hints') makeHints();
  else if (act === 'hint') {
    const text = ps.hints?.[Number(target.dataset.index)];
    if (!text) return;
    ps.situation = ps.situation.trim() ? `${ps.situation.trim()}\n${text}` : text;
    rerender({ focus: '#pr-situation' });
  } else if (act === 'dims-clear') {
    ps.hints = null;
    ps.dims = ps.dims.domain ? { domain: ps.dims.domain } : {};
    rerender({ focus: '#pr-dimensions .example' });
  } else if (act === 'brief') makeBrief();
  else if (act === 'describe') goStep('describe');
  else if (act === 'start') {
    ps.focus = '';
    ps.prevChecks = null;
    start();
  } else if (act === 'retry') {
    // 同樣的狀況再練一次：帶著上次「下次可以試」的那一點，回饋時對照上次做到幾項。
    ps.focus = focusFromFeedback(ps.feedback);
    ps.prevChecks = checksDone(ps.feedback?.checks);
    start();
  } else if (act === 'new') {
    ps.focus = '';
    ps.prevChecks = null;
    ps.hints = null;
    ps.situation = '';
    ps.dims = {};
    ps.setup = null;
    goStep('describe');
  } else if (act === 'mic') {
    if (ps.micStop) stopMic();
    else startMic();
  } else if (act === 'mic-redo') startMic({ redo: true });
  else if (act === 'mic-mode') {
    ps.micMode = target.dataset.mode;
    saveMicMode(storage, ps.micMode);
    rerender({ focus: `[data-act="mic-mode"][data-mode="${ps.micMode}"]` });
  } else if (act === 'voice-ask') {
    ps.voiceOn = target.dataset.on === '1';
    saveVoiceOn(storage, ps.voiceOn);
    ps.voiceAsk = false;
    startMic();
  } else if (act === 'replay') {
    const index = Number(target.dataset.index);
    const text = index < 0 ? ps.setup.brief.opening : ps.messages[index]?.text;
    if (text) speak(text);
  } else if (act === 'voice') {
    // 打開時先念一次他最新說的話（還沒開口時念他的開場），讓人聽到聲音是什麼樣子。
    ps.voiceOn = !ps.voiceOn;
    saveVoiceOn(storage, ps.voiceOn);
    if (ps.voiceOn) speak([...ps.messages].reverse().find((m) => m.role === 'report' && !m.retracted)?.text ?? ps.setup.brief.opening);
    else stopSpeaking();
    rerender({ focus: '#pr-voice' });
  } else if (act === 'finish') {
    stopSpeaking();
    finish();
  }
  else if (act === 'retract') retract();
  else if (act === 'unsend') ps.turnAbort?.abort();
  else if (act === 'opener') {
    // 複選：再點一次就從輸入框拿掉；沒點過的接在後面。
    const index = Number(target.dataset.index);
    const text = ps.setup?.brief.openers?.[index];
    if (!text) return;
    const picked = ps.openerPicks.includes(index) && ps.draft.includes(text);
    if (picked) {
      ps.draft = ps.draft.replace(text, '').trim();
      ps.openerPicks = ps.openerPicks.filter((i) => i !== index);
    } else {
      ps.draft = ps.draft.trim() ? `${ps.draft.trimEnd()}${text}` : text;
      ps.openerPicks = [...ps.openerPicks.filter((i) => i !== index), index];
    }
    rerender({ focus: `[data-act="opener"][data-index="${index}"]` });
  }
  else if (act === 'copy-carry') copyCarry(target);
  else if (act === 'save-carry') saveCarry(target);
  else if (act === 'drill' || act === 'drill-next') startDrill();
  else if (act === 'path') {
    ps.path = { companions: [], values: [], note: '', result: null };
    goStep('path');
  } else if (act === 'path-companion' || act === 'path-value') {
    const key = act === 'path-companion' ? 'companions' : 'values';
    const list = ps.path[key];
    const on = list.includes(id);
    if (!on && list.length >= MAX_PATH_PICKS) return;
    ps.path = { ...ps.path, [key]: on ? list.filter((x) => x !== id) : [...list, id] };
    rerender({ focus: `[data-act="${act}"][data-id="${id}"]` });
  } else if (act === 'path-make') makePath();
  else if (act === 'path-again') {
    ps.path = { ...ps.path, result: null };
    goStep('path');
  } else if (act === 'path-practice') {
    // 帶著這條路的點選去描述頁；「留下守住界線」時，把剛才寫的描述也帶過去。
    const road = getPath(id);
    if (!road) return;
    ps.dims = { ...road.practice };
    ps.situation = id === 'stay' ? ps.path.note : '';
    ps.setup = null;
    ps.focus = '';
    goStep('describe');
  }
  else if (act === 'drill-full') {
    const drill = getDrill(ps.drill.id);
    ps.situation = drillSituation(drill);
    ps.dims = { relation: 'report', companion: drill.companion };
    ps.setup = null;
    ps.focus = '';
    goStep('describe');
  } else if (act === 'contribute-preview') contribute('preview');
  else if (act === 'contribute-save') contribute('save');
  else if (act === 'contribute-cancel') {
    ps.contribution = { state: 'rejected', message: '好的，這次不分享。' };
    rerender();
  }
  else if (act === 'retry-record') {
    const record = loadRecords(storage).find((r) => r.id === id);
    const setup = setupFromRecord(record);
    if (!setup) return;
    // 先設好重點，要先輸入邀請碼的那條路（pendingRetry）也會保留。
    ps.focus = focusFromFeedback(record.feedback);
    ps.prevChecks = checksDone(record.feedback?.checks);
    ps.situation = setup.situation;
    ps.dims = { ...setup.dims };
    if (!ps.codeOk) {
      ps.pendingRetry = setup;
      ps.step = 'intro';
      ps.notice = { kind: 'error', body: '先輸入邀請碼，就能用這個狀況再練一次。' };
      renderPractice();
      return window.scrollTo(0, 0);
    }
    ps.setup = setup;
    start();
  }
}

export function handlePracticeInput(event) {
  const field = event.target.dataset?.field;
  if (!field) return;
  if (field === 'draft') ps.draft = event.target.value;
  else if (field === 'situation') ps.situation = event.target.value;
  else if (field === 'drillAnswer' && ps.drill) ps.drill.answer = event.target.value;
  else if (field === 'pathNote') ps.path.note = event.target.value;
  const counter = view.querySelector(`[data-counter="${field}"]`);
  if (counter) counter.textContent = counter.textContent.replace(/^\d+/, String(charCount(event.target.value)));
  if (field === 'draft') {
    const send = view.querySelector('#pr-send');
    if (send) send.disabled = Boolean(ps.busy) || !ps.draft.trim();
  }
  if (field === 'drillAnswer') {
    const send = view.querySelector('#pr-drill-send');
    if (send) send.disabled = Boolean(ps.busy) || !ps.drill.answer.trim();
  }
  if (field === 'pathNote') {
    const make = view.querySelector('#pr-path-make');
    if (make) make.disabled = Boolean(ps.busy) || !isPathReady(ps.path);
  }
  if (field === 'situation') {
    const next = view.querySelector('#pr-brief');
    if (next) next.disabled = Boolean(ps.busy) || !isScenarioReady(ps.dims, ps.situation);
  }
}

export async function handlePracticeSubmit(event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  if (form.dataset.form === 'code') await enter();
  else if (form.dataset.form === 'say') await say();
  else if (form.dataset.form === 'drill') await answerDrill();
}

// 讓 Enter 送出、Shift+Enter 換行（手機鍵盤的換行鍵維持換行）。
export function handlePracticeKeydown(event) {
  if (event.target.id !== 'pr-say' || event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  if (window.matchMedia('(pointer: coarse)').matches) return;
  event.preventDefault();
  say();
}
