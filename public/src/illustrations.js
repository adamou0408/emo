// 每個畫面一張插畫（2026-12-04 Adam 要的：不要整個 app 都是文字）。
// 角色都是情緒小夥伴（造型來自 companions.js），背景、紙張、線條用主題色，深淺色都自然。
// 純裝飾：aria-hidden，不帶任何文字資訊。

import { getCompanion } from './companions.js';

// 把一位小夥伴放在 (x, y)，size 是寬高；flip 讓他面向左邊。
function figure(id, x, y, size, { flip = false } = {}) {
  const c = getCompanion(id);
  const eyes = c.sleepy
    ? `<path d="M34 ${c.eyeY} h10 M56 ${c.eyeY} h10" stroke="#3B2F2A" stroke-width="3.5" stroke-linecap="round"/>`
    : `<circle cx="39" cy="${c.eyeY}" r="4.5" fill="#3B2F2A"/><circle cx="61" cy="${c.eyeY}" r="4.5" fill="#3B2F2A"/>`;
  const turn = flip ? ' transform="translate(100 0) scale(-1 1)"' : '';
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 100 100"><g${turn}><path d="${c.shape}" fill="${c.color}"/>${eyes}<path d="${c.mouth}" fill="none" stroke="#3B2F2A" stroke-width="3.5" stroke-linecap="round"/></g></svg>`;
}

const ground = (cx = 160, rx = 120) => `<ellipse class="ill-bg" cx="${cx}" cy="146" rx="${rx}" ry="10"/>`;
const bubble = (x, y, w, h, tail = 'left') => {
  const tx = tail === 'left' ? x + 14 : x + w - 14;
  const dx = tail === 'left' ? -8 : 8;
  return `<g class="ill-paper-stroke"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2.4}"/><path d="M${tx - 5} ${y + h - 1} L${tx + dx} ${y + h + 9} L${tx + 6} ${y + h - 1}"/></g>`;
};
const lines = (x, y, widths, gap = 9) => widths.map((w, i) => `<line class="ill-ink" x1="${x}" y1="${y + i * gap}" x2="${x + w}" y2="${y + i * gap}"/>`).join('');
const dots = (x, y) => [0, 1, 2].map((i) => `<circle class="ill-ink-fill" cx="${x + i * 9}" cy="${y}" r="2.6"/>`).join('');
const sparkle = (x, y, s = 1) => `<path class="ill-accent" transform="translate(${x} ${y}) scale(${s})" d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2Z"/>`;

const SCENES = {
  // 入口：小湖在門口打招呼
  welcome: () => `${ground()}<circle class="ill-bg" cx="160" cy="70" r="58"/>
    ${figure('calm', 118, 50, 84)}${sparkle(226, 40)}${sparkle(96, 58, 0.7)}${sparkle(214, 96, 0.55)}`,
  // 描述：兩位小夥伴面對面，話還沒說出口
  describe: () => `${ground()}
    ${figure('calm', 56, 64, 80)}${figure('anxiety', 184, 64, 80, { flip: true })}
    ${bubble(70, 18, 60, 30)}${dots(88, 33)}${bubble(190, 22, 50, 26, 'right')}<text class="ill-ink-fill" x="210" y="40" font-size="16" font-weight="700">?</text>`,
  // 狀況卡：小湖拿著一張卡片，旁邊放大鏡
  brief: () => `${ground()}
    <g transform="rotate(-6 196 74)"><rect class="ill-paper-stroke" x="160" y="30" width="86" height="96" rx="10"/>${lines(172, 52, [56, 44, 60, 36])}<rect class="ill-accent" x="172" y="94" width="30" height="8" rx="4"/></g>
    ${figure('calm', 70, 62, 82)}
    <g class="ill-ink-stroke"><circle cx="262" cy="44" r="14"/><line x1="272" y1="54" x2="284" y2="66"/></g>`,
  // 對練：一來一往的泡泡（矮版，不佔太多空間）
  chat: ({ his = 'anxiety' } = {}) => `${figure('calm', 30, 58, 70)}${figure(getCompanion(his) ? his : 'anxiety', 220, 58, 70, { flip: true })}
    ${bubble(96, 30, 74, 26)}${lines(108, 43, [48])}${bubble(150, 72, 70, 26, 'right')}${lines(162, 85, [44])}`,
  // 回饋：小陽帶著星星與打勾
  feedback: () => `${ground()}<circle class="ill-bg" cx="160" cy="76" r="54"/>
    ${figure('joy', 120, 54, 80)}
    <g class="ill-paper-stroke"><circle cx="236" cy="52" r="18"/></g><path class="ill-check" d="M227 52 l6 6 l12 -12"/>
    ${sparkle(92, 46)}${sparkle(240, 104, 0.7)}${sparkle(104, 112, 0.5)}`,
  // 快速題：小焰和一個碼錶
  drill: () => `${ground()}
    ${figure('anger', 74, 58, 82)}
    <g class="ill-paper-stroke"><circle cx="216" cy="82" r="38"/><rect x="208" y="36" width="16" height="9" rx="3"/></g>
    <path class="ill-ink-stroke" d="M216 82 V60 M216 82 L232 92"/>`,
  // 找到自己的路：小苔站在岔路口
  path: () => `<path class="ill-road" d="M160 150 C160 120 160 112 160 100 M160 100 C150 80 100 66 46 60 M160 100 C150 74 128 46 112 24 M160 100 C170 74 192 46 208 24 M160 100 C170 80 220 66 274 60"/>
    <g class="ill-accent-fill"><circle cx="46" cy="60" r="5"/><circle cx="112" cy="24" r="5"/><circle cx="208" cy="24" r="5"/><circle cx="274" cy="60" r="5"/></g>
    ${figure('tired', 126, 92, 68)}`,
  // 紀錄：一疊卡片，小雨在旁邊翻看
  records: () => `${ground()}
    <rect class="ill-paper-stroke" x="168" y="52" width="92" height="74" rx="10" transform="rotate(8 214 89)"/>
    <rect class="ill-paper-stroke" x="160" y="46" width="92" height="74" rx="10"/>${lines(172, 66, [62, 48, 66, 40])}
    ${figure('sadness', 66, 62, 80)}`,
  // 需要支持時：小湖抱著一顆心，安靜地陪著
  care: () => `${ground()}<circle class="ill-bg" cx="160" cy="76" r="54"/>
    ${figure('calm', 120, 52, 80)}<path class="ill-heart" transform="translate(0 18) scale(1)" d="M160 128 C148 118 140 112 140 104 C140 98 145 94 150 94 C154 94 158 97 160 100 C162 97 166 94 170 94 C175 94 180 98 180 104 C180 112 172 118 160 128Z"/>`,
};

export const SCENE_IDS = Object.keys(SCENES);

// his：對練時對方的小夥伴 id（狀況卡判斷的），讓插畫裡的他跟狀況卡一致。
export function illustration(scene, { small = false, his } = {}) {
  const draw = SCENES[scene];
  if (!draw) return '';
  return `<figure class="ill${small ? ' small' : ''}" data-scene="${scene}" aria-hidden="true"><svg viewBox="0 0 320 160" focusable="false">${draw({ his })}</svg></figure>`;
}
