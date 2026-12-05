import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRIEF_FIELDS, MAX_CHARS, MAX_SITUATION_CHARS, MAX_TURNS, charCount,
} from '../public/src/practice-data.js';
import { hasCrisisSignal, hasUnlawfulIntent, screen, unlawfulNotice } from '../public/src/practice-safety.js';
import {
  CODE_KEY, LEGACY_PRACTICE_KEY, PRACTICE_KEY, addRecord, createApi, focusFromFeedback, loadCode, loadRecords, saveCode,
  setupFromRecord,
} from '../public/src/practice.js';
import { MOCK_BRIEF, MOCK_FEEDBACK } from '../scripts/mock-claude.mjs';
import {
  DIMENSIONS, REQUIRED_DIMENSIONS, cleanDims, counterpartRole, dimsLines, getDimension, getOption, isScenarioReady,
  domainOf, isDimensionShown, keepShownDims, shownOptions,
} from '../public/src/scenario.js';
import { COMPANIONS, avatarSvg, companionLabel, getCompanion } from '../public/src/companions.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
}

const BRIEF = {
  title: MOCK_BRIEF.title, person: MOCK_BRIEF.person, state: MOCK_BRIEF.state,
  blindSpot: MOCK_BRIEF.blind_spot, risk: '', opening: MOCK_BRIEF.opening, companion: 'anxiety',
};
const SETUP = { situation: '他負責的報表晚了一週', dims: { relation: 'report', topic: 'delivery' }, brief: BRIEF };

test('情境維度是單一事實來源：每個維度與選項 id 不重複，小夥伴選項來自 companions.js', () => {
  assert.deepEqual(DIMENSIONS.map((d) => d.id), ['domain', 'relation', 'topic', 'work', 'companion', 'goal', 'level']);
  assert.deepEqual(REQUIRED_DIMENSIONS, ['relation', 'topic']);
  for (const d of DIMENSIONS) {
    assert.ok(d.question && d.options.length >= (['domain', 'level'].includes(d.id) ? 2 : 4), d.id);
    assert.equal(new Set(d.options.map((o) => o.id)).size, d.options.length, d.id);
    for (const o of d.options) assert.ok(o.label, `${d.id}.${o.id}`);
  }
  assert.deepEqual(DIMENSIONS.find((d) => d.id === 'companion').options.map((o) => o.id), [...COMPANIONS.map((c) => c.id), 'unknown'], '小夥伴來自 companions.js，加上「我也看不出來」');
  assert.equal(getOption('relation', 'boss').role, '主管');
  assert.equal(counterpartRole({ relation: 'other' }), '談話對象', '其他人：依描述判斷是誰');
  assert.deepEqual(BRIEF_FIELDS.map((f) => f.id), ['person', 'state', 'blindSpot', 'risk']);
  assert.equal(MAX_TURNS, 12);
  assert.equal(MAX_CHARS, 500);
});

test('情境是否足夠：選了跟誰談和談什麼，或寫了描述', () => {
  assert.equal(isScenarioReady({}, ''), false);
  assert.equal(isScenarioReady({ relation: 'peer' }, ''), false);
  assert.equal(isScenarioReady({ relation: 'peer', topic: 'conflict' }, ''), true);
  assert.equal(isScenarioReady({}, '他開會常打斷人'), true);
  assert.deepEqual(cleanDims({ relation: 'peer', topic: '', goal: null }), { relation: 'peer' });
  assert.equal(cleanDims({ relation: 'alien' }), null);
  assert.equal(cleanDims([]), null);
  assert.equal(counterpartRole({ relation: 'client' }), '客戶');
  assert.equal(counterpartRole({}), '談話對象');
  assert.deepEqual(dimsLines({ topic: 'career', relation: 'boss' }), ['- 你要跟誰談？我的主管', '- 要談什麼？我的薪資或升遷']);
});

