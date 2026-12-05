// 使用者走到哪一步、每一步大約停留多久（2026-12-05 Adam 選，D-015）。
// 只記「次數」：哪一步有幾個人到、停留落在哪一級。不追蹤是誰（沒有編號、不用 cookie），不含任何寫的字。
// 這裡是步驟與停留分級的唯一來源：前端記錄、後端驗證（server/store.js 的 COUNT_KINDS）都從這裡讀。

// 會計數的畫面。chat3 是對練說到第 3 句（「結束對練，看回饋」變成主要按鈕的那一刻）。
export const JOURNEY_STEPS = ['intro', 'describe', 'brief', 'chat', 'chat3', 'feedback', 'drill', 'path'];

// 停留分級：1 分鐘內、1–3 分鐘、3–10 分鐘、10 分鐘以上。
export const DWELL_BUCKETS = ['lt1', '1to3', '3to10', 'gt10'];

export function dwellBucket(ms) {
  const min = ms / 60000;
  if (min < 1) return 'lt1';
  if (min < 3) return '1to3';
  if (min < 10) return '3to10';
  return 'gt10';
}

// 計數的種類：step＝到了這一步；dwell＝在這一步停多久後往下走；dwell_exit＝在這一步停多久後離開網頁。
const DWELL_KEYS = JOURNEY_STEPS.filter((s) => s !== 'chat3').flatMap((s) => DWELL_BUCKETS.map((b) => `${s}_${b}`));
export const JOURNEY_COUNTS = { step: JOURNEY_STEPS, dwell: DWELL_KEYS, dwell_exit: DWELL_KEYS };

// send(kind, key)：送出一筆計數（失敗就算了）。now：測試用。
export function createJourney(send, now = () => Date.now()) {
  let current = null;
  let since = 0;
  const reached = new Set(); // 同一次造訪，每一步只算一次「到了」
  const leave = (kind) => {
    if (current) send(kind, `${current}_${dwellBucket(now() - since)}`);
  };
  return {
    // 換畫面時呼叫；同一個畫面重畫不算。
    enter(step) {
      if (step === current || step === 'chat3' || !JOURNEY_STEPS.includes(step)) return;
      leave('dwell');
      current = step;
      since = now();
      if (!reached.has(step)) {
        reached.add(step);
        send('step', step);
      }
    },
    // 對練中的里程碑（例如說到第 3 句），只算一次。
    mark(step) {
      if (reached.has(step) || !JOURNEY_STEPS.includes(step)) return;
      reached.add(step);
      send('step', step);
    },
    // 關掉或離開網頁時呼叫。
    exit() {
      leave('dwell_exit');
      current = null;
    },
  };
}
