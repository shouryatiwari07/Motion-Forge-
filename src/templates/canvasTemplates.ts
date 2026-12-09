import type { Template } from './templates';
import { explainerRenderers } from './explainerTemplates';
import { explainerKit2 } from './explainerKit2';
import { explainerDiagrams } from './explainerDiagrams';
import { explainerKit3 } from './explainerKit3';

/**
 * Hand-built canvas renderers for MotionForge's generic templates.
 * Every renderer is a pure function of (progress, frame, text) so the same code
 * drives the gallery preview, the studio preview, the render page and MP4 export.
 */

export const CANVAS_FONT = '"Mona Sans Variable", "Inter Variable", "Helvetica Neue", Arial, sans-serif';

type Ctx = CanvasRenderingContext2D;
type Media = HTMLImageElement | HTMLVideoElement | null;
export type CanvasRenderer = (c: Ctx, w: number, h: number, p: number, frame: number, text: string, template: Template, media: Media) => void;

/** Indic scripts (Devanagari through Sinhala) carry marks above and below the line. */
const INDIC_RE = new RegExp(`[${String.fromCharCode(0x0900)}-${String.fromCharCode(0x0dff)}]`);
const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const seg = (p: number, start: number, end: number) => clamp((p - start) / (end - start));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
const font = (weight: number, size: number) => `${weight} ${Math.max(1, Math.round(size))}px ${CANVAS_FONT}`;
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function hexToRgba(hex: string, alpha: number) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((ch) => ch + ch).join('') : clean;
  const value = Number.parseInt(full.slice(0, 6), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function roundRect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + radius, y);
  c.arcTo(x + w, y, x + w, y + h, radius);
  c.arcTo(x + w, y + h, x, y + h, radius);
  c.arcTo(x, y + h, x, y, radius);
  c.arcTo(x, y, x + w, y, radius);
  c.closePath();
}

function mediaSize(media: Media) {
  if (!media) return null;
  const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  return width && height ? { width, height } : null;
}