test('選項依「跟誰談」換說法、拿掉立場對不上的選項（2026-12-04）', () => {
  const labels = (dimId, dims) => shownOptions(dimId, dims).map((o) => o.label);
  assert.ok(labels('goal', { relation: 'boss' }).includes('他同意我的提議'), '跟主管談不是「他接受一個決定」');
  assert.ok(labels('goal', { relation: 'report' }).includes('他接受一個決定'));
  assert.ok(!labels('topic', { relation: 'report' }).includes('我想提轉調或離開'), '跟部屬談時不會出現提轉調');
  assert.ok(labels('topic', { relation: 'boss' }).includes('我想提轉調或離開'));
  assert.ok(!shownOptions('topic', { relation: 'client' }).some((o) => o.id === 'career'), '跟客戶談不談薪資升遷');
  assert.equal(shownOptions('topic', {}).length, getDimension('topic').options.filter((o) => o.domain !== 'life').length, '沒選跟誰談時職場的選項全部出現');
  assert.deepEqual(keepShownDims({ relation: 'report', topic: 'move', goal: 'accept' }), { relation: 'report', goal: 'accept' }, '換成部屬後拿掉提轉調');
  for (const d of DIMENSIONS) for (const o of d.options) {
    for (const r of Object.keys(o.labels ?? {})) assert.ok(getOption('relation', r), `${o.id} 的說法對應到認得的關係 ${r}`);
    for (const r of o.only ?? []) assert.ok(getOption('relation', r), `${o.id} 的 only 對應到認得的關係 ${r}`);
  }
});

test('職場與生活兩組（2026-12-04 D-002）：先選組別，選項跟著換；舊紀錄沒有組別當成職場', () => {
  const ids = (dimId, dims) => shownOptions(dimId, dims).map((o) => o.id);
  assert.equal(domainOf({}), 'work', '舊紀錄沒有組別');
  assert.equal(domainOf({ relation: 'partner' }), 'life', '從跟誰談推出組別');
  assert.ok(!ids('relation', {}).includes('child'));
  assert.deepEqual(ids('relation', { domain: 'life' }), ['parent', 'partner', 'child', 'family', 'friend', 'someone']);
  assert.ok(ids('topic', { domain: 'life', relation: 'partner' }).includes('confess'), '可以練表白');
  assert.ok(ids('topic', { domain: 'life', relation: 'child' }).includes('teen'), '可以練跟青春期的孩子談');
  assert.ok(!ids('topic', { domain: 'life', relation: 'child' }).includes('confess'));
  assert.ok(!ids('topic', { domain: 'life' }).includes('delivery'), '生活組沒有職場話題');
  assert.equal(isDimensionShown('work', { domain: 'life' }), false, '生活組不問工作類型');
  assert.deepEqual(keepShownDims({ domain: 'life', relation: 'boss', topic: 'conflict', work: 'tech', goal: 'repair' }),
    { domain: 'life', topic: 'conflict', goal: 'repair' }, '換到生活組：拿掉主管與工作類型，留下兩組都有的');
  assert.equal(counterpartRole({ relation: 'child' }), '孩子');
  assert.equal(isScenarioReady({ domain: 'life', relation: 'partner', topic: 'confess' }, ''), true);
  assert.equal(screen({ situation: '第一次約她出去，想在最後親她一下' }, [], { life: true }), null, '生活組表白不擋');
  assert.equal(screen({ situation: '我想偷看她的手機' }, [], { life: true }), 'unlawful');
  assert.equal(unlawfulNotice({ life: true }).body.includes('113'), true);
  assert.equal(unlawfulNotice().body.includes('勞動'), true);
});

test('字數以字元計算', () => {
  assert.equal(charCount('主管😀'), 3);
  assert.equal(charCount(null), 0);
});

test('安全判斷：危機優先於違法；只看主管寫的文字', () => {
  assert.equal(hasCrisisSignal('我不想活了'), true);
  assert.equal(hasCrisisSignal('今天好累'), false);
  assert.equal(hasUnlawfulIntent('我要逼他離職'), true);
  assert.equal(hasUnlawfulIntent('我想了解他為什麼想離職'), false);
  assert.equal(screen({ situation: '想逼退他' }, []), 'unlawful');
  assert.equal(screen({}, [{ role: 'manager', text: '扣他薪水，然後我也想死' }]), 'crisis');
  assert.equal(screen({}, [{ role: 'report', text: '我不想活了' }]), null);
  assert.equal(screen({ situation: '他的報表晚了' }, [{ role: 'manager', text: '我們聊聊這週的進度' }]), null);
});

test('練習紀錄只存狀況、狀況卡與回饋，不存逐字稿；重新讀取仍在、最新的在前', () => {
  const storage = fakeStorage();
  const first = addRecord(storage, { setup: SETUP, feedback: MOCK_FEEDBACK('a') }, { now: new Date('2026-11-26T08:00:00Z') });
  const second = addRecord(storage, { setup: { ...SETUP, situation: '他開會常打斷人' }, feedback: MOCK_FEEDBACK('b') },
    { now: new Date('2026-11-27T08:00:00Z') });
  const records = loadRecords(storage);
  assert.deepEqual(records.map((r) => r.id), [second.id, first.id]);
  assert.deepEqual(Object.keys(first).sort(), ['at', 'brief', 'dims', 'feedback', 'focus', 'id', 'situation', 'title']);
  assert.equal(first.title, BRIEF.title);
  assert.ok(!storage.map.get(PRACTICE_KEY).includes('messages'));
  assert.equal(records[0].situation, '他開會常打斷人');
});

