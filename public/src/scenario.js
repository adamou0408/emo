// 情境的單一事實來源（SSOT）：描述頁的點選維度、AI 提示、後端驗證、資料庫計數都從這裡讀。
// 一個情境 = 點選的維度（dims，全部可略過）＋ 使用者補充的文字（situation，可留白）。
// 至少要選「跟誰談」和「談什麼」，或寫一段描述，才能生成狀況卡。
// 要新增或改選項，只改這個檔案；id 會存進練習紀錄與資料庫，改名時保留舊 id。
// 依「跟誰談」調整（2026-12-04 Adam：有些用詞跟人員立場對不上）：
//   labels：{ 關係 id: 說法 }，跟主管談和跟部屬談時，同一個選項的說法不同；沒列的關係用 label。
//   only：只在這些關係下出現（例如「我想提轉調或離開」不會出現在跟部屬談時）。沒選跟誰談時全部出現。
// 職場與生活兩組（2026-12-04 Adam 決定，D-002）：最上面先選「職場」或「生活」。
//   domain：選項（或整個維度）只屬於哪一組；沒寫的兩組都用。沒選組別時當成職場（舊紀錄沒有這一欄）。

import { COMPANIONS } from './companions.js';

export const DOMAINS = ['work', 'life'];

export const DIMENSIONS = [
  {
    id: 'domain',
    question: '這場對話在哪裡發生？',
    options: [
      { id: 'work', label: '職場' },
      { id: 'life', label: '生活與感情' },
    ],
  },
  {
    id: 'relation',
    question: '你要跟誰談？',
    options: [
      { id: 'report', label: '我的部屬', role: '部屬', domain: 'work' },
      { id: 'boss', label: '我的主管', role: '主管', domain: 'work' },
      { id: 'peer', label: '同事或其他部門', role: '同事', domain: 'work' },
      { id: 'client', label: '客戶或合作夥伴', role: '客戶', domain: 'work' },
      // 清單裡沒有的職場對象（2026-12-03 試用回饋，OQ-001）：在補充細節寫是誰，AI 依描述扮演。
      { id: 'other', label: '其他人（在下面寫是誰）', role: '談話對象', domain: 'work' },
      { id: 'parent', label: '爸媽或長輩', role: '家人', domain: 'life' },
      { id: 'partner', label: '伴侶或喜歡的人', role: '對方', domain: 'life' },
      { id: 'child', label: '我的孩子', role: '孩子', domain: 'life' },
      { id: 'family', label: '兄弟姊妹或其他家人', role: '家人', domain: 'life' },
      { id: 'friend', label: '朋友', role: '朋友', domain: 'life' },
      { id: 'someone', label: '其他人（在下面寫是誰）', role: '談話對象', domain: 'life' },
    ],
  },
  {
    id: 'topic',
    question: '要談什麼？',
    options: [
      { id: 'delivery', label: '進度與交付', labels: { boss: '回報我的進度與交付', client: '交期與交付' }, domain: 'work' },
      { id: 'performance', label: '表現與回饋', labels: { boss: '我的表現與考核', peer: '合作上的回饋', client: '對服務的意見' }, domain: 'work' },
      { id: 'workload', label: '分工與資源', labels: { boss: '我的工作量與資源', client: '需求範圍與分工' }, domain: 'work' },
      // 2026-12-05 模擬使用者研究（D-011）補的選項
      { id: 'schedule', label: '請假與排班', only: ['report', 'boss', 'peer', 'other'], domain: 'work' },
      { id: 'payment', label: '價格、收款或付款', only: ['client', 'other'], domain: 'work' },
      // 生活組（D-002）
      { id: 'confess', label: '表白或約對方出去', only: ['partner', 'someone'], domain: 'life' },
      { id: 'teen', label: '手機、功課或交友', labels: { child: '他的手機、功課或交友' }, only: ['child'], domain: 'life' },
      { id: 'chores', label: '家事與分工', only: ['parent', 'partner', 'family', 'someone'], domain: 'life' },
      { id: 'money', label: '錢的事', only: ['parent', 'partner', 'child', 'family', 'friend', 'someone'], domain: 'life' },
      { id: 'study', label: '升學或選組', labels: { child: '他的升學或選組' }, only: ['parent', 'child', 'family'], domain: 'life' },
      { id: 'decision', label: '家裡的決定（搬家、轉學、照顧安排）', only: ['parent', 'partner', 'child', 'family'], domain: 'life' },
      { id: 'worry', label: '擔心他的狀況', labels: { parent: '擔心爸媽的身體或生活' }, domain: 'life' },
      { id: 'choice', label: '我的人生決定（感情、工作、搬家）', only: ['parent', 'partner', 'family', 'friend', 'someone'], domain: 'life' },
      { id: 'feelings', label: '說出我一直沒說的感受', domain: 'life' },
      { id: 'conflict', label: '衝突或誤會', labels: { partner: '吵架或誤會', child: '吵架或誤會', parent: '吵架或誤會', family: '吵架或誤會', friend: '吵架或誤會' } },
      { id: 'career', label: '薪資、升遷或去留', labels: { report: '他的薪資、升遷或去留', boss: '我的薪資或升遷' }, only: ['report', 'boss', 'other'], domain: 'work' },
      { id: 'boundary', label: '拒絕或設界線' },
      // 2026-12-05 Adam：被評論外表、身材、打扮（不做美妝建議，練的是怎麼回應）
      { id: 'appearance', label: '他評論我的外表或打扮', only: ['boss', 'peer', 'client', 'other', 'parent', 'partner', 'family', 'friend', 'someone'] },
      { id: 'recognition', label: '肯定與好消息', labels: { boss: '分享我的成果與好消息', client: '分享好消息', child: '肯定他的努力' } },
      // 對方不會改變時，選擇自己的路（2026-12-03 Adam 決定，C）
      { id: 'move', label: '我想提轉調或離開', only: ['boss', 'other'], domain: 'work' },
      { id: 'apology', label: '我想道歉', domain: 'life' },
    ],
  },
  {
    id: 'work',
    question: '你的工作屬於哪一類？',
    domain: 'work',
    options: [
      { id: 'tech', label: '研發・工程' },
      { id: 'sales', label: '業務・客服' },
      { id: 'ops', label: '營運・製造' },
      { id: 'admin', label: '行政・財務・人資' },
      { id: 'creative', label: '設計・行銷・內容' },
      { id: 'care', label: '醫療・照護' },
      { id: 'retail', label: '餐飲・零售・服務' },
      { id: 'other', label: '其他' },
    ],
  },
  {
    id: 'companion',
    question: '對方現在比較像哪位情緒小夥伴？',
    // 看不出他是什麼心情時選「我也看不出來」（2026-12-04 Adam），由 AI 依描述推想，並在狀況卡寫出幾種可能。
    options: [...COMPANIONS.map((c) => ({ id: c.id, label: `${c.name}・${c.emotion}` })), { id: 'unknown', label: '我也看不出來' }],
  },
  {
    id: 'goal',
    question: '你希望談完之後……',
    options: [
      { id: 'reason', label: '他說出真正的原因' },
      { id: 'agreement', label: '達成具體的約定' },
      { id: 'accept', label: '他接受一個決定', labels: { boss: '他同意我的提議', peer: '他接受我的做法', client: '他接受我們的方案' } },
      { id: 'repair', label: '關係修復' },
      { id: 'heard', label: '把話說出口，結果我都接受', domain: 'life' },
      // 不再把目標放在讓對方改變（2026-12-03 Adam 決定，B）
      { id: 'selfcare', label: '不再期待他改變，守住我的界線' },
    ],
  },
  {
    // 難度（2026-12-05 Adam 選，D-011）：沒選就是「一般」。只影響 AI 扮演的對方多快鬆動，不影響回饋的標準。
    id: 'level',
    question: '想練多難的？',
    options: [
      { id: 'easy', label: '好說話，先暖身' },
      { id: 'normal', label: '一般' },
      { id: 'hard', label: '很難談，像本人' },
    ],
  },
];