function drawCover(c: Ctx, media: Media, x: number, y: number, w: number, h: number, zoom = 1) {
  const size = mediaSize(media);
  if (!media || !size) return false;
  const scale = Math.max(w / size.width, h / size.height) * zoom;
  const dw = size.width * scale;
  const dh = size.height * scale;
  c.drawImage(media, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return true;
}

function wrapLines(c: Ctx, text: string, maxWidth: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (c.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Find the largest font size where the text wraps into at most `maxLines` within `maxWidth`. */
function fitText(c: Ctx, text: string, weight: number, maxWidth: number, maxSize: number, maxLines: number, minSize = 10) {
  let size = maxSize;
  while (size > minSize) {
    c.font = font(weight, size);
    const lines = wrapLines(c, text, maxWidth);
    if (lines.length <= maxLines && lines.every((line) => c.measureText(line).width <= maxWidth)) return { size, lines };
    size *= 0.92;
  }
  c.font = font(weight, minSize);
  return { size: minSize, lines: wrapLines(c, text, maxWidth).slice(0, maxLines) };
}

function splitPair(text: string, fallback: string) {
  const parts = text.split(/\s+[|—–]\s+|\s+-\s+|\|/).map((part) => part.trim()).filter(Boolean);
  return { main: parts[0] || text.trim(), sub: parts.slice(1).join(' · ') || fallback };
}

function vignette(c: Ctx, w: number, h: number, strength = 0.55) {
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

function grain(c: Ctx, w: number, h: number, rawFrame: number, alpha = 0.05) {
  // Grain changes at film rate (12fps) so smooth, fractional playback doesn't make it shimmer.
  const frame = Math.floor(rawFrame / 2.5);
  c.save();
  c.globalAlpha = alpha;
  const cell = Math.max(2, Math.round(Math.min(w, h) / 180));
  for (let i = 0; i < 260; i += 1) {
    const x = hash(i + frame * 13.1) * w;
    const y = hash(i * 3.7 + frame * 7.3) * h;
    c.fillStyle = hash(i + frame) > 0.5 ? '#fff' : '#000';
    c.fillRect(x, y, cell, cell);
  }
  c.restore();
}

/* ───────────────────────── Kinetic Word Stack ───────────────────────── */
const kineticWordStack: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const accent = template.accent;
  const words = text.replace(/[^\p{L}\p{M}\p{N}'’!?.,&%$#@ -]/gu, '').split(/\s+/).filter(Boolean).slice(0, 7);
  if (!words.length) words.push('MOTION');
  c.fillStyle = '#0f0f0f';
  c.fillRect(0, 0, w, h);

  const outro = easeInOut(seg(p, 0.86, 1));
  const push = 1 + easeInOut(seg(p, 0, 0.86)) * 0.08;
  const margin = w * 0.08;
  const usable = w - margin * 2;
  const lineGap = h * 0.012;
  const sizes = words.map((word) => {
    c.font = font(860, 100);
    const measured = c.measureText(word.toUpperCase()).width || 1;
    return Math.min((usable / measured) * 100, h * 0.26);
  });
  // Latin caps pack tightly; Indic scripts need room for marks above and below each word.
  const lineK = INDIC_RE.test(text) ? 1.3 : 0.88;
  const total = sizes.reduce((sum, size) => sum + size * lineK + lineGap, 0);
  const scaleDown = Math.min(1, (h * 0.82) / total);

  c.save();
  c.translate(w / 2, h / 2);
  c.scale(push, push);
  c.translate(-w / 2, -h / 2 - outro * h * 1.1);
  let y = (h - total * scaleDown) / 2;
  const beat = 0.62 / words.length;
  words.forEach((word, index) => {
    const size = sizes[index] * scaleDown;
    const lineH = size * lineK;
    const t = seg(p, 0.04 + index * beat, 0.04 + index * beat + beat * 0.9);
    if (t > 0) {
      const slam = easeBack(t);
      const highlighted = index % 2 === 1;
      c.save();
      const cy = y + lineH / 2;
      c.translate(w / 2, cy);
      c.scale(0.6 + slam * 0.4, 0.6 + slam * 0.4);
      c.globalAlpha = clamp(t * 3);
      c.font = font(860, size);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const label = word.toUpperCase();
      const tw = c.measureText(label).width;
      if (highlighted) {
        c.fillStyle = accent;
        c.fillRect(-tw / 2 - size * 0.12, -lineH / 2, (tw + size * 0.24) * easeOut(clamp(t * 1.6)), lineH);
        c.fillStyle = '#0f0f0f';
      } else {
        c.fillStyle = '#f6f3ee';
      }
      c.fillText(label, 0, size * 0.04);
      c.restore();
    }
    y += lineH + lineGap;
  });
  c.restore();

  // Beat flash on each word landing
  const beatIndex = Math.floor((p - 0.04) / beat);
  const beatLocal = ((p - 0.04) / beat) % 1;
  if (beatIndex >= 0 && beatIndex < words.length && beatLocal < 0.12) {
    c.fillStyle = hexToRgba(accent, 0.08 * (1 - beatLocal / 0.12));
    c.fillRect(0, 0, w, h);
  }
  grain(c, w, h, frame, 0.04);
};

/* ───────────────────────── Editorial Quote Card ───────────────────────── */
const quoteCard: CanvasRenderer = (c, w, h, p, _frame, text, template) => {
  const accent = template.accent;
  const { main, sub } = splitPair(text.replace(/^["“]|["”]$/g, ''), 'MotionForge');
  c.fillStyle = '#efe8df';
  c.fillRect(0, 0, w, h);
  // Paper texture stripes
  c.fillStyle = 'rgba(23,24,23,0.025)';
  for (let i = 0; i < 40; i += 1) c.fillRect(0, (i / 40) * h, w, 1);

  const cardIn = easeOut(seg(p, 0, 0.14));
  const exit = easeInOut(seg(p, 0.9, 1));
  const cardW = w * 0.84;
  const cardH = h * 0.78;
  const cx = (w - cardW) / 2;
  const cy = (h - cardH) / 2 + (1 - cardIn) * h * 0.06 - exit * h * 0.04;
  c.save();
  c.globalAlpha = cardIn * (1 - exit);
  c.shadowColor = 'rgba(40,30,20,0.18)';
  c.shadowBlur = w * 0.05;
  c.shadowOffsetY = h * 0.02;
  c.fillStyle = '#fbf8f3';
  roundRect(c, cx, cy, cardW, cardH, Math.min(w, h) * 0.035);
  c.fill();
  c.restore();

  c.save();
  c.globalAlpha = 1 - exit;
  const pad = cardW * 0.09;
  const markT = easeBack(seg(p, 0.06, 0.22));
  c.fillStyle = accent;
  c.font = font(800, Math.min(w, h) * 0.28 * markT);
  c.textBaseline = 'top';
  c.textAlign = 'left';
  c.fillText('“', cx + pad - cardW * 0.01, cy + pad * 0.35);

  const maxWidth = cardW - pad * 2;
  const fitted = fitText(c, main, 560, maxWidth, Math.min(w * 0.09, h * 0.085), 6, 12);
  c.font = font(560, fitted.size);
  c.fillStyle = '#171817';
  const lineH = fitted.size * 1.14;
  const startY = cy + cardH * 0.36;
  const allWords = fitted.lines.flatMap((line) => line.split(' '));
  const perWord = 0.5 / Math.max(1, allWords.length);
  let wordIndex = 0;
  fitted.lines.forEach((line, li) => {
    let x = cx + pad;
    line.split(' ').forEach((word) => {
      const t = easeOut(seg(p, 0.18 + wordIndex * perWord, 0.18 + wordIndex * perWord + 0.08));
      c.globalAlpha = t * (1 - exit);
      c.fillText(word, x, startY + li * lineH + (1 - t) * fitted.size * 0.35);
      x += c.measureText(`${word} `).width;
      wordIndex += 1;
    });
  });
  // Underline + attribution
  const lineY = startY + fitted.lines.length * lineH + fitted.size * 0.4;
  const u = easeInOut(seg(p, 0.7, 0.82));
  c.globalAlpha = 1 - exit;
  c.fillStyle = accent;
  c.fillRect(cx + pad, lineY, maxWidth * 0.18 * u, Math.max(2, h * 0.005));
  const a = easeOut(seg(p, 0.74, 0.86));
  c.globalAlpha = a * (1 - exit);
  c.fillStyle = '#5d5c5a';
  c.font = font(520, Math.min(w, h) * 0.034);
  c.fillText(sub, cx + pad, lineY + h * 0.025);
  c.restore();
};

/* ───────────────────────── Glitch Title ───────────────────────── */
let glitchBuffer: HTMLCanvasElement | null = null;
const glitchTitle: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const accent = template.accent;
  const label = (text.trim() || 'GLITCH').toUpperCase().slice(0, 36);
  c.fillStyle = '#050507';
  c.fillRect(0, 0, w, h);
  // grid floor
  c.strokeStyle = hexToRgba(accent, 0.08);
  c.lineWidth = 1;
  const step = Math.min(w, h) / 14;
  for (let x = (frame * 0.6) % step; x < w; x += step) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  for (let y = 0; y < h; y += step) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }

  const settle = seg(p, 0.05, 0.5);
  const after = p > 0.62 && p < 0.86 && hash(Math.floor(frame / 3)) > 0.82 ? 0.45 : 0;
  const intensity = Math.max(1 - easeOut(settle), after);
  const reveal = seg(p, 0.03, 0.12);
  const exit = seg(p, 0.9, 1);

  const fitted = fitText(c, label, 880, w * 0.84, Math.min(w * 0.16, h * 0.2), 3, 12);
  const lineH = fitted.size * 1.0;
  const blockH = fitted.lines.length * lineH;
  glitchBuffer ??= document.createElement('canvas');
  const off = glitchBuffer;
  if (off.width !== w || off.height !== h) {
    off.width = w;
    off.height = h;
  }
  const o = off.getContext('2d');
  if (!o) return;
  o.clearRect(0, 0, w, h);

  const paint = (target: Ctx, color: string, dx: number) => {
    target.font = font(880, fitted.size);
    target.textAlign = 'center';
    target.textBaseline = 'middle';
    target.fillStyle = color;
    fitted.lines.forEach((line, i) => target.fillText(line, w / 2 + dx, h / 2 - blockH / 2 + lineH * (i + 0.5)));
  };

  const shift = intensity * w * 0.018;
  o.globalCompositeOperation = 'lighter';
  paint(o, '#ff1f4b', -shift);
  paint(o, '#16e0ff', shift);
  paint(o, intensity > 0.2 ? '#4a4a4a' : '#ffffff', 0);
  o.globalCompositeOperation = 'source-over';
  if (intensity < 0.2) paint(o, '#ffffff', 0);

  c.save();
  c.globalAlpha = reveal * (1 - exit);
  const slices = 18;
  const sliceH = h / slices;
  for (let i = 0; i < slices; i += 1) {
    const n = hash(i * 9.1 + Math.floor(frame / 2) * 1.7);
    const dx = n > 1 - intensity * 0.7 ? (hash(i + frame) - 0.5) * w * 0.12 * intensity : 0;
    c.drawImage(off, 0, i * sliceH, w, sliceH, dx, i * sliceH, w, sliceH);
  }
  c.restore();

  // Accent underline and tag
  const tagT = easeOut(seg(p, 0.5, 0.62));
  c.save();
  c.globalAlpha = tagT * (1 - exit);
  c.fillStyle = accent;
  const barW = w * 0.22 * tagT;
  c.fillRect(w / 2 - barW / 2, h / 2 + blockH / 2 + h * 0.035, barW, Math.max(3, h * 0.007));
  c.font = font(600, Math.min(w, h) * 0.028);
  c.textAlign = 'center';
  c.fillStyle = hexToRgba('#ffffff', 0.7);
  c.fillText('// TRANSMISSION RECEIVED', w / 2, h / 2 + blockH / 2 + h * 0.09);
  c.restore();

  // Scanlines
  c.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  if (intensity > 0.3 && hash(frame * 0.37) > 0.7) {
    c.fillStyle = hexToRgba(accent, 0.12);
    c.fillRect(0, hash(frame) * h, w, h * 0.04);
  }
  vignette(c, w, h, 0.6);
};

/* ───────────────────────── Neon Sign ───────────────────────── */
const neonSign: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const accent = template.accent;
  const second = '#3ee6ff';
  const { main, sub } = splitPair(text, '');
  // Brick wall
  c.fillStyle = '#140c14';
  c.fillRect(0, 0, w, h);
  const brickH = Math.min(w, h) * 0.055;
  const brickW = brickH * 2.4;
  c.strokeStyle = 'rgba(0,0,0,0.55)';
  c.lineWidth = Math.max(1, brickH * 0.08);
  for (let row = 0; row * brickH < h; row += 1) {
    const y = row * brickH;
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
    for (let x = (row % 2) * (brickW / 2); x < w; x += brickW) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y + brickH);
      c.stroke();
    }
  }
  const flickerOn = (offset: number) => {
    if (p < 0.04 + offset) return 0;
    if (p < 0.24 + offset) return hash(Math.floor(frame / 2) + offset * 99) > 0.45 ? 1 : 0.08;
    if (p > 0.6 && p < 0.63 && offset > 0) return 0.15;
    return 1;
  };
  const breath = 0.88 + Math.sin(p * Math.PI * 6) * 0.06;
  const exit = 1 - seg(p, 0.93, 1);

  const drawTube = (label: string, color: string, y: number, maxSize: number, on: number) => {
    const fitted = fitText(c, label, 640, w * 0.82, maxSize, 1, 10);
    c.font = font(640, fitted.size);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const line = fitted.lines[0] || label;
    // Off-state glass
    c.lineWidth = Math.max(1.5, fitted.size * 0.035);
    c.strokeStyle = 'rgba(255,255,255,0.08)';
    c.strokeText(line, w / 2, y);
    if (on <= 0) return fitted.size;
    const glow = on * breath * exit;
    c.save();
    // Wall bloom
    const bloom = c.createRadialGradient(w / 2, y, 0, w / 2, y, w * 0.5);
    bloom.addColorStop(0, hexToRgba(color, 0.22 * glow));
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = bloom;
    c.fillRect(0, 0, w, h);
    c.shadowColor = color;
    for (const blur of [fitted.size * 0.9, fitted.size * 0.4, fitted.size * 0.15]) {
      c.shadowBlur = blur;
      c.globalAlpha = glow;
      c.strokeStyle = color;
      c.lineWidth = Math.max(2, fitted.size * 0.06);
      c.strokeText(line, w / 2, y);
    }
    c.shadowBlur = 0;
    c.globalAlpha = glow;
    c.strokeStyle = '#fff6fb';
    c.lineWidth = Math.max(1, fitted.size * 0.018);
    c.strokeText(line, w / 2, y);
    c.restore();
    return fitted.size;
  };
  const hasSub = Boolean(sub);
  drawTube(main || 'OPEN', accent, h * (hasSub ? 0.44 : 0.5), Math.min(w * 0.17, h * 0.2), flickerOn(0));
  if (hasSub) drawTube(sub, second, h * 0.62, Math.min(w * 0.07, h * 0.08), flickerOn(0.12));
  vignette(c, w, h, 0.7);
};