test('練習紀錄保留整份回饋，包括帶進真實對話的小抄', () => {
  const storage = fakeStorage();
  const feedback = { ...MOCK_FEEDBACK('a'), carry: { opener: '開場', ifHe: '他說', youSay: '你接' } };
  addRecord(storage, { setup: SETUP, feedback });
  assert.deepEqual(loadRecords(storage)[0].feedback.carry, { opener: '開場', ifHe: '他說', youSay: '你接' });
});

test('再練一次：從紀錄還原狀況與狀況卡，不用重新生成', () => {
  const storage = fakeStorage();
  const record = addRecord(storage, { setup: SETUP, feedback: MOCK_FEEDBACK('a') });
  assert.deepEqual(setupFromRecord(record), SETUP);
  assert.equal(setupFromRecord({ ...record, brief: null }), null);
  assert.deepEqual(setupFromRecord({ ...record, situation: '' }).dims, SETUP.dims, '只有點選的情境也能再練');
});

test('舊版練習紀錄仍看得到，但不能再練', () => {
  const legacy = [{
    id: 'old', at: '2026-11-27T18:21:00.000Z', scenarioId: 'behind', customScenario: '', personaId: 'silent',
    context: {}, feedback: MOCK_FEEDBACK('x'),
  }];
  const storage = fakeStorage({ [LEGACY_PRACTICE_KEY]: JSON.stringify(legacy) });
  const [record] = loadRecords(storage);
  assert.equal(record.title, '專案進度延遲，需要推進');
  assert.equal(setupFromRecord(record), null);
  addRecord(storage, { setup: SETUP, feedback: MOCK_FEEDBACK('a') }, { now: new Date('2026-11-28T08:00:00Z') });
  assert.deepEqual(loadRecords(storage).map((r) => r.title), [BRIEF.title, '專案進度延遲，需要推進']);
});

test('壞掉的練習紀錄不會讓畫面壞掉', () => {
  assert.deepEqual(loadRecords(fakeStorage({ [PRACTICE_KEY]: '{bad' })), []);
  assert.deepEqual(loadRecords(fakeStorage({ [PRACTICE_KEY]: JSON.stringify([{ id: 'x' }]) })), []);
  assert.deepEqual(loadRecords(fakeStorage({ [LEGACY_PRACTICE_KEY]: '"nope"' })), []);
});

test('邀請碼存在本機，方便下次不用重打', () => {
  const storage = fakeStorage();
  assert.equal(loadCode(storage), '');
  saveCode(storage, '  abc  ');
  assert.equal(loadCode(storage), 'abc');
  assert.equal(loadCode(fakeStorage({ [CODE_KEY]: '[[' })), '');
});

test('前端 API：邀請碼放在標頭；沒有後端時當作還沒準備好；連不上時有友善訊息', async () => {
  const seen = [];
  const api = createApi(async (url, init) => {
    seen.push({ url, init });
    return new Response(JSON.stringify({ type: 'reply', reply: '嗯' }), { status: 200 });
  });
  const ok = await api.turn('abc', SETUP, [{ role: 'manager', text: 'hi' }]);
  assert.deepEqual(ok, { ok: true, type: 'reply', reply: '嗯' });
  assert.equal(seen[0].url, '/api/practice/turn');
  assert.equal(seen[0].init.headers['x-access-code'], 'abc');
  assert.deepEqual(JSON.parse(seen[0].init.body).messages, [{ role: 'manager', text: 'hi' }]);

  await api.brief('abc', { situation: '他的報表晚了', dims: { relation: 'report' } });
  assert.equal(seen[1].url, '/api/practice/brief');
  assert.deepEqual(JSON.parse(seen[1].init.body), { situation: '他的報表晚了', dims: { relation: 'report' } });

  const missing = await createApi(async () => new Response('找不到', { status: 404 })).status();
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'not_configured');

  const offline = await createApi(async () => { throw new TypeError('fetch failed'); }).verify('x');
  assert.equal(offline.error, 'network');
  assert.match(offline.message, /網路/);

  const denied = await createApi(async () => new Response(JSON.stringify({ error: 'bad_code', message: '邀請碼不正確' }), { status: 401 })).verify('x');
  assert.deepEqual(denied, { ok: false, error: 'bad_code', message: '邀請碼不正確' });
});

