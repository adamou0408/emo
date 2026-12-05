// 把他的回覆念出來（2026-12-04 Adam：想用聲音練習，例如開車時）。
// 2026-12-05 D-006：只在你用說的那句之後念；打字送出的不念。每句他說的話都可以「再聽一次」。
// 只用手機或電腦「本機」的語音（speechSynthesis 且 voice.localService 為 true），文字不會送到第三方；
// 找不到本機的中文語音就不提供這個開關。你說的話仍用鍵盤上的麥克風（聽寫），這裡不錄音。
// 之後若要做免手動模式：全程只靠聲音、不用看畫面，回饋等停好車再看（Adam 2026-12-04 決定）。

export const VOICE_KEY = 'emo.voice.v1';

const synth = () => (typeof globalThis.speechSynthesis === 'object' ? globalThis.speechSynthesis : null);

// 挑本機的中文語音：台灣華語優先，其次其他中文。
export function pickVoice(voices = []) {
  const local = voices.filter((v) => v && v.localService && /^zh/i.test(v.lang ?? ''));
  return local.find((v) => /zh[-_]TW/i.test(v.lang)) ?? local.find((v) => /hant/i.test(v.lang)) ?? local[0] ?? null;
}

// 念之前拿掉括號裡的動作或表情，例如「（嘆氣）」。
export function speakableText(text) {
  return String(text ?? '').replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, ' ').trim();
}

export function voiceAvailable() {
  const s = synth();
  return Boolean(s && pickVoice(s.getVoices()));
}

// 有些瀏覽器的語音清單是非同步載入的，載入後呼叫 callback 讓畫面重畫一次。
export function onVoicesReady(callback) {
  const s = synth();
  if (!s || typeof s.addEventListener !== 'function') return;
  s.addEventListener('voiceschanged', callback, { once: true });
}

export function speak(text) {
  const s = synth();
  const voice = s && pickVoice(s.getVoices());
  const words = speakableText(text);
  if (!voice || !words) return false;
  s.cancel();
  const u = new SpeechSynthesisUtterance(words);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 1;
  s.speak(u);
  return true;
}

export function stopSpeaking() {
  synth()?.cancel();
}

export function loadVoiceOn(storage) {
  try {
    return JSON.parse(storage.getItem(VOICE_KEY) ?? 'false') === true;
  } catch {
    return false;
  }
}

// 有沒有問過「要不要念出他的回覆」（2026-12-05 D-006：第一次用說的時問一次，之後記住）。
export function voiceAsked(storage) {
  try {
    return storage.getItem(VOICE_KEY) !== null;
  } catch {
    return true;
  }
}

// 把「（他抱著筆電坐下）主管，是要談報表的事嗎？」拆成動作與說的話，畫面上動作用小字。
export function splitStage(text) {
  const raw = String(text ?? '');
  const acts = [...raw.matchAll(/[（(]([^）)]*)[）)]/g)].map((m) => m[1].trim()).filter(Boolean);
  return { act: acts.join('，'), words: speakableText(raw) };
}

export function saveVoiceOn(storage, on) {
  storage.setItem(VOICE_KEY, JSON.stringify(Boolean(on)));
}

// ---------- 用說的（2026-12-04 Adam：每句都要叫出鍵盤再按麥克風太麻煩）----------
// 網頁上的麥克風按鈕，用瀏覽器內建的語音辨識（SpeechRecognition）。聲音由手機或瀏覽器轉成文字，
// 可能經過 Apple 或 Google；本站伺服器收不到聲音，只收到轉好的文字（跟打字一樣）。隱私說明有寫。
// 兩種模式（Adam 2026-12-04：辨識常有錯，要能先看過、刪掉重說）：
//   review：說完放進輸入框，自己看過再按送出，可以「重說」（預設）
//   auto：說完停頓一下就自動送出，聽錯了可以用「收回這句」

export const MIC_KEY = 'emo.mic.v1';
export const MIC_MODES = ['review', 'auto'];

const Recognition = () => globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;

export function micAvailable() {
  return Boolean(Recognition());
}

export function loadMicMode(storage) {
  try {
    const mode = JSON.parse(storage.getItem(MIC_KEY) ?? '"review"');
    return MIC_MODES.includes(mode) ? mode : 'review';
  } catch {
    return 'review';
  }
}

export function saveMicMode(storage, mode) {
  storage.setItem(MIC_KEY, JSON.stringify(MIC_MODES.includes(mode) ? mode : 'review'));
}

// 把辨識結果接成一段文字（含還在辨識中的部分）。
export function transcriptFrom(results) {
  return Array.from(results ?? [], (r) => r?.[0]?.transcript ?? '').join('').trim();
}

// 開始聽：onText(目前聽到的文字)、onEnd(最後的文字, 錯誤代碼或 '')。回傳停止的函式。
export function listen({ onText, onEnd, lang = 'zh-TW' }) {
  const R = Recognition();
  if (!R) {
    onEnd('', 'unsupported');
    return () => {};
  }
  stopSpeaking(); // 他的回覆還在念時先停，免得被收進去
  const rec = new R();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false; // 停頓一下就結束
  let text = '';
  let error = '';
  rec.onresult = (event) => {
    text = transcriptFrom(event.results);
    onText?.(text);
  };
  rec.onerror = (event) => { error = event?.error || 'error'; };
  rec.onend = () => onEnd?.(text, text ? '' : error || 'no-speech');
  rec.start();
  return () => rec.stop();
}