/* ───────────────────────── Countdown Launch ───────────────────────── */
const countdownLaunch: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const accent = template.accent;
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#121214');
  bg.addColorStop(1, '#070708');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.3;
  const countEnd = 0.6;
  if (p < countEnd) {
    const slot = Math.min(2, Math.floor(p / 0.2));
    const local = (p % 0.2) / 0.2;
    const n = 3 - slot;
    // Track
    c.lineWidth = r * 0.06;
    c.strokeStyle = 'rgba(255,255,255,0.08)';
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    // Sweep
    c.strokeStyle = accent;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * easeInOut(local));
    c.stroke();
    c.lineCap = 'butt';
    // Tick marks
    for (let i = 0; i < 60; i += 1) {
      const a = (i / 60) * Math.PI * 2;
      const len = i % 5 === 0 ? r * 0.08 : r * 0.04;
      c.strokeStyle = i / 60 <= local ? hexToRgba(accent, 0.7) : 'rgba(255,255,255,0.12)';
      c.lineWidth = Math.max(1, r * 0.012);
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * (r * 1.16), cy + Math.sin(a) * (r * 1.16));
      c.lineTo(cx + Math.cos(a) * (r * 1.16 + len), cy + Math.sin(a) * (r * 1.16 + len));
      c.stroke();
    }
    const pop = easeBack(clamp(local * 3.2));
    c.save();
    c.translate(cx, cy);
    c.scale(1.5 - pop * 0.5, 1.5 - pop * 0.5);
    c.globalAlpha = clamp(local * 4) * (1 - seg(local, 0.85, 1));
    c.fillStyle = '#ffffff';
    c.font = font(820, r * 1.2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), 0, r * 0.05);
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.font = font(560, r * 0.12);
    c.textAlign = 'center';
    c.fillText(INDIC_RE.test(text) ? 'उलटी गिनती' : 'STARTS IN', cx, cy - r * 1.48);
  } else {
    const t = seg(p, countEnd, 0.78);
    // Burst rings
    for (let i = 0; i < 3; i += 1) {
      const rt = clamp(t * 1.4 - i * 0.15);
      if (rt <= 0 || rt >= 1) continue;
      c.strokeStyle = hexToRgba(accent, 1 - rt);
      c.lineWidth = r * 0.04 * (1 - rt);
      c.beginPath();
      c.arc(cx, cy, r * (0.4 + rt * 1.6), 0, Math.PI * 2);
      c.stroke();
    }
    const label = text.trim() || 'Now live';
    const fitted = fitText(c, label, 800, w * 0.82, Math.min(w * 0.13, h * 0.15), 3, 12);
    // Devanagari and other Indic scripts carry marks above and below the line, so give them room.
    const indic = INDIC_RE.test(label);
    const lineH = fitted.size * (indic ? 1.34 : 1.02);
    const top = cy - (fitted.lines.length * lineH) / 2;
    fitted.lines.forEach((line, i) => {
      const lt = easeOut(seg(p, countEnd + 0.02 + i * 0.05, countEnd + 0.14 + i * 0.05));
      c.save();
      c.globalAlpha = lt * (1 - seg(p, 0.94, 1));
      c.fillStyle = '#ffffff';
      c.font = font(800, fitted.size);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(line, cx, top + lineH * (i + 0.5) + (1 - lt) * fitted.size * 0.5);
      c.restore();
    });
    const pill = easeOut(seg(p, 0.72, 0.82));
    c.save();
    c.globalAlpha = pill * (1 - seg(p, 0.94, 1));
    c.font = font(650, Math.min(w, h) * 0.034);
    const tag = indic ? '● अभी' : '● LIVE NOW';
    const tw = c.measureText(tag).width + Math.min(w, h) * 0.06;
    const th = Math.min(w, h) * 0.07;
    const ty = top + fitted.lines.length * lineH + th * 0.6;
    c.fillStyle = accent;
    roundRect(c, cx - tw / 2, ty, tw, th, th / 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(tag, cx, ty + th / 2 + 1);
    c.restore();
  }
  grain(c, w, h, frame, 0.035);
  vignette(c, w, h, 0.5);
};