export const REQUIRED_DIMENSIONS = ['relation', 'topic'];

export function getDimension(id) {
  return DIMENSIONS.find((d) => d.id === id) ?? null;
}

export function getOption(dimId, optionId) {
  return getDimension(dimId)?.options.find((o) => o.id === optionId) ?? null;
}

// 這場對話是職場還是生活：點選的組別，或從「跟誰談」推出來；都沒有就是職場（舊紀錄）。
export function domainOf(dims = {}) {
  if (DOMAINS.includes(dims.domain)) return dims.domain;
  return getOption('relation', dims.relation)?.domain ?? 'work';
}

export const isLife = (dims = {}) => domainOf(dims) === 'life';

// 這個維度在目前的組別下要不要出現（例如「工作類型」只在職場出現）。
export function isDimensionShown(dimId, dims = {}) {
  const d = getDimension(dimId);
  return Boolean(d) && (!d.domain || d.domain === domainOf(dims));
}

// 這個選項在目前的組別與「跟誰談」下要不要出現。dimId 用來檢查整個維度是否出現。
export function isOptionShown(option, dims = {}, dimId = null) {
  if (dimId && !isDimensionShown(dimId, dims)) return false;
  if (option.domain && option.domain !== domainOf(dims)) return false;
  return !option.only || !dims.relation || option.only.includes(dims.relation);
}

