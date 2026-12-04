// 「找到自己的路」的單一事實來源（SSOT）：在意的事、四條路、輸入的整理。前後端共用。
// 對方不會改變時，不再把力氣放在讓他改變，而是看清楚自己在意什麼、手上有哪些路（2026-12-03 Adam 決定，D-001）。
// 不排名、不推薦哪條路；選哪條由使用者自己決定。規格：docs/specs/self-path.md。
// id 會存進瀏覽器紀錄，改名時保留舊 id。

import { COMPANIONS } from './companions.js';
import { MAX_SITUATION_CHARS, charCount } from './practice-data.js';

export const MAX_PATH_PICKS = 3; // 小夥伴、在意的事各最多選幾個
export const MAX_PATH_NOTE = MAX_SITUATION_CHARS;

export const VALUES = [
  { id: 'respect', label: '被尊重' },
  { id: 'growth', label: '成長與學習' },
  { id: 'fairness', label: '公平' },
  { id: 'stability', label: '穩定與安全感' },
  { id: 'time', label: '自己的時間' },
  { id: 'meaning', label: '做有意義的事' },
  { id: 'people', label: '合得來的夥伴' },
  { id: 'seen', label: '努力被看見' },
];

// 四條路。practice：選了這條路、想去練那場對話時，帶進描述頁的點選（見 scenario.js）。
export const PATHS = [
  { id: 'stay', label: '留下，守住自己的界線', practice: { topic: 'boundary', goal: 'selfcare' } },
  { id: 'adjust', label: '跟主管談調整', practice: { relation: 'boss', topic: 'workload', goal: 'agreement' } },
  { id: 'transfer', label: '內部轉調', practice: { relation: 'boss', topic: 'move' } },
  { id: 'outside', label: '往外看', practice: { relation: 'boss', topic: 'move', goal: 'accept' } },
];

export const PATH_IDS = PATHS.map((p) => p.id);

export const getValue = (id) => VALUES.find((v) => v.id === id) ?? null;
export const getPath = (id) => PATHS.find((p) => p.id === id) ?? null;

const COMPANION_IDS = COMPANIONS.map((c) => c.id);

// 整理輸入：只留下認得的 id、不重複、最多 MAX_PATH_PICKS 個。格式不對回傳 null（後端視為格式錯誤）。
export function cleanPathInput(input) {
  if (!input || typeof input !== 'object') return null;
  const pick = (list, known) => {
    if (list == null) return [];
    if (!Array.isArray(list) || list.some((id) => !known.includes(id))) return null;
    return [...new Set(list)].slice(0, MAX_PATH_PICKS);
  };
  const companions = pick(input.companions, COMPANION_IDS);
  const values = pick(input.values, VALUES.map((v) => v.id));
  if (!companions || !values) return null;
  if (input.note != null && typeof input.note !== 'string') return null;
  const note = String(input.note ?? '').trim();
  if (charCount(note) > MAX_PATH_NOTE) return null;
  return { companions, values, note };
}

// 選了一位小夥伴或一件在意的事，或寫了幾句，就可以整理。
export function isPathReady({ companions = [], values = [], note = '' } = {}) {
  return companions.length > 0 || values.length > 0 || String(note).trim().length > 0;
}
