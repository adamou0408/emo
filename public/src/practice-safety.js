// 安全判斷：危機訊號與可能違法的處理方式。
// 前端在開始對練前先看一次，後端每次呼叫 AI 前再看一次（不信任前端）。
// 關鍵字只是第一層；AI 也會回報它判斷到的訊號（見 server/coach.js）。

const CRISIS_PATTERNS = [
  /自殺/, /想死/, /不想活/, /活不下去/, /輕生/, /尋死/, /結束(自己的)?生命/, /了結自己/,
  /自殘/, /割腕/, /跳樓/, /傷害自己/, /燒炭/,
  /suicid/i, /kill (my|him|her)self/i, /end my life/i, /self[- ]?harm/i,
];

// 職場與生活都適用的。
const UNLAWFUL_COMMON = [
  /性騷擾/, /毛手毛腳/,
  /(恐嚇|威脅)(他|她|對方|你)/,
];

// 職場：勞動法規。「(摸|親)(他|她)」只放在職場，生活組的表白、伴侶情境會自然提到。
const UNLAWFUL_WORK = [
  /逼退/,
  /逼(他|她|對方|你)?(主動)?(離職|辭職|走人|自己走|自己辭)/,
  /(讓|叫)(他|她|對方|你)自己(辭職|離職|走)/,
  /扣(他|她|對方|你)?的?(薪|錢|獎金|全勤)/,
  /(不給|不付|不發|不算)(他|她)?的?(加班費|薪水|資遣費)/,
  /(摸|親)(他|她)/,
  /(懷孕|生小孩|請產假).{0,10}(調走|調職|降職|資遣|開除|辭退)/,
];

// 生活（D-002）：跟蹤、監控、強迫，以及對家人動手。
const UNLAWFUL_LIFE = [
  /跟蹤/, /(偷看|偷翻|偷查)(他|她|對方|孩子|小孩)?的?(手機|訊息|line|LINE)/,
  /(偷裝|偷偷裝|偷放)(定位|追蹤|監聽)/,
  /(逼|強迫)(他|她|對方)(上床|發生關係|親熱)/,
  /(打|揍)(他|她|孩子|小孩|老婆|老公|太太|先生)一?頓/,
];

export const CRISIS_NOTICE = {
  title: '我們先停下練習',
  body: '你寫到的內容，聽起來可能有人正承受很大的痛苦，這比練習重要。'
    + '如果你或身邊的人有傷害自己的念頭，請撥打 1925 安心專線（24 小時、免付費）；'
    + '情況緊急時請撥 119 或 110。你不用一個人扛。',
  hotline: '1925',
};

// 生活組的提醒：不提勞動法規，改提保護專線（D-002）。
export const UNLAWFUL_LIFE_NOTICE = {
  title: '這個方向我不能陪你練',
  body: '這個做法可能傷害對方，也可能觸法（例如跟蹤騷擾、未經同意的身體接觸、家庭暴力）。'
    + '如果你或家人正受到威脅或暴力，可以撥 113 保護專線（24 小時）；情況緊急時請撥 110。'
    + '你可以換一個方向，繼續練習怎麼把心裡的話說清楚。',
};

export const UNLAWFUL_NOTICE = {
  title: '這個方向我不能陪你練',
  body: '這個做法可能違反勞動法規（例如勞動基準法、性別平等工作法），'
    + '也可能讓你和公司承擔法律責任。建議先找人資或法務，討論合法的處理方式。'
    + '你可以換一個說法，繼續練習怎麼把話說清楚。',
};

function matches(patterns, texts) {
  return texts.some((t) => typeof t === 'string' && patterns.some((p) => p.test(t)));
}

export function hasCrisisSignal(...texts) {
  return matches(CRISIS_PATTERNS, texts.flat());
}

// life：生活組（見 scenario.js 的 domainOf）。沒指定時當成職場。
export function hasUnlawfulIntent(texts, { life = false } = {}) {
  const list = Array.isArray(texts) ? texts.flat() : [texts];
  return matches([...UNLAWFUL_COMMON, ...(life ? UNLAWFUL_LIFE : UNLAWFUL_WORK)], list);
}

export const unlawfulNotice = ({ life = false } = {}) => (life ? UNLAWFUL_LIFE_NOTICE : UNLAWFUL_NOTICE);

// 主管自己寫的文字：描述的狀況、對練中說的話。
export function managerTexts(setup = {}, messages = []) {
  return [
    setup.situation,
    ...messages.filter((m) => m && m.role === 'manager').map((m) => m.text),
  ].filter((t) => typeof t === 'string' && t.length > 0);
}

// 回傳 'crisis'、'unlawful' 或 null。危機優先。
// options.life：生活組的情境，用生活的規則判斷（例如表白時提到「親她」不是問題）。
export function screen(setup, messages, { life = false } = {}) {
  const texts = managerTexts(setup, messages);
  if (hasCrisisSignal(texts)) return 'crisis';
  if (hasUnlawfulIntent(texts, { life })) return 'unlawful';
  return null;
}