/* ───────────────────────── Social Stats Counter ───────────────────────── */
const statCounter: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const accent = template.accent;
  const match = text.match(/([+-]?\d[\d,]*(?:\.\d+)?)\s*([kKmMbB%x×+]*)/);
  const target = match ? Number.parseFloat(match[1].replace(/,/g, '')) : 125;
  const suffix = match ? match[2].toUpperCase() : 'K';
  const decimals = match && match[1].includes('.') ? Math.min(2, match[1].split('.')[1].length) : 0;
  const label = (match ? text.replace(match[0], '') : text).trim() || 'followers this year';

  const bg = c.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
  bg.addColorStop(0, '#0f1f17');
  bg.addColorStop(1, '#060907');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  const count = easeOut(seg(p, 0.08, 0.62));
  const exit = seg(p, 0.93, 1);
  const cx = w / 2;
  const cy = h * 0.45;
  const r = Math.min(w, h) * 0.3;

  // Sparkline behind
  c.save();
  c.globalAlpha = 0.55 * (1 - exit);
  const points = 24;
  c.beginPath();
  for (let i = 0; i <= points; i += 1) {
    const t = i / points;
    if (t > count + 0.02) break;
    const x = w * 0.04 + t * w * 0.92;
    const y = h * 0.86 - (t ** 1.6 * 0.5 + hash(i * 4.1) * 0.06) * h * 0.55;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.strokeStyle = hexToRgba(accent, 0.6);
  c.lineWidth = Math.max(2, Math.min(w, h) * 0.006);
  c.stroke();
  c.restore();

  // Ring
  c.lineWidth = r * 0.07;
  c.strokeStyle = 'rgba(255,255,255,0.07)';
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.stroke();
  c.save();
  c.shadowColor = accent;
  c.shadowBlur = r * 0.25;
  c.strokeStyle = accent;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * count * 0.92 + 0.0001);
  c.stroke();
  c.restore();

  const value = (target * count).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  c.save();
  c.globalAlpha = 1 - exit;
  c.fillStyle = '#ffffff';
  const fitted = fitText(c, `${value}${suffix}`, 800, r * 1.6, r * 0.62, 1, 10);
  c.font = font(800, fitted.size);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(`${value}${suffix}`, cx, cy + r * 0.02);

  const lt = easeOut(seg(p, 0.5, 0.66));
  c.globalAlpha = lt * (1 - exit);
  const labelFit = fitText(c, label, 560, w * 0.8, Math.min(w, h) * 0.06, 2, 10);
  c.font = font(560, labelFit.size);
  c.fillStyle = 'rgba(255,255,255,0.86)';
  labelFit.lines.forEach((line, i) => c.fillText(line, cx, cy + r * 1.38 + i * labelFit.size * 1.15 + (1 - lt) * labelFit.size * 0.5));

  const bt = easeBack(seg(p, 0.64, 0.76));
  if (bt > 0) {
    c.globalAlpha = clamp(bt) * (1 - exit);
    const tag = '▲ All-time high';
    c.font = font(650, Math.min(w, h) * 0.03);
    const tw = c.measureText(tag).width + Math.min(w, h) * 0.05;
    const th = Math.min(w, h) * 0.06;
    c.fillStyle = hexToRgba(accent, 0.16);
    roundRect(c, cx - tw / 2, cy - r * 1.42 - th / 2, tw, th, th / 2);
    c.fill();
    c.fillStyle = accent;
    c.fillText(tag, cx, cy - r * 1.42 + 1);
  }
  c.restore();
  grain(c, w, h, frame, 0.03);
};

