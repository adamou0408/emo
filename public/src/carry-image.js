// 小抄存成圖片（2026-12-06）：在瀏覽器用 canvas 畫，不經伺服器、不上傳、不計數。
// 手機支援分享檔案時用 navigator.share，不支援就下載 PNG。

import { BRAND } from './brand.js';

export const SITE_LINE = `${BRAND.name} emo.aixmoment.com`;
export const FILE_NAME = 'emo-carry.png';

// 固定淺色，不跟著深色模式變，存下來的圖在哪裡看都一樣。
const COLORS = { bg: '#FBF6EE', card: '#FFFFFF', ink: '#3B2F2A', soft: '#6E5E56', accent: '#B4533A', line: '#D6C6B5' };
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const W = 1080;
const PAD = 72;

// 中文沒有空格，逐字量寬度換行；英文單字盡量不拆開。measure(text) 回傳寬度。
export function wrapText(text, maxWidth, measure) {
  const lines = [];
  for (const para of String(text ?? '').split('\n')) {
    const tokens = para.match(/[A-Za-z0-9.,!?'%-]+|\s+|./gu) ?? [];
    let line = '';
    for (const token of tokens) {
      const next = line + token;
      if (line && measure(next) > maxWidth) {
        lines.push(line.trimEnd());
        line = token.trimStart();
        // 單一個很長的英文字：硬拆
        while (measure(line) > maxWidth && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && measure(line.slice(0, cut)) > maxWidth) cut -= 1;
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      } else {
        line = next;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

// items：[{ label, text }]，回傳畫好的 canvas。
export function drawCarry(items, doc = document) {
  const canvas = doc.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const textW = W - PAD * 2 - 48;
  const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;
  // 先量高度
  ctx.font = font(44);
  const blocks = items.map((it) => ({ label: it.label, lines: wrapText(it.text, textW, (t) => ctx.measureText(t).width) }));
  const blockH = (b) => 44 + b.lines.length * 62 + 40;
  const height = PAD + 64 + 40 + blocks.reduce((sum, b) => sum + blockH(b) + 24, 0) + 80 + PAD;
  canvas.width = W;
  canvas.height = height;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = 'top';
  ctx.fillStyle = COLORS.ink;
  ctx.font = font(56, 700);
  ctx.fillText('帶進真實對話', PAD, PAD);
  let y = PAD + 64 + 40;
  for (const b of blocks) {
    const h = blockH(b);
    ctx.fillStyle = COLORS.card;
    ctx.fillRect(PAD, y, W - PAD * 2, h);
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(PAD, y, 10, h);
    ctx.fillStyle = COLORS.soft;
    ctx.font = font(32, 700);
    ctx.fillText(b.label, PAD + 40, y + 24);
    ctx.fillStyle = COLORS.ink;
    ctx.font = font(44);
    b.lines.forEach((line, i) => ctx.fillText(line, PAD + 40, y + 24 + 44 + 8 + i * 62));
    y += h + 24;
  }
  ctx.fillStyle = COLORS.soft;
  ctx.font = font(28);
  ctx.textAlign = 'right';
  ctx.fillText(SITE_LINE, W - PAD, height - PAD - 28);
  return canvas;
}

export function dataUrlToBytes(dataUrl) {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function download(bytes, doc) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = FILE_NAME;
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// 在點擊當下同步產生檔案再呼叫 share（iOS 要求在使用者操作裡呼叫）。
// 回傳 'shared' | 'cancelled' | 'downloaded'。
export async function saveCarryImage(items, { nav = navigator, doc = document } = {}) {
  const bytes = dataUrlToBytes(drawCarry(items, doc).toDataURL('image/png'));
  const file = new File([bytes], FILE_NAME, { type: 'image/png' });
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
      // 其他錯誤（例如權限）改用下載
    }
  }
  download(bytes, doc);
  return 'downloaded';
}
