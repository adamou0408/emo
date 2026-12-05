// 練習的前端邏輯：練習紀錄、邀請碼、呼叫後端。不碰 DOM。
// 練習紀錄只存點選的情境、狀況描述、狀況卡與回饋，不存對話逐字稿，而且只存在這台裝置的瀏覽器。

import { BRIEF_FIELDS, MAX_BRIEF_CHARS } from './practice-data.js';
import { cleanDims, isScenarioReady } from './scenario.js';
import { PATH_IDS, cleanPathInput } from './self-path.js';
import { HUMAN_PASS_HEADER } from './human.js';

export const PRACTICE_KEY = 'emo.practice.v2';
export const LEGACY_PRACTICE_KEY = 'emo.practice.v1';
export const CODE_KEY = 'emo.practice.code.v1';
export const PATH_KEY = 'emo.path.v1'; // 「找到自己的路」整理過的卡，只存在這台裝置
const MAX_RECORDS = 50;

// 舊版（固定情境清單）留下的紀錄：只顯示，不能再練。
const LEGACY_TITLES = {
  behind: '專案進度延遲，需要推進',
  stretch: '交辦超出對方能力的工作',
  feedback: '給需要改進的回饋',
  resign: '部屬提離職',
  senior: '資深部屬不服指揮',
};