/* ───────────────────────── Audiogram ───────────────────────── */
const audiogram: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const accent = template.accent;
  c.fillStyle = '#0d0c14';
  c.fillRect(0, 0, w, h);
  const glow = c.createRadialGradient(w * 0.2, h * 0.1, 0, w * 0.2, h * 0.1, Math.max(w, h));
  glow.addColorStop(0, hexToRgba(accent, 0.35));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);

  const portrait = h > w;
  const intro = easeOut(seg(p, 0, 0.12));
  const exit = seg(p, 0.94, 1);
  const cardW = w * (portrait ? 0.86 : 0.76);
  const cardH = h * (portrait ? 0.62 : 0.74);
  const x = (w - cardW) / 2;
  const y = (h - cardH) / 2 + (1 - intro) * h * 0.05;
  c.save();
  c.globalAlpha = intro * (1 - exit);
  c.fillStyle = 'rgba(255,255,255,0.06)';
  c.strokeStyle = 'rgba(255,255,255,0.1)';
  c.lineWidth = 1;
  roundRect(c, x, y, cardW, cardH, Math.min(w, h) * 0.04);
  c.fill();
  c.stroke();

  const pad = Math.min(cardW, cardH) * 0.08;
  const cover = Math.min(cardW, cardH) * 0.26;
  c.save();
  roundRect(c, x + pad, y + pad, cover, cover, cover * 0.18);
  c.clip();
  if (!drawCover(c, media, x + pad, y + pad, cover, cover)) {
    const g = c.createLinearGradient(x + pad, y + pad, x + pad + cover, y + pad + cover);
    g.addColorStop(0, accent);
    g.addColorStop(1, '#ff7ac6');
    c.fillStyle = g;
    c.fillRect(x + pad, y + pad, cover, cover);
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.font = font(800, cover * 0.42);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('MF', x + pad + cover / 2, y + pad + cover / 2);
  }
  c.restore();

  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.fillStyle = '#ffffff';
  c.font = font(650, cover * 0.2);
  c.fillText('The MotionForge Show', x + pad * 1.6 + cover, y + pad + cover * 0.14, cardW - cover - pad * 3);
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.font = font(500, cover * 0.14);
  c.fillText('Episode 12 · Making ideas move', x + pad * 1.6 + cover, y + pad + cover * 0.5, cardW - cover - pad * 3);

  // Waveform
  const bars = portrait ? 34 : 52;
  const waveTop = y + pad * 1.6 + cover;
  const waveH = cardH * 0.24;
  const barGap = (cardW - pad * 2) / bars;
  const playhead = clamp((p - 0.1) / 0.82);
  for (let i = 0; i < bars; i += 1) {
    const t = i / bars;
    const amp = 0.18 + Math.abs(Math.sin(i * 0.7 + frame * 0.22) * Math.sin(i * 0.23 + frame * 0.09)) * 0.72 + hash(i) * 0.1;
    const bh = waveH * amp;
    c.fillStyle = t <= playhead ? accent : 'rgba(255,255,255,0.2)';
    roundRect(c, x + pad + i * barGap, waveTop + (waveH - bh) / 2, barGap * 0.55, bh, barGap * 0.3);
    c.fill();
  }

  // Captions (karaoke)
  const words = (text.trim() || 'Say something worth hearing').split(/\s+/).slice(0, 18);
  const capSize = Math.min(cardW * 0.065, cardH * 0.085);
  c.font = font(700, capSize);
  const lines = wrapLines(c, words.join(' '), cardW - pad * 2).slice(0, 3);
  let spoken = Math.floor(playhead * words.length * 1.05);
  let wordCounter = 0;
  const capTop = waveTop + waveH + cardH * 0.06;
  lines.forEach((line, li) => {
    let cx = x + pad;
    line.split(' ').forEach((word) => {
      const active = wordCounter === spoken;
      c.fillStyle = wordCounter < spoken ? '#ffffff' : active ? accent : 'rgba(255,255,255,0.32)';
      c.fillText(word, cx, capTop + li * capSize * 1.22);
      cx += c.measureText(`${word} `).width;
      wordCounter += 1;
    });
  });
  spoken = Math.min(spoken, words.length);

  // Progress bar
  const barY = y + cardH - pad * 0.9;
  c.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(c, x + pad, barY, cardW - pad * 2, Math.max(3, cardH * 0.012), 4);
  c.fill();
  c.fillStyle = '#ffffff';
  roundRect(c, x + pad, barY, (cardW - pad * 2) * playhead, Math.max(3, cardH * 0.012), 4);
  c.fill();
  c.restore();
};

