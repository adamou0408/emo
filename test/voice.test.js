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

import { MIC_KEY, listen, loadMicMode, saveMicMode, transcriptFrom } from '../public/src/voice.js';

test('用說的：預設先讓我看；模式記在這台裝置', () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  assert.equal(loadMicMode(storage), 'review', '辨識可能有錯，預設先看過再送');
  saveMicMode(storage, 'auto');
  assert.equal(box.get(MIC_KEY), '"auto"');
  assert.equal(loadMicMode(storage), 'auto');
  saveMicMode(storage, 'weird');
  assert.equal(loadMicMode(storage), 'review');
});

test('辨識結果接成一段文字；瀏覽器不支援時回報 unsupported', () => {
  assert.equal(transcriptFrom([[{ transcript: '我想先' }], [{ transcript: '聽聽你的想法' }]]), '我想先聽聽你的想法');
  let ended = null;
  listen({ onEnd: (text, error) => { ended = { text, error }; } });
  assert.deepEqual(ended, { text: '', error: 'unsupported' });
});