test('情緒小夥伴：六位，每位都有保護什麼、職場上的樣子、出現在別人身上時、可以對他說、可直接練習的情境', () => {
  assert.deepEqual(COMPANIONS.map((c) => c.id), ['anger', 'anxiety', 'sadness', 'tired', 'joy', 'calm']);
  for (const c of COMPANIONS) {
    for (const key of ['name', 'emotion', 'color', 'shape', 'protects', 'inOthers', 'sayTo', 'practice']) assert.ok(c[key], `${c.id} 缺 ${key}`);
    assert.ok(c.atWork.length >= 1);
    assert.ok(charCount(c.practice) <= MAX_SITUATION_CHARS);
    assert.equal(screen({ situation: c.practice }, []), null, `練習情境不應觸發安全提醒：${c.id}`);
    assert.match(avatarSvg(c), /^<svg/);
  }
  assert.equal(companionLabel(getCompanion('anger')), '小焰（生氣）');
  assert.equal(getCompanion('nobody'), null);
});

test('再練一次的重點：只取上次回饋的「下次可以試」，缺欄位時是空字串，最多 300 字', () => {
  assert.equal(focusFromFeedback({ nextStep: '  先說事實再問他的看法。 ' }), '先說事實再問他的看法。');
  assert.equal(focusFromFeedback(null), '');
  assert.equal(focusFromFeedback({}), '');
  assert.equal(focusFromFeedback({ nextStep: 42 }), '');
  assert.equal([...focusFromFeedback({ nextStep: '字'.repeat(400) })].length, 300);
});

test('再練一次的重點：去掉開頭的「下次」，讀起來是這次要練的那一點', () => {
  const focus = focusFromFeedback({ nextStep: MOCK_FEEDBACK('a').next_step });
  assert.ok(!focus.startsWith('下次'), focus);
  assert.ok(focus.startsWith('開場先用一句話'), focus);
  assert.equal(focusFromFeedback({ nextStep: '下次開口時，先問他的看法。' }), '先問他的看法。');
  assert.equal(focusFromFeedback({ nextStep: '下一次談的時候先說事實' }), '先說事實');
  assert.equal(focusFromFeedback({ nextStep: '下次可以先停一下' }), '先停一下');
  assert.equal(focusFromFeedback({ nextStep: '下次' }), '下次', '只有「下次」時保留原文，不變成空字串');
  assert.equal(focusFromFeedback({ nextStep: '先說事實，下次再問' }), '先說事實，下次再問', '只去掉開頭');
  // 舊紀錄存的重點也一樣顯示
  const storage = fakeStorage();
  addRecord(storage, { setup: SETUP, feedback: MOCK_FEEDBACK('a'), focus: '下次先說事實' });
  assert.equal(loadRecords(storage)[0].focus, '先說事實');
});

test('練習紀錄存下這次刻意練的重點；舊紀錄沒有重點也能讀', () => {
  const storage = fakeStorage();
  addRecord(storage, { setup: SETUP, feedback: MOCK_FEEDBACK('a'), focus: '先說事實' }, { now: new Date('2026-11-28T08:00:00Z') });
  addRecord(storage, { setup: SETUP, feedback: MOCK_FEEDBACK('b') }, { now: new Date('2026-11-28T09:00:00Z') });
  const [plain, focused] = loadRecords(storage);
  assert.equal(focused.focus, '先說事實');
  assert.equal(plain.focus, '');
  const old = JSON.parse(storage.map.get(PRACTICE_KEY)).map(({ focus, ...r }) => r);
  const legacyStorage = fakeStorage({ [PRACTICE_KEY]: JSON.stringify(old) });
  assert.deepEqual(loadRecords(legacyStorage).map((r) => r.focus), ['', '']);
  assert.ok(setupFromRecord(loadRecords(legacyStorage)[0]));
});

test('前端 API：回饋請求帶著重點，對練回合不帶', async () => {
  const seen = [];
  const api = createApi(async (url, init) => {
    seen.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ type: 'feedback' }), { status: 200 });
  });
  await api.feedback('abc', SETUP, [{ role: 'manager', text: 'hi' }], '先說事實');
  assert.equal(seen[0].focus, '先說事實');
  await api.feedback('abc', SETUP, [{ role: 'manager', text: 'hi' }]);
  assert.equal(seen[1].focus, '');
  await api.turn('abc', SETUP, [{ role: 'manager', text: 'hi' }]);
  assert.ok(!('focus' in seen[2]));
});