/* ───────────────────────── Lower Third ───────────────────────── */
const lowerThird: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const accent = template.accent;
  const { main, sub } = splitPair(text, 'Creative Director');
  if (!drawCover(c, media, 0, 0, w, h, 1 + p * 0.06)) {
    const bg = c.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#2a3242');
    bg.addColorStop(1, '#10141c');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    // Soft bokeh
    for (let i = 0; i < 14; i += 1) {
      const bx = hash(i * 2.3) * w + Math.sin(frame * 0.01 + i) * w * 0.01;
      const by = hash(i * 5.7) * h * 0.7;
      const br = Math.min(w, h) * (0.04 + hash(i * 1.3) * 0.08);
      const g = c.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, i % 3 === 0 ? hexToRgba(accent, 0.35) : 'rgba(255,220,180,0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    // Subject silhouette
    c.fillStyle = 'rgba(8,10,14,0.85)';
    c.beginPath();
    c.ellipse(w * 0.62, h * 0.4, Math.min(w, h) * 0.1, Math.min(w, h) * 0.12, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(w * 0.62, h * 0.95, Math.min(w, h) * 0.3, Math.min(w, h) * 0.32, 0, Math.PI, 0);
    c.fill();
  }
  const shade = c.createLinearGradient(0, h * 0.5, 0, h);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.45)');
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);

  const inT = easeOut(seg(p, 0.08, 0.24));
  const subT = easeOut(seg(p, 0.16, 0.3));
  const outT = easeInOut(seg(p, 0.82, 0.94));
  const portrait = h > w;
  const left = w * (portrait ? 0.07 : 0.06);
  const baseY = h * (portrait ? 0.72 : 0.74);
  const nameSize = Math.min(w * (portrait ? 0.075 : 0.042), h * 0.065);
  c.font = font(720, nameSize);
  const nameW = Math.min(w * 0.86, c.measureText(main).width + nameSize * 1.2);
  const plateH = nameSize * 1.7;
  const accentW = nameSize * 0.35;

  c.save();
  c.beginPath();
  c.rect(left, 0, w, h);
  c.clip();
  // Accent bar
  const visW = (nameW + accentW) * inT * (1 - outT);
  c.fillStyle = accent;
  c.fillRect(left, baseY, Math.min(accentW, visW), plateH);
  // Name plate
  c.fillStyle = '#ffffff';
  c.fillRect(left + accentW, baseY, Math.max(0, visW - accentW), plateH);
  c.save();
  c.beginPath();
  c.rect(left + accentW, baseY, Math.max(0, visW - accentW), plateH);
  c.clip();
  c.fillStyle = '#111318';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText(main, left + accentW + nameSize * 0.6 - (1 - inT) * nameSize, baseY + plateH / 2 + 1);
  c.restore();
  // Role plate
  const subSize = nameSize * 0.52;
  c.font = font(560, subSize);
  const subW = Math.min(w * 0.8, c.measureText(sub).width + subSize * 1.6);
  const subVis = subW * subT * (1 - outT);
  c.fillStyle = 'rgba(17,19,24,0.92)';
  c.fillRect(left + accentW, baseY + plateH, subVis, subSize * 2);
  c.save();
  c.beginPath();
  c.rect(left + accentW, baseY + plateH, subVis, subSize * 2);
  c.clip();
  c.fillStyle = '#ffffff';
  c.textBaseline = 'middle';
  c.fillText(sub.toUpperCase(), left + accentW + subSize * 0.8, baseY + plateH + subSize + 1);
  c.restore();
  c.restore();
};

