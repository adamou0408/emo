import { test } from 'node:test';
import assert from 'node:assert/strict';

import { VOICE_KEY, loadVoiceOn, pickVoice, saveVoiceOn, speakableText } from '../public/src/voice.js';

test('只挑本機的中文語音，台灣華語優先；沒有本機語音就不提供', () => {
  const remote = { lang: 'zh-TW', localService: false, name: 'online' };
  const cn = { lang: 'zh-CN', localService: true, name: 'cn' };
  const tw = { lang: 'zh-TW', localService: true, name: 'tw' };
  assert.equal(pickVoice([remote, cn, tw]), tw);
  assert.equal(pickVoice([remote, cn]), cn);
  assert.equal(pickVoice([remote, { lang: 'en-US', localService: true }]), null, '雲端語音會把文字送出去，不用');
});

test('念之前拿掉括號裡的動作', () => {
  assert.equal(speakableText('（嘆了口氣）好吧，我知道了。'), '好吧，我知道了。');
  assert.equal(speakableText('(笑) 真的嗎'), '真的嗎');
});

test('開關記在這台裝置', () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  assert.equal(loadVoiceOn(storage), false, '預設關');
  saveVoiceOn(storage, true);
  assert.equal(box.get(VOICE_KEY), 'true');
  assert.equal(loadVoiceOn(storage), true);
});
