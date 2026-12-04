// 練習的上限與狀況卡欄位。前端畫面與後端提示都從這裡讀，避免兩邊說法不一致。
// 情境的維度（跟誰談、談什麼……）在 scenario.js。

export const MAX_TURNS = 12; // 一次對練主管最多說幾次話
export const MAX_CHARS = 500; // 每則訊息最多幾個字
export const MAX_SITUATION_CHARS = 600; // 描述狀況最多幾個字
export const MAX_BRIEF_CHARS = 300; // 狀況卡每一欄、刻意練重點、重點描述最多幾個字
export const MAX_SHORT_LINE_CHARS = 120; // 開場動作、快速題的反應這類短句的上限
export const MAX_OPENERS = 3; // 對練第一句可點選的開場說法數量
export const MAX_CARRY_CHARS = 120; // 「帶進真實對話」小抄每一句的上限

// 狀況卡的欄位：前端顯示順序、後端驗證與提示都用這份。
export const BRIEF_FIELDS = [
  { id: 'person', label: '他是什麼樣的人' },
  { id: 'state', label: '他現在可能在想什麼' },
  { id: 'blindSpot', label: '你可能沒注意到的事' },
  { id: 'risk', label: '開口前先確認' },
];


// 以「字」為單位計算長度（中文、emoji 都算一個字）。
export function charCount(text) {
  return [...String(text ?? '')].length;
}

// 回饋的檢查清單（2026-12-04 Adam：要有進步的感覺，但要客觀，不打分數）。
// 每一項是看得到的動作；做到了要引用使用者真的說過的話，對不上逐字稿就算還沒出現。
// id 會存進瀏覽器的練習紀錄，改名時保留舊 id。
export const CHECKS = [
  { id: 'fact', label: '說了具體看到的事實，而不是評價' },
  { id: 'feeling', label: '說出自己的感受或在意的事' },
  { id: 'ask', label: '問了他的想法或感受' },
  { id: 'listen', label: '接住他說的話（重述或回應他的感受）' },
  { id: 'next', label: '談到具體的下一步（約定，或你接下來會怎麼做）' },
];
export const CHECK_IDS = CHECKS.map((c) => c.id);

// 做到幾項；舊紀錄沒有檢查清單時回傳 null。
export function checksDone(checks) {
  return Array.isArray(checks) ? checks.filter((c) => c && c.done).length : null;
}

// 依點選現場寫的補充細節例子（2026-12-04 Adam）
export const MAX_HINTS = 3;
export const MAX_HINT_CHARS = 100;