/* ───────────────────────── News Ticker ───────────────────────── */
const newsTicker: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const accent = template.accent;
  const headline = text.trim() || 'Big announcement';
  if (!drawCover(c, media, 0, 0, w, h, 1.04 + p * 0.05)) {
    const bg = c.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0b1a33');
    bg.addColorStop(1, '#050a14');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    // World grid
    c.strokeStyle = 'rgba(120,170,255,0.1)';
    c.lineWidth = 1;
    for (let i = 1; i < 12; i += 1) {
      c.beginPath();
      c.ellipse(w * 0.5, h * 0.42, w * 0.04 * i, h * 0.32, 0, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 1; i < 8; i += 1) {
      c.beginPath();
      c.moveTo(0, h * 0.1 + i * h * 0.08);
      c.lineTo(w, h * 0.1 + i * h * 0.08);
      c.stroke();
    }
    const sweep = (frame * 0.015) % (Math.PI * 2);
    c.fillStyle = 'rgba(120,170,255,0.06)';
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.42);
    c.arc(w * 0.5, h * 0.42, Math.max(w, h) * 0.5, sweep, sweep + 0.5);
    c.fill();
  } else {
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(0, 0, w, h);
  }
  const portrait = h > w;
  const unit = Math.min(w, h);
  const tickerH = unit * 0.075;
  const tickerY = h - tickerH - (portrait ? h * 0.08 : 0);
  const plateH = unit * (portrait ? 0.2 : 0.16);
  const plateY = tickerY - plateH - unit * 0.015;
  const left = w * 0.04;
  const plateW = w * 0.92;
  const inT = easeOut(seg(p, 0.05, 0.2));
  const outT = easeInOut(seg(p, 0.9, 1));

  // Breaking tag
  const tagT = easeBack(seg(p, 0.02, 0.14));
  c.save();
  c.globalAlpha = 1 - outT;
  c.font = font(820, unit * 0.04);
  const tag = 'BREAKING';
  const tagW = c.measureText(tag).width + unit * 0.05;
  const tagH = unit * 0.07;
  c.translate(left, plateY - tagH);
  c.scale(clamp(tagT), 1);
  c.fillStyle = accent;
  c.fillRect(0, 0, tagW, tagH);
  c.fillStyle = '#ffffff';
  c.textBaseline = 'middle';
  c.fillText(tag, unit * 0.025, tagH / 2 + 1);
  c.restore();

  // Headline plate
  c.save();
  c.globalAlpha = 1 - outT;
  c.fillStyle = '#ffffff';
  c.fillRect(left, plateY, plateW * inT, plateH);
  c.beginPath();
  c.rect(left, plateY, plateW * inT, plateH);
  c.clip();
  const fit = fitText(c, headline.toUpperCase(), 800, plateW - unit * 0.08, plateH * 0.42, 2, 10);
  c.font = font(800, fit.size);
  c.fillStyle = '#0d0f14';
  c.textBaseline = 'middle';
  const lineH = fit.size * 1.08;
  fit.lines.forEach((line, i) => c.fillText(line, left + unit * 0.04, plateY + plateH / 2 - ((fit.lines.length - 1) * lineH) / 2 + i * lineH + 1));
  c.restore();

  // Ticker strip
  c.save();
  c.globalAlpha = 1 - outT;
  c.fillStyle = '#0d0f14';
  c.fillRect(0, tickerY, w, tickerH);
  const liveW = unit * 0.16;
  c.fillStyle = accent;
  c.fillRect(0, tickerY, liveW, tickerH);
  c.fillStyle = '#ffffff';
  c.font = font(780, tickerH * 0.42);
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const blink = Math.floor(frame / 15) % 2 === 0;
  c.fillText(`${blink ? '●' : '○'} LIVE`, liveW / 2, tickerY + tickerH / 2 + 1);
  c.beginPath();
  c.rect(liveW, tickerY, w - liveW, tickerH);
  c.clip();
  c.textAlign = 'left';
  c.font = font(560, tickerH * 0.42);
  const crawl = `${headline.toUpperCase()}   •   MARKETS STEADY AFTER OPEN   •   WEATHER: CLEAR SKIES TONIGHT   •   `;
  const crawlW = c.measureText(crawl).width;
  const offset = (frame * unit * 0.006) % crawlW;
  c.fillStyle = 'rgba(255,255,255,0.9)';
  for (let x = liveW + unit * 0.02 - offset; x < w; x += crawlW) c.fillText(crawl, x, tickerY + tickerH / 2 + 1);
  c.restore();

  // Clock bug
  c.save();
  c.globalAlpha = inT * (1 - outT);
  const secs = 41 + Math.floor(p * 7);
  c.font = font(650, unit * 0.034);
  c.textAlign = 'right';
  c.textBaseline = 'top';
  c.fillStyle = 'rgba(0,0,0,0.55)';
  const clock = `19:07:${String(secs).padStart(2, '0')}`;
  const cw = c.measureText(clock).width + unit * 0.04;
  c.fillRect(w - left - cw, unit * 0.05, cw, unit * 0.06);
  c.fillStyle = '#ffffff';
  c.fillText(clock, w - left - unit * 0.02, unit * 0.062);
  c.restore();
};

