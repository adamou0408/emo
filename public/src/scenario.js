// 情境的單一事實來源（SSOT）：描述頁的點選維度、AI 提示、後端驗證、資料庫計數都從這裡讀。
// 一個情境 = 點選的維度（dims，全部可略過）＋ 使用者補充的文字（situation，可留白）。
// 至少要選「跟誰談」和「談什麼」，或寫一段描述，才能生成狀況卡。
// 要新增或改選項，只改這個檔案；id 會存進練習紀錄與資料庫，改名時保留舊 id。
// 依「跟誰談」調整（2026-12-04 Adam：有些用詞跟人員立場對不上）：
//   labels：{ 關係 id: 說法 }，跟主管談和跟部屬談時，同一個選項的說法不同；沒列的關係用 label。
//   only：只在這些關係下出現（例如「我想提轉調或離開」不會出現在跟部屬談時）。沒選跟誰談時全部出現。

import { COMPANIONS } from './companions.js';

export const DIMENSIONS = [
  {
    id: 'relation',
    question: '你要跟誰談？',
    options: [
      { id: 'report', label: '我的部屬', role: '部屬' },
      { id: 'boss', label: '我的主管', role: '主管' },
      { id: 'peer', label: '同事或其他部門', role: '同事' },
      { id: 'client', label: '客戶或合作夥伴', role: '客戶' },
      // 清單裡沒有的職場對象（2026-12-03 試用回饋，OQ-001）：在補充細節寫是誰，AI 依描述扮演。
      { id: 'other', label: '其他人（在下面寫是誰）', role: '談話對象' },
    ],
  },
  {
    id: 'topic',
    question: '要談什麼？',
    options: [
      { id: 'delivery', label: '進度與交付', labels: { boss: '回報我的進度與交付', client: '交期與交付' } },
      { id: 'performance', label: '表現與回饋', labels: { boss: '我的表現與考核', peer: '合作上的回饋', client: '對服務的意見' } },
      { id: 'workload', label: '分工與資源', labels: { boss: '我的工作量與資源', client: '需求範圍與分工' } },
      { id: 'conflict', label: '衝突或誤會' },
      { id: 'career', label: '薪資、升遷或去留', labels: { report: '他的薪資、升遷或去留', boss: '我的薪資或升遷' }, only: ['report', 'boss', 'other'] },
      { id: 'boundary', label: '拒絕或設界線' },
      { id: 'recognition', label: '肯定與好消息', labels: { boss: '分享我的成果與好消息', client: '分享好消息' } },
      // 對方不會改變時，選擇自己的路（2026-12-03 Adam 決定，C）
      { id: 'move', label: '我想提轉調或離開', only: ['boss', 'other'] },
    ],
  },
  {
    id: 'work',
    question: '你的工作屬於哪一類？',
    options: [
      { id: 'tech', label: '研發・工程' },
      { id: 'sales', label: '業務・客服' },
      { id: 'ops', label: '營運・製造' },
      { id: 'admin', label: '行政・財務・人資' },
      { id: 'creative', label: '設計・行銷・內容' },
      { id: 'other', label: '其他' },
    ],
  },
  {
    id: 'companion',
    question: '對方現在比較像哪位情緒小夥伴？',
    options: COMPANIONS.map((c) => ({ id: c.id, label: `${c.name}・${c.emotion}` })),
  },
  {
    id: 'goal',
    question: '你希望談完之後……',
    options: [
      { id: 'reason', label: '他說出真正的原因' },
      { id: 'agreement', label: '達成具體的約定' },
      { id: 'accept', label: '他接受一個決定', labels: { boss: '他同意我的提議', peer: '他接受我的做法', client: '他接受我們的方案' } },
      { id: 'repair', label: '關係修復' },
      // 不再把目標放在讓對方改變（2026-12-03 Adam 決定，B）
      { id: 'selfcare', label: '不再期待他改變，守住我的界線' },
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

// 這個選項在目前選的「跟誰談」下要不要出現。
export function isOptionShown(option, dims = {}) {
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
    .filter((o) => isOptionShown(o, dims))
    .map((o) => ({ ...o, label: optionLabel(dimId, o.id, dims) }));
}

// 換了「跟誰談」之後，拿掉在新關係下不會出現的點選。
export function keepShownDims(dims = {}) {
  return Object.fromEntries(Object.entries(dims).filter(([dimId, optionId]) => {
    const o = getOption(dimId, optionId);
    return o && isOptionShown(o, dims);
  }));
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
