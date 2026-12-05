// 確認是真人（Turnstile，D-014）：後端通行證、API 重驗、只在正式網址啟用。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPass, handlePractice, humanCheckOn, signPass } from '../server/coach.js';
import { createApi } from '../public/src/practice.js';
import { createHuman, HUMAN_PASS_HEADER } from '../public/src/human.js';
import { createMockClient } from '../scripts/mock-claude.mjs';

const ENV = { ANTHROPIC_API_KEY: 'k', TURNSTILE_SECRET_KEY: 'secret' };
const req = (host, action, body, headers = {}) => new Request(`https://${host}/api/practice/${action}`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const HINTS = { dims: { relation: 'report', topic: 'delivery' } };
const verifyOk = async () => new Response(JSON.stringify({ success: true, hostname: 'emo.aixmoment.com' }));
const verifyNo = async () => new Response(JSON.stringify({ success: false }));
const run = (request, env = ENV, action, verifyFetch = verifyOk) => handlePractice(request, env, action, { makeClient: () => createMockClient(), verifyFetch });

test('只在正式網址而且有密鑰時啟用；預覽、本機、沒密鑰都不驗證', () => {
  assert.equal(humanCheckOn(ENV, req('emo.aixmoment.com', 'hints', {})), true);
  assert.equal(humanCheckOn(ENV, req('claude-x.emo-aixmoment.pages.dev', 'hints', {})), false);
  assert.equal(humanCheckOn(ENV, req('localhost', 'hints', {})), false);
  assert.equal(humanCheckOn({ ANTHROPIC_API_KEY: 'k' }, req('emo.aixmoment.com', 'hints', {})), false);
});

test('沒有通行證不能用 AI；Turnstile 通過換到通行證後就可以', async () => {
  const blocked = await run(req('emo.aixmoment.com', 'hints', HINTS), ENV, 'hints');
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).error, 'human_required');
  const failed = await run(req('emo.aixmoment.com', 'human', { token: 't' }), ENV, 'human', verifyNo);
  assert.equal(failed.status, 403);
  const got = await (await run(req('emo.aixmoment.com', 'human', { token: 't' }), ENV, 'human')).json();
  assert.ok(got.pass && got.expires > Date.now());
  const ok = await run(req('emo.aixmoment.com', 'hints', HINTS, { [HUMAN_PASS_HEADER]: got.pass }), ENV, 'hints');
  assert.equal(ok.status, 200);
  const forged = await run(req('emo.aixmoment.com', 'hints', HINTS, { [HUMAN_PASS_HEADER]: `${got.expires}.abc` }), ENV, 'hints');
  assert.equal(forged.status, 403);
  // 預覽不需要通行證
  assert.equal((await run(req('claude-x.emo-aixmoment.pages.dev', 'hints', HINTS), ENV, 'hints')).status, 200);
});

test('通行證過期或用別的密鑰簽的都不收', async () => {
  const now = 1_000_000;
  assert.equal(await checkPass('s', await signPass('s', now + 1000), now), true);
  assert.equal(await checkPass('s', await signPass('s', now - 1), now), false);
  assert.equal(await checkPass('s', await signPass('other', now + 1000), now), false);
  assert.equal(await checkPass('s', '', now), false);
});

test('前端：被拒（human_required）時重驗一次再送；不是正式網址就不驗證', async () => {
  let n = 0;
  const human = { pass: async () => `p${++n}`, reset() {} };
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push(init.headers[HUMAN_PASS_HEADER]);
    const ok = init.headers[HUMAN_PASS_HEADER] === 'p2';
    return new Response(JSON.stringify(ok ? { ok: true, examples: [] } : { error: 'human_required', message: 'x' }), { status: ok ? 200 : 403 });
  };
  const r = await createApi(fetchImpl, human).hints('', HINTS.dims);
  assert.equal(r.ok, true);
  assert.deepEqual(sent, ['p1', 'p2']);
  let exchanged = false;
  const off = createHuman({ exchange: async () => { exchanged = true; return {}; }, win: { location: { hostname: 'localhost' } }, storage: null });
  assert.equal(off.enabled, false);
  assert.equal(await off.pass(), '');
  assert.equal(exchanged, false);
});