/* ───────────────────────── Before / After ───────────────────────── */
const beforeAfter: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const accent = template.accent;
  const paint = (graded: boolean) => {
    if (drawCover(c, media, 0, 0, w, h, 1.02)) return;
    // Synthetic landscape: muted vs. vivid grade
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, graded ? '#ff9a5a' : '#8d8f94');
    sky.addColorStop(0.55, graded ? '#ffcf7a' : '#b3b4b7');
    sky.addColorStop(1, graded ? '#2d1b4e' : '#55575c');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    c.fillStyle = graded ? '#ffe9b0' : '#d8d8d8';
    c.beginPath();
    c.arc(w * 0.68, h * 0.42, Math.min(w, h) * 0.09, 0, Math.PI * 2);
    c.fill();
    const layers = graded ? ['#5b2a6e', '#3a1c52', '#1d1030'] : ['#6c6e73', '#55575b', '#3d3f43'];
    layers.forEach((color, i) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += w / 24) {
        const y = h * (0.55 + i * 0.12) + Math.sin(x / w * (5 + i * 2) + i) * h * 0.05 + hash(Math.floor(x) + i) * h * 0.02;
        c.lineTo(x, y);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    });
  };
  const sweep = p < 0.12 ? 0.08 : p < 0.45 ? 0.08 + easeInOut(seg(p, 0.12, 0.45)) * 0.84 : p < 0.7 ? 0.92 - easeInOut(seg(p, 0.45, 0.7)) * 0.42 : 0.5;
  const split = w * sweep;

  c.save();
  if (media) c.filter = 'saturate(1.35) contrast(1.08) brightness(1.04)';
  paint(true);
  c.restore();
  c.save();
  c.beginPath();
  c.rect(0, 0, split, h);
  c.clip();
  if (media) c.filter = 'grayscale(0.85) contrast(0.85) brightness(0.82)';
  paint(false);
  c.restore();
  c.filter = 'none';

  // Divider + handle
  c.fillStyle = '#ffffff';
  c.fillRect(split - 1.5, 0, 3, h);
  const hr = Math.min(w, h) * 0.045;
  c.beginPath();
  c.arc(split, h / 2, hr, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#171817';
  c.font = font(800, hr * 0.8);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('‹ ›', split, h / 2 + 1);

  const unit = Math.min(w, h);
  const pill = (label: string, x: number, align: 'left' | 'right', fill: string, color: string) => {
    c.font = font(700, unit * 0.03);
    const tw = c.measureText(label).width + unit * 0.05;
    const th = unit * 0.06;
    const px = align === 'left' ? x : x - tw;
    c.fillStyle = fill;
    roundRect(c, px, h - th - unit * 0.05, tw, th, th / 2);
    c.fill();
    c.fillStyle = color;
    c.textAlign = 'center';
    c.fillText(label, px + tw / 2, h - th / 2 - unit * 0.05 + 1);
  };
  pill('BEFORE', unit * 0.05, 'left', 'rgba(0,0,0,0.6)', '#ffffff');
  pill('AFTER', w - unit * 0.05, 'right', accent, '#171817');

  const titleT = easeOut(seg(p, 0.02, 0.14));
  if (text.trim()) {
    c.save();
    c.globalAlpha = titleT;
    const fit = fitText(c, text.trim(), 760, w * 0.8, unit * 0.075, 2, 10);
    c.font = font(760, fit.size);
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.shadowColor = 'rgba(0,0,0,0.45)';
    c.shadowBlur = unit * 0.03;
    c.fillStyle = '#ffffff';
    fit.lines.forEach((line, i) => c.fillText(line, w / 2, unit * 0.06 + i * fit.size * 1.08 + (1 - titleT) * unit * 0.02));
    c.restore();
  }
  void frame;
};

export const canvasRenderers: Record<string, CanvasRenderer> = {
  'kinetic-word-stack': kineticWordStack,
  'quote-card': quoteCard,
  'glitch-title': glitchTitle,
  'neon-sign': neonSign,
  'countdown-launch': countdownLaunch,
  'stat-counter': statCounter,
  audiogram,
  'lower-third': lowerThird,
  'news-ticker': newsTicker,
  'before-after': beforeAfter,
  ...explainerRenderers,
  ...explainerKit2,
  ...explainerDiagrams,
  ...explainerKit3,
};
