// 確認是真人（Cloudflare Turnstile，2026-12-05 Adam 建金鑰，D-014）。
// 擋的是程式大量呼叫 AI 把花費撞到上限；使用者通常感覺不到，偶爾要點一下。
// 只在正式網址啟用（小工具的主機只登記了 emo.aixmoment.com）；預覽、本機不驗證。
// 流程：要用 AI 前先取得 Turnstile token → 後端 POST human 換一張約 1 小時的通行證 → 之後每次呼叫帶 x-human-pass。

export const TURNSTILE_SITE_KEY = '0x4AAAAAAGhSkrn2BY7E-15L'; // 網站金鑰是公開的；密鑰只在 Cloudflare 的 TURNSTILE_SECRET_KEY
export const TURNSTILE_HOST = 'emo.aixmoment.com';
export const HUMAN_PASS_HEADER = 'x-human-pass';
export const HUMAN_PASS_MINUTES = 60;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const KEY = 'emo.human.v1';

// exchange(token) → { ok, pass, expires }（呼叫後端 human 路由）。
export function createHuman({ exchange, win = globalThis.window, storage = globalThis.sessionStorage, now = () => Date.now() } = {}) {
  const enabled = win?.location?.hostname === TURNSTILE_HOST;
  let cached = null;
  try { cached = JSON.parse(storage?.getItem(KEY) ?? 'null'); } catch { cached = null; }
  let widget = null;
  let waiting = null;
  let loading = null;

  const loadScript = () => {
    if (win.turnstile) return Promise.resolve();
    loading ??= new Promise((resolve, reject) => {
      const s = win.document.createElement('script');
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { loading = null; reject(new Error('turnstile')); };
      win.document.head.append(s);
    });
    return loading;
  };

  const settle = (token) => {
    const done = waiting;
    waiting = null;
    done?.(token);
  };

  async function token() {
    await loadScript();
    const got = new Promise((resolve) => { waiting = resolve; });
    if (widget === null) {
      // 需要點一下時，小工具上方加一句說明（before/after-interactive-callback 切換）。
      const wrap = win.document.createElement('div');
      wrap.id = 'human-check';
      wrap.className = 'human-check';
      wrap.hidden = true;
      const label = win.document.createElement('p');
      label.textContent = '請點一下，確認你是真人';
      const box = win.document.createElement('div');
      wrap.append(label, box);
      win.document.body.append(wrap);
      widget = win.turnstile.render(box, {
        sitekey: TURNSTILE_SITE_KEY,
        appearance: 'interaction-only', // 需要點一下時才出現
        language: 'zh-tw',
        callback: (t) => { wrap.hidden = true; settle(t); },
        // 出錯時 Turnstile 會自己重試，這裡不放棄；等不到就由下面的時間上限收尾。
        'error-callback': () => true,
        'before-interactive-callback': () => { wrap.hidden = false; },
        'after-interactive-callback': () => { wrap.hidden = true; },
      });
    } else {
      win.turnstile.reset(widget);
    }
    const timer = new Promise((resolve) => win.setTimeout(() => resolve(''), 120_000));
    const t = await Promise.race([got, timer]);
    if (waiting) settle('');
    return t;
  }

  return {
    enabled,
    // 拿目前有效的通行證；沒有就跑一次驗證。不啟用或拿不到時回空字串（後端會再擋）。
    async pass() {
      if (!enabled) return '';
      if (cached?.pass && cached.expires - now() > 60_000) return cached.pass;
      let t = '';
      try { t = await token(); } catch { t = ''; }
      if (!t) return '';
      const r = await exchange(t);
      if (!r?.ok || !r.pass) return '';
      cached = { pass: r.pass, expires: Number(r.expires) || now() + HUMAN_PASS_MINUTES * 60_000 };
      try { storage?.setItem(KEY, JSON.stringify(cached)); } catch { /* 存不了就每次重驗 */ }
      return cached.pass;
    },
    reset() {
      cached = null;
      try { storage?.removeItem(KEY); } catch { /* 略過 */ }
    },
  };
}