function readJson(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

const isText = (v) => typeof v === 'string' && v.trim().length > 0;

export function isValidBrief(brief) {
  return Boolean(brief && typeof brief === 'object' && isText(brief.title) && isText(brief.opening)
    && BRIEF_FIELDS.every((f) => typeof brief[f.id] === 'string'));
}

// 「下次可以試」帶到這次練時，就是「這次刻意練」：去掉開頭的「下次」，免得時間點打架。
export function cleanFocus(text) {
  if (typeof text !== 'string') return '';
  const trimmed = text.trim();
  const stripped = trimmed.replace(/^下一?次(開口時|談的時候|可以)?[，,、：:\s]*/u, '').trim();
  return [...(stripped || trimmed)].slice(0, MAX_BRIEF_CHARS).join('');
}

// 「再練一次」帶著上次「下次可以試」的那一點（只帶這一句，不帶整份回饋）。
export function focusFromFeedback(fb) {
  return cleanFocus(fb?.nextStep);
}

function isValidRecord(r) {
  return r && typeof r.id === 'string' && typeof r.at === 'string' && isText(r.title)
    && r.feedback && typeof r.feedback === 'object';
}

function fromLegacy(r) {
  if (!r || typeof r.id !== 'string' || typeof r.at !== 'string' || !r.feedback) return null;
  return {
    id: r.id,
    at: r.at,
    title: LEGACY_TITLES[r.scenarioId] ?? '自己描述的情境',
    situation: typeof r.customScenario === 'string' ? r.customScenario : '',
    dims: {},
    brief: null,
    feedback: r.feedback,
  };
}

export function loadRecords(storage) {
  const current = readJson(storage, PRACTICE_KEY, []);
  const legacy = readJson(storage, LEGACY_PRACTICE_KEY, []);
  const all = [
    ...(Array.isArray(current) ? current : []),
    ...(Array.isArray(legacy) ? legacy.map(fromLegacy) : []),
  ];
  return all.filter(isValidRecord)
    .map((r) => ({ ...r, focus: cleanFocus(r.focus) }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

// focus 是這次刻意練的那一點，來自上次已經存下的回饋，不是逐字稿。
export function addRecord(storage, { setup, feedback, focus = '' }, { now = new Date(), rng = Math.random } = {}) {
  const at = now.toISOString();
  const record = {
    id: `${at}-${Math.floor(rng() * 1e9).toString(36)}`,
    at,
    title: setup.brief.title,
    situation: setup.situation,
    dims: { ...(setup.dims ?? {}) },
    brief: { ...setup.brief },
    feedback,
    focus: typeof focus === 'string' ? focus : '',
  };
  const current = readJson(storage, PRACTICE_KEY, []);
  const records = [record, ...(Array.isArray(current) ? current : []).filter(isValidRecord)].slice(0, MAX_RECORDS);
  storage.setItem(PRACTICE_KEY, JSON.stringify(records));
  return record;
}

// 從紀錄還原練習設定，用來「再練一次」。舊版紀錄沒有狀況卡，回傳 null。
export function setupFromRecord(record) {
  if (!record || !isValidBrief(record.brief)) return null;
  const dims = cleanDims(record.dims) ?? {};
  const situation = typeof record.situation === 'string' ? record.situation : '';
  if (!isScenarioReady(dims, situation)) return null;
  return { situation, dims, brief: { ...record.brief } };
}

// ---------- 找到自己的路 ----------

function isValidPathRecord(r) {
  return r && typeof r.id === 'string' && typeof r.at === 'string' && r.result && typeof r.result.cares === 'string'
    && Array.isArray(r.result.paths) && r.result.paths.every((p) => PATH_IDS.includes(p?.id));
}

export function loadPathRecords(storage) {
  const list = readJson(storage, PATH_KEY, []);
  return (Array.isArray(list) ? list : []).filter(isValidPathRecord).sort((a, b) => b.at.localeCompare(a.at));
}

// 存下點選的內容、選填的描述與整理結果；不存在伺服器。
export function addPathRecord(storage, { input, result }, { now = new Date(), rng = Math.random } = {}) {
  const at = now.toISOString();
  const record = { id: `${at}-${Math.floor(rng() * 1e9).toString(36)}`, at, input: cleanPathInput(input) ?? {}, result };
  storage.setItem(PATH_KEY, JSON.stringify([record, ...loadPathRecords(storage)].slice(0, MAX_RECORDS)));
  return record;
}

export function loadCode(storage) {
  const code = readJson(storage, CODE_KEY, '');
  return typeof code === 'string' ? code : '';
}

export function saveCode(storage, code) {
  storage.setItem(CODE_KEY, JSON.stringify(String(code ?? '').trim()));
}

// ---------- 呼叫後端 ----------

const NETWORK_MESSAGE = '連不上伺服器，請確認網路後再試一次。';

async function request(fetchImpl, path, { method = 'POST', code, body, signal, keepalive = false, pass = '' } = {}) {
  let response;
  try {
    response = await fetchImpl(`/api/practice/${path}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(code ? { 'x-access-code': code } : {}),
        ...(pass ? { [HUMAN_PASS_HEADER]: pass } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      ...(signal ? { signal } : {}),
      ...(keepalive ? { keepalive: true } : {}),
    });
  } catch {
    if (signal?.aborted) return { ok: false, error: 'aborted', message: '' };
    return { ok: false, error: 'network', message: NETWORK_MESSAGE };
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!data || typeof data !== 'object') {
    // 例如本機沒有後端、或 Functions 沒有部署：當作還沒準備好。
    return { ok: false, error: response.status === 404 ? 'not_configured' : 'network', message: NETWORK_MESSAGE };
  }
  if (!response.ok) return { ok: false, error: data.error ?? 'unknown', message: data.message ?? NETWORK_MESSAGE };
  return { ok: true, ...data };
}

// human：human.js 的 createHuman（正式網址確認是真人）。要用 AI 的呼叫先帶通行證；
// 通行證過期或被拒（human_required）時重驗一次再送。
export function createApi(fetchImpl = (...args) => fetch(...args), human = null) {
  const ai = async (path, opts) => {
    const first = await request(fetchImpl, path, { ...opts, pass: await human?.pass() ?? '' });
    if (first.ok || first.error !== 'human_required' || !human) return first;
    human.reset();
    return request(fetchImpl, path, { ...opts, pass: await human.pass() });
  };
  return {
    status: () => request(fetchImpl, 'status', { method: 'GET' }),
    verify: (code) => request(fetchImpl, 'verify', { code }),
    brief: (code, { situation, dims }) => ai('brief', { code, body: { situation, dims } }),
    // signal：使用者在他回覆前按「收回這句」時取消請求。
    turn: (code, setup, messages, { signal } = {}) => ai('turn', { code, body: { setup, messages }, signal }),
    feedback: (code, setup, messages, focus = '') => ai('feedback', { code, body: { setup, messages, focus } }),
    hints: (code, dims) => ai('hints', { code, body: { dims } }),
    path: (code, { companions, values, note }) => ai('path', { code, body: { companions, values, note } }),
    drill: (code, drillId, answer) => ai('drill', { code, body: { drillId, answer } }),
    contributePreview: (code, { situation, dims }) => ai('contribute', { code, body: { mode: 'preview', situation, dims } }),
    contributeSave: (code, scenario, hisCompanion, yourCompanion) => ai('contribute', {
      code, body: { mode: 'save', scenario, hisCompanion, yourCompanion },
    }),
    // 正式網址確認是真人：Turnstile token 換通行證（human.js）。
    human: (token) => request(fetchImpl, 'human', { body: { token } }),
    // 圖鑑頁「說中我了」：不需要邀請碼。
    resonate: (companionId) => request(fetchImpl, 'count', { body: { kind: 'resonate', key: companionId } }),
    // 走到哪一步、停多久（journey.js，D-015）：只送種類與分級，keepalive 讓關掉網頁時也送得出去。
    journey: (kind, key) => request(fetchImpl, 'count', { body: { kind, key }, keepalive: true }),
  };
}
