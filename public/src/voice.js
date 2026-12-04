// 把他的回覆念出來（2026-12-04 Adam：想用聲音練習，例如開車時）。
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

export function saveVoiceOn(storage, on) {
  storage.setItem(VOICE_KEY, JSON.stringify(Boolean(on)));
}