// 依目前選的「跟誰談」給的說法，例如跟主管談時「進度與交付」叫「回報我的進度與交付」。
export function optionLabel(dimId, optionId, dims = {}) {
  const o = getOption(dimId, optionId);
  if (!o) return '';
  return o.labels?.[dims.relation] ?? o.label;
}

// 描述頁要顯示的選項（已套用說法與 only）。
export function shownOptions(dimId, dims = {}) {
  return (getDimension(dimId)?.options ?? [])
    .filter((o) => isOptionShown(o, dims, dimId))
    .map((o) => ({ ...o, label: optionLabel(dimId, o.id, dims) }));
}

// 換了「跟誰談」之後，拿掉在新關係下不會出現的點選。
export function keepShownDims(dims = {}) {
  // 依維度順序逐一檢查：換了組別就拿掉對不上的「跟誰談」，再用剩下的點選檢查後面的維度。
  const kept = {};
  for (const d of DIMENSIONS) {
    const o = getOption(d.id, dims[d.id]);
    if (o && isOptionShown(o, { ...kept, [d.id]: o.id }, d.id)) kept[d.id] = o.id;
  }
  return kept;
}

// 只留下認得的維度與選項；回傳 null 表示有不認得的值（後端視為格式錯誤）。
export function cleanDims(dims) {
  if (dims == null) return {};
  if (typeof dims !== 'object' || Array.isArray(dims)) return null;
  const clean = {};
  for (const [dimId, optionId] of Object.entries(dims)) {
    if (optionId === '' || optionId == null) continue;
    if (!getOption(dimId, optionId)) return null;
    clean[dimId] = optionId;
  }
  return clean;
}

// 選了「跟誰談」和「談什麼」，或寫了描述，就足夠生成狀況卡。
export function isScenarioReady(dims = {}, situation = '') {
  return String(situation ?? '').trim().length > 0 || REQUIRED_DIMENSIONS.every((id) => dims[id]);
}

// 對方的稱呼，例如「部屬」；沒選時是「談話對象」。
export function counterpartRole(dims = {}) {
  return getOption('relation', dims.relation)?.role ?? '談話對象';
}

// 給 AI 與畫面用的條列，例如「- 你要跟誰談？我的部屬」。
export function dimsLines(dims = {}) {
  return DIMENSIONS
    .filter((d) => dims[d.id])
    .map((d) => `- ${d.question}${optionLabel(d.id, dims[d.id], dims)}`);
}
