// 找到自己的路（D-001）：輸入整理、後端端點、解析、瀏覽器紀錄。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PATHS, PATH_IDS, VALUES, cleanPathInput, isPathReady } from '../public/src/self-path.js';
import { PATH_KEY, addPathRecord, loadPathRecords } from '../public/src/practice.js';
import { buildPathRequest, buildPathSystem, handlePractice, parsePath } from '../server/coach.js';
import { MOCK_PATH, createMockClient } from '../scripts/mock-claude.mjs';
import { cleanDims } from '../public/src/scenario.js';

const ENV = { ANTHROPIC_API_KEY: 'sk-test' };
const jsonReply = (obj) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(obj) }] });

async function call(body, override) {
  const calls = [];
  const request = new Request('https://x/api/practice/path', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const response = await handlePractice(request, ENV, 'path', { makeClient: () => createMockClient({ calls, override }) });
  return { status: response.status, data: await response.json(), calls };
}

test('四條路與在意的事是單一事實來源：id 不重複，練習的點選都是認得的選項', () => {
  assert.deepEqual(PATH_IDS, ['stay', 'adjust', 'transfer', 'outside']);
  assert.equal(new Set(VALUES.map((v) => v.id)).size, VALUES.length);
  for (const p of PATHS) assert.deepEqual(cleanDims(p.practice), p.practice, `${p.id} 的點選要是 scenario.js 認得的選項`);
});

test('輸入整理：只留認得的 id、不重複、最多 3 個；選一個或寫幾句就能整理', () => {
  assert.deepEqual(cleanPathInput({ companions: ['anger', 'anger', 'tired'], values: [], note: ' 有事 ' }), { companions: ['anger', 'tired'], values: [], note: '有事' });
  assert.equal(cleanPathInput({ companions: ['alien'] }), null);
  assert.equal(cleanPathInput({ values: 'respect' }), null);
  assert.equal(cleanPathInput({ note: 42 }), null);
  assert.equal(cleanPathInput({ values: ['respect', 'growth', 'time', 'fairness'] }).values.length, 3);
  assert.equal(isPathReady({ companions: [], values: [], note: '' }), false);
  assert.equal(isPathReady({ values: ['growth'] }), true);
  assert.equal(isPathReady({ note: '想換位置' }), true);
});

test('提示：不排名、不勸留也不勸走，四條路都寫，轉調離職提醒程序', () => {
  const system = buildPathSystem();
  assert.match(system, /不排名、不推薦/);
  assert.match(system, /不貼標籤/);
  for (const p of PATHS) assert.ok(system.includes(p.label));
  assert.match(system, /人資/);
  assert.match(system, /"crisis"/);
  const req = buildPathRequest({ companions: ['anger'], values: ['respect'], note: '開會常被當眾否定' });
  assert.equal(req.output_config.effort, 'medium');
  assert.match(req.messages[0].content, /小焰（生氣）/);
  assert.match(req.messages[0].content, /被尊重/);
  assert.match(req.messages[0].content, /開會常被當眾否定/);
});

test('解析：四條路依固定順序排；缺一條就不算數', () => {
  const { result } = parsePath(jsonReply({ signal: 'none', ...MOCK_PATH }));
  assert.deepEqual(result.paths.map((p) => p.id), PATH_IDS);
  assert.ok(result.inHand.length >= 1 && result.smallStep);
  assert.throws(() => parsePath(jsonReply({ signal: 'none', ...MOCK_PATH, paths: MOCK_PATH.paths.slice(1) })), { code: 'upstream' });
  assert.deepEqual(parsePath(jsonReply({ signal: 'crisis', cares: '', in_hand: [], let_go: [], paths: [], small_step: '' })), { signal: 'crisis' });
});

test('path 端點：回傳整理結果；沒選也沒寫、或描述有危機字詞時不呼叫 AI', async () => {
  const ok = await call({ companions: ['anger'], values: ['growth'], note: '' });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.type, 'path');
  assert.equal(ok.data.result.paths.length, 4);
  const empty = await call({ companions: [], values: [], note: ' ' });
  assert.equal(empty.status, 400);
  assert.equal(empty.calls.length, 0);
  const crisis = await call({ note: '我壓力大到不想活了' });
  assert.equal(crisis.data.type, 'crisis');
  assert.equal(crisis.calls.length, 0);
  const aiFlag = await call({ note: '很累' }, () => jsonReply({ signal: 'crisis', cares: '', in_hand: [], let_go: [], paths: [], small_step: '' }));
  assert.equal(aiFlag.data.type, 'crisis');
});

test('紀錄：只存在瀏覽器，最新的在前，壞掉的資料略過', () => {
  const map = new Map();
  const storage = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
  const { result } = parsePath(jsonReply({ signal: 'none', ...MOCK_PATH }));
  addPathRecord(storage, { input: { values: ['growth'] }, result }, { now: new Date('2026-12-01T00:00:00Z') });
  addPathRecord(storage, { input: { companions: ['tired'] }, result }, { now: new Date('2026-12-02T00:00:00Z') });
  const list = loadPathRecords(storage);
  assert.equal(list.length, 2);
  assert.equal(list[0].input.companions[0], 'tired');
  map.set(PATH_KEY, JSON.stringify([{ id: 'x' }, ...JSON.parse(map.get(PATH_KEY))]));
  assert.equal(loadPathRecords(storage).length, 2);
});
