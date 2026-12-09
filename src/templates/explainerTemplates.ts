import type { CanvasRenderer } from './canvasTemplates';

/**
 * Explainer kit — documentary / editorial templates in the Vox-explainer tradition:
 * paper textures, marker highlights, hand-drawn annotations, odometers and chart builds.
 * Same contract as canvasTemplates: pure functions of (progress, frame, text, media).
 */

type Ctx = CanvasRenderingContext2D;
type Media = HTMLImageElement | HTMLVideoElement | null;

const SANS = '"Mona Sans Variable", "Inter Variable", "Helvetica Neue", Arial, sans-serif';
const SERIF = '"Newsreader", Georgia, "Times New Roman", serif';
const DISPLAY = '"Playfair Display", "Newsreader", Georgia, serif';
const COND = '"Oswald", Impact, "Arial Narrow Bold", sans-serif';
const MONO = '"JetBrains Mono", "Courier New", monospace';

// Canvas text does not wait for web fonts, so ask for them up front (also before an export).
if (typeof document !== 'undefined' && document.fonts) {
  for (const face of ['700 1em "Newsreader"', '400 1em "Newsreader"', 'italic 400 1em "Newsreader"', '700 1em "Playfair Display"', '700 1em "Oswald"', '700 1em "JetBrains Mono"']) {
    document.fonts.load(face).catch(() => undefined);
  }
}
const DURATION = 7;
const RED_PEN = '#E8382B';

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sp = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const f = (weight: number | string, size: number, family = SANS, style = '') =>
  `${style ? `${style} ` : ''}${weight} ${Math.max(1, Math.round(size))}px ${family}`;

/* ───────────────────────── assets ───────────────────────── */

const assetCache = new Map<string, HTMLImageElement>();
function asset(url: string) {
  if (typeof Image === 'undefined') return null;
  let img = assetCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    assetCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
const DEFAULT_PORTRAIT = '/asset/ambassador-cutout.png';
const DEFAULT_AERIAL = '/asset/satellite-relief.jpg';
if (typeof window !== 'undefined') [DEFAULT_PORTRAIT, DEFAULT_AERIAL].forEach(asset);

function mediaSize(media: Media) {
  if (!media) return null;
  const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  return width && height ? { width, height } : null;
}

function drawCover(c: Ctx, media: Media, x: number, y: number, w: number, h: number, zoom = 1, panX = 0, panY = 0) {
  const size = mediaSize(media);
  if (!media || !size) return false;
  const scale = Math.max(w / size.width, h / size.height) * zoom;
  const dw = size.width * scale;
  const dh = size.height * scale;
  c.drawImage(media, x + (w - dw) / 2 + panX * (dw - w) * 0.5, y + (h - dh) / 2 + panY * (dh - h) * 0.5, dw, dh);
  return true;
}

/**
 * Cover-fits media into a w×h box so the focus point (0–1 across the photo) sits as close
 * to the box centre as the crop allows. Returns where the photo lands, relative to the box.
 */
function coverRect(media: Media, w: number, h: number, zoom: number, fx = 0.5, fy = 0.5) {
  const size = mediaSize(media);
  if (!media || !size) return null;
  const scale = Math.max(w / size.width, h / size.height) * zoom;
  const dw = size.width * scale;
  const dh = size.height * scale;
  return { ox: clamp(w / 2 - fx * dw, w - dw, 0), oy: clamp(h / 2 - fy * dh, h - dh, 0), dw, dh };
}

function drawFocused(c: Ctx, media: Media, x: number, y: number, w: number, h: number, zoom: number, fx = 0.5, fy = 0.5) {
  const r = coverRect(media, w, h, zoom, fx, fy);
  if (!media || !r) return null;
  c.drawImage(media, x + r.ox, y + r.oy, r.dw, r.dh);
  return r;
}

const alphaCache = new WeakMap<object, boolean>();
/** True when an uploaded image is a cut-out (has a transparent background). */
function isCutout(media: Media) {
  if (!media || media instanceof HTMLVideoElement) return false;
  const cached = alphaCache.get(media);
  if (cached !== undefined) return cached;
  if (!mediaSize(media)) return false;
  let result = false;
  try {
    const probe = document.createElement('canvas');
    probe.width = 32;
    probe.height = 32;
    const x = probe.getContext('2d', { willReadFrequently: true });
    if (x) {
      x.drawImage(media, 0, 0, 32, 32);
      const data = x.getImageData(0, 0, 32, 32).data;
      let clear = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] < 24) clear += 1;
      result = clear > 32 * 32 * 0.08;
    }
  } catch {
    result = false;
  }
  alphaCache.set(media, result);
  return result;
}

/* ───────────────────────── text ───────────────────────── */

/** Scripts with marks above and below the line (Devanagari, Bengali, Tamil…) need taller lines than Latin. */
const INDIC = new RegExp(`[${String.fromCharCode(0x0900)}-${String.fromCharCode(0x0dff)}]`);
export function isIndic(text: string) {
  return INDIC.test(text);
}
/** Line-height factor for `text`: `base` for Latin, opened up for Indic scripts so vowel marks don't collide. */
export function leadFor(text: string, base: number) {
  return isIndic(text) ? Math.max(base * 1.3, 1.32) : base;
}
const graphemeSegmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
/** Splits into user-perceived characters, so a consonant never shows without its vowel sign (no dotted circles). */
export function graphemes(text: string) {
  return graphemeSegmenter ? Array.from(graphemeSegmenter.segment(text), (s) => s.segment) : [...text];
}

function wrap(c: Ctx, text: string, maxWidth: number) {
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

function fit(c: Ctx, text: string, weight: number | string, maxWidth: number, maxSize: number, maxLines: number, family = SANS, style = '', minSize = 10) {
  let size = maxSize;
  while (size > minSize) {
    c.font = f(weight, size, family, style);
    const lines = wrap(c, text, maxWidth);
    if (lines.length <= maxLines && lines.every((line) => c.measureText(line).width <= maxWidth)) return { size, lines };
    size *= 0.93;
  }
  c.font = f(weight, minSize, family, style);
  return { size: minSize, lines: wrap(c, text, maxWidth).slice(0, maxLines) };
}

function split(text: string, fallback: string) {
  const parts = text.split(/\s*\|\s*|\s+[—–]\s+/).map((part) => part.trim()).filter(Boolean);
  return { main: parts[0] || text.trim(), sub: parts.slice(1).join(' · ') || fallback, parts };
}

/* ───────────────────────── texture & finishing ───────────────────────── */

let paperCanvas: HTMLCanvasElement | null = null;
function paperTexture() {
  if (paperCanvas) return paperCanvas;
  if (typeof document === 'undefined') return null;
  const S = 768;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const x = canvas.getContext('2d');
  if (!x) return null;
  let seed = 1234567;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Soft blotches: a tiny random image upscaled with smoothing.
  const small = document.createElement('canvas');
  small.width = 20;
  small.height = 20;
  const sx = small.getContext('2d');
  if (sx) {
    const img = sx.createImageData(20, 20);
    for (let i = 0; i < 400; i += 1) {
      const v = 234 + rnd() * 21;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v - 3;
      img.data[i * 4 + 2] = v - 9;
      img.data[i * 4 + 3] = 255;
    }
    sx.putImageData(img, 0, 0);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(small, 0, 0, S, S);
  }
  // Fine tooth.
  const img = x.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i += 1) {
    const n = (rnd() - 0.5) * 20;
    img.data[i * 4] += n;
    img.data[i * 4 + 1] += n;
    img.data[i * 4 + 2] += n;
  }
  x.putImageData(img, 0, 0);
  // Fibres.
  x.lineWidth = 1;
  for (let i = 0; i < 320; i += 1) {
    const px = rnd() * S;
    const py = rnd() * S;
    const a = rnd() * Math.PI;
    const l = 6 + rnd() * 28;
    x.strokeStyle = `rgba(110,95,70,${0.04 + rnd() * 0.08})`;
    x.beginPath();
    x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a + 0.7) * l * 0.5, py + Math.sin(a + 0.7) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l);
    x.stroke();
  }
  paperCanvas = canvas;
  return canvas;
}

function paperOverlay(c: Ctx, x: number, y: number, w: number, h: number, alpha = 0.8) {
  const tex = paperTexture();
  if (!tex) return;
  c.save();
  c.globalAlpha = alpha;
  c.globalCompositeOperation = 'multiply';
  const s = Math.max(w, h);
  c.drawImage(tex, x + (w - s) / 2, y + (h - s) / 2, s, s);
  c.restore();
}

function paperBackground(c: Ctx, w: number, h: number, base: string) {
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  paperOverlay(c, 0, 0, w, h, 0.85);
}

let dotCanvas: HTMLCanvasElement | null = null;
function halftone(c: Ctx, x: number, y: number, w: number, h: number, cell: number, alpha: number) {
  if (typeof document === 'undefined') return;
  if (!dotCanvas) {
    dotCanvas = document.createElement('canvas');
    dotCanvas.width = 16;
    dotCanvas.height = 16;
    const d = dotCanvas.getContext('2d');
    if (d) {
      d.fillStyle = '#000';
      d.beginPath();
      d.arc(8, 8, 4.6, 0, Math.PI * 2);
      d.fill();
    }
  }
  const pattern = c.createPattern(dotCanvas, 'repeat');
  if (!pattern) return;
  const k = Math.max(0.2, cell / 16);
  pattern.setTransform(new DOMMatrix().rotateSelf(0, 0, 45).scaleSelf(k, k));
  c.save();
  c.globalAlpha = alpha;
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = pattern;
  c.fillRect(x, y, w, h);
  c.restore();
}

function grain(c: Ctx, w: number, h: number, rawFrame: number, alpha = 0.05) {
  const frame = Math.floor(rawFrame / 2.5);
  c.save();
  c.globalAlpha = alpha;
  const cell = Math.max(2, Math.round(Math.min(w, h) / 200));
  for (let i = 0; i < 320; i += 1) {
    const x = hash(i + frame * 13.1) * w;
    const y = hash(i * 3.7 + frame * 7.3) * h;
    c.fillStyle = hash(i + frame) > 0.5 ? '#fff' : '#000';
    c.fillRect(x, y, cell, cell);
  }
  c.restore();
}

function vignette(c: Ctx, w: number, h: number, strength = 0.5) {
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

/* ───────────────────────── hand-made marks ───────────────────────── */

function tornRect(c: Ctx, x: number, y: number, w: number, h: number, seed: number, amp: number) {
  const pts: Array<[number, number]> = [];
  const step = Math.max(3, amp * 1.3);
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, k: number) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < n; i += 1) {
      const t = i / n;
      const j = (hash(seed + k * 97 + i * 1.37) - 0.5) * amp + (hash(seed + k * 31 + Math.floor(i / 5) * 5.1) - 0.5) * amp * 1.3;
      pts.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]);
    }
  };
  edge(x, y, x + w, y, 0, -1, 1);
  edge(x + w, y, x + w, y + h, 1, 0, 2);
  edge(x + w, y + h, x, y + h, 0, 1, 3);
  edge(x, y + h, x, y, -1, 0, 4);
  c.beginPath();
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.closePath();
}

/** Felt-marker highlight that wipes left → right. Uses multiply so ink stays black. */
function marker(c: Ctx, x: number, y: number, w: number, h: number, t: number, color: string, seed = 1, multiply = true) {
  if (t <= 0) return;
  const ww = w * easeInOut(clamp(t));
  const j = (k: number) => (hash(seed + k) - 0.5) * h * 0.14;
  c.save();
  if (multiply) c.globalCompositeOperation = 'multiply';
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - h * 0.08, y + j(1));
  c.lineTo(x + ww, y + j(2));
  c.lineTo(x + ww + h * 0.1, y + h * 0.5 + j(3));
  c.lineTo(x + ww, y + h + j(4));
  c.lineTo(x - h * 0.04, y + h + j(5));
  c.closePath();
  c.fill();
  c.restore();
}

function handCircle(c: Ctx, cx: number, cy: number, rx: number, ry: number, t: number, color: string, lineWidth: number, seed = 3) {
  if (t <= 0) return;
  const steps = 96;
  const total = Math.PI * 2 * 1.12;
  const a0 = -Math.PI * 0.62 + seed * 0.1;
  const upto = steps * easeInOut(clamp(t));
  c.save();
  c.strokeStyle = color;
  c.lineWidth = lineWidth;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= Math.ceil(upto); i += 1) {
    const k = Math.min(i, upto) / steps;
    const a = a0 + total * k;
    const wob = 1 + Math.sin(a * 2 + seed) * 0.035 + (k - 0.5) * 0.07;
    const px = cx + Math.cos(a) * rx * wob;
    const py = cy + Math.sin(a) * ry * wob;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.stroke();
  c.restore();
}

function handArrow(c: Ctx, x0: number, y0: number, x1: number, y1: number, bend: number, t: number, color: string, lineWidth: number) {
  if (t <= 0) return;
  const mx = (x0 + x1) / 2 + (y1 - y0) * bend;
  const my = (y0 + y1) / 2 - (x1 - x0) * bend;
  const q = (k: number): [number, number] => [
    (1 - k) ** 2 * x0 + 2 * (1 - k) * k * mx + k * k * x1,
    (1 - k) ** 2 * y0 + 2 * (1 - k) * k * my + k * k * y1,
  ];
  const e = easeInOut(clamp(t));
  c.save();
  c.strokeStyle = color;
  c.lineWidth = lineWidth;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const [px, py] = q((e * i) / 40);
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.stroke();
  const head = sp(e, 0.82, 1);
  if (head > 0) {
    const [ex, ey] = q(e);
    const [bx, by] = q(Math.max(0, e - 0.06));
    const ang = Math.atan2(ey - by, ex - bx);
    const len = lineWidth * 4.2 * easeOut(head);
    c.beginPath();
    c.moveTo(ex + Math.cos(ang + 2.6) * len, ey + Math.sin(ang + 2.6) * len);
    c.lineTo(ex, ey);
    c.lineTo(ex + Math.cos(ang - 2.5) * len, ey + Math.sin(ang - 2.5) * len);
    c.stroke();
  }
  c.restore();
}

function tape(c: Ctx, x: number, y: number, w: number, h: number, rot: number, alpha: number, seed: number) {
  if (alpha <= 0) return;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalAlpha = alpha;
  c.fillStyle = 'rgba(236,226,196,0.82)';
  c.shadowColor = 'rgba(0,0,0,0.18)';
  c.shadowBlur = h * 0.25;
  c.shadowOffsetY = h * 0.06;
  tornRect(c, -w / 2, -h / 2, w, h, seed, h * 0.08);
  c.fill();
  c.restore();
}

function magnifier(c: Ctx, x: number, y: number, r: number, color: string) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = r * 0.32;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x - r * 0.15, y - r * 0.15, r * 0.62, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.moveTo(x + r * 0.32, y + r * 0.32);
  c.lineTo(x + r * 0.85, y + r * 0.85);
  c.stroke();
  c.restore();
}

/* ═════════════════════════ 1. Newspaper Clipping ═════════════════════════ */
const newsClipping: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const { parts } = split(text, '');
  const main = parts[0] || 'The city that ran out of water';
  const sub = parts[1] || 'What the numbers reveal about the decade ahead';
  const masthead = parts[2] || 'The Daily Chronicle';

  const desk = c.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
  desk.addColorStop(0, '#47423b');
  desk.addColorStop(1, '#121110');
  c.fillStyle = desk;
  c.fillRect(0, 0, w, h);

  // ── layout in clipping space ──
  const cw = portrait ? w * 0.86 : w * 0.46;
  const pad = cw * 0.065;
  const iw = cw - pad * 2;
  let y = pad;
  const mast = fit(c, masthead, 700, iw, cw * 0.074, 1, DISPLAY);
  const mastY = y;
  y += mast.size * 1.12;
  const rule1 = y;
  y += cw * 0.014;
  const info = cw * 0.019;
  y += info * 1.8;
  const rule2 = y;
  y += cw * 0.045;
  const head = fit(c, main, 700, iw, cw * 0.118, 4, SERIF);
  const headLH = head.size * leadFor(main, 1.06);
  const headY = y;
  y += head.lines.length * headLH + cw * 0.022;
  // Indic scripts have no italic cut, and a synthetic slant mangles their joins, so keep them upright.
  const dekStyle = isIndic(sub) ? '' : 'italic';
  const dek = fit(c, sub, 400, iw, cw * 0.043, 3, SERIF, dekStyle);
  const dekLH = dek.size * leadFor(sub, 1.32);
  const dekY = y;
  y += dek.lines.length * dekLH + cw * 0.035;
  const photoH = iw * (portrait ? 0.56 : 0.48);
  const photoY = y;
  y += photoH + cw * 0.014;
  y += info * 2.4;
  const rows = portrait ? 7 : 5;
  const rowGap = cw * 0.027;
  const bodyY = y;
  y += rows * rowGap + pad * 0.5;
  const ch = y;

  // ── camera: drop in, settle, then push toward the headline ──
  const enter = easeOut(sp(T, 0, 1.1));
  const settle = easeBack(sp(T, 0.1, 1.35));
  const push = easeInOut(sp(T, 1.7, DURATION));
  const s0 = Math.min(1, (h * 0.9) / ch, (w * 0.92) / cw);
  const focusTop = headY - cw * 0.02;
  const focusBottom = dekY + dek.lines.length * dekLH;
  const sT = Math.max(s0, Math.min((w * 0.97) / iw, (h * 0.78) / (focusBottom - focusTop)));
  const s = lerp(s0, sT, push * 0.85) * (1 + (1 - enter) * 0.18);
  const focusY = lerp(ch / 2, (focusTop + focusBottom) / 2, push * 0.85);
  const rot = lerp(-0.22, -0.032, settle) * (1 - push * 0.35);

  c.save();
  c.translate(w / 2, h / 2 + (1 - enter) * h * 0.95);
  c.rotate(rot);
  c.scale(s, s);
  c.translate(-cw / 2, -focusY);

  c.save();
  c.shadowColor = 'rgba(0,0,0,0.55)';
  c.shadowBlur = u * 0.05;
  c.shadowOffsetY = u * 0.02;
  c.fillStyle = '#efe9db';
  tornRect(c, 0, 0, cw, ch, 11, cw * 0.011);
  c.fill();
  c.restore();

  c.save();
  tornRect(c, 0, 0, cw, ch, 11, cw * 0.011);
  c.clip();
  paperOverlay(c, 0, 0, cw, ch, 0.9);
  const age = c.createLinearGradient(0, 0, cw, ch);
  age.addColorStop(0, 'rgba(180,150,90,0.06)');
  age.addColorStop(1, 'rgba(130,95,40,0.2)');
  c.fillStyle = age;
  c.fillRect(0, 0, cw, ch);

  const ink = '#1c1a17';
  c.fillStyle = ink;
  c.textBaseline = 'top';
  c.textAlign = 'center';
  c.font = f(700, mast.size, DISPLAY);
  c.fillText(mast.lines[0] ?? masthead, cw / 2, mastY);
  c.fillRect(pad, rule1, iw, Math.max(1.5, cw * 0.004));
  c.fillRect(pad, rule2, iw, Math.max(1, cw * 0.0016));
  c.fillRect(pad, rule2 + cw * 0.005, iw, Math.max(1, cw * 0.0016));

  // headline + marker sweep line by line
  c.textAlign = 'left';
  c.font = f(700, head.size, SERIF);
  head.lines.forEach((line, i) => {
    const lw = c.measureText(line).width;
    const t0 = 1.45 + i * 0.42;
    marker(c, pad, headY + i * headLH + head.size * 0.1, lw, head.size * 0.92, sp(T, t0, t0 + 0.5), template.accent, i * 3 + 1);
  });
  c.fillStyle = ink;
  head.lines.forEach((line, i) => c.fillText(line, pad, headY + i * headLH));

  c.font = f(400, dek.size, SERIF, dekStyle);
  c.fillStyle = '#3a3631';
  dek.lines.forEach((line, i) => c.fillText(line, pad, dekY + i * dekLH));
  // red-pen underline under the dek's first line
  const ulT = sp(T, 1.6 + head.lines.length * 0.42, 2.2 + head.lines.length * 0.42);
  if (ulT > 0 && dek.lines[0]) {
    const lw = c.measureText(dek.lines[0]).width;
    const uy = dekY + dek.size * (isIndic(sub) ? 1.28 : 1.12);
    c.save();
    c.strokeStyle = RED_PEN;
    c.lineWidth = Math.max(1.5, cw * 0.005);
    c.lineCap = 'round';
    c.beginPath();
    const steps = 30;
    for (let i = 0; i <= steps * easeInOut(ulT); i += 1) {
      const k = i / steps;
      const px = pad + lw * k;
      const py = uy + Math.sin(k * 9 + 1) * cw * 0.0025 + k * cw * 0.004;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
    c.restore();
  }

  // photo block
  c.save();
  c.beginPath();
  c.rect(pad, photoY, iw, photoH);
  c.clip();
  c.fillStyle = '#8d877c';
  c.fillRect(pad, photoY, iw, photoH);
  c.filter = 'grayscale(1) contrast(1.25) brightness(1.04)';
  if (!drawFocused(c, media, pad, photoY, iw, photoH, (template.photoZoom ?? 1) * (1.12 - p * 0.06), template.focus?.x, template.focus?.y)) {
    const studio = c.createRadialGradient(pad + iw * 0.5, photoY + photoH * 0.4, 0, pad + iw * 0.5, photoY + photoH * 0.5, iw * 0.7);
    studio.addColorStop(0, '#cfcac0');
    studio.addColorStop(1, '#5d5850');
    c.fillStyle = studio;
    c.fillRect(pad, photoY, iw, photoH);
    const person = asset(DEFAULT_PORTRAIT);
    const ps = mediaSize(person);
    if (person && ps) {
      const ph2 = photoH * 1.25;
      const pw2 = (ps.width / ps.height) * ph2;
      c.drawImage(person, pad + iw * 0.5 - pw2 / 2, photoY + photoH * 0.12, pw2, ph2);
    }
  }
  c.filter = 'none';
  halftone(c, pad, photoY, iw, photoH, Math.max(3, cw * 0.009), 0.32);
  c.fillStyle = 'rgba(225,215,190,0.16)';
  c.fillRect(pad, photoY, iw, photoH);
  c.restore();
  c.strokeStyle = 'rgba(28,26,23,0.6)';
  c.lineWidth = Math.max(1, cw * 0.0015);
  c.strokeRect(pad, photoY, iw, photoH);

  // body copy as grey bars in three columns
  const colGap = cw * 0.03;
  const colW = (iw - colGap * 2) / 3;
  for (let col = 0; col < 3; col += 1) {
    for (let r = 0; r < rows; r += 1) {
      const last = r === rows - 1;
      const bw = colW * (last ? 0.45 + hash(col * 7 + r) * 0.3 : 0.86 + hash(col * 11 + r * 3) * 0.14);
      c.fillStyle = 'rgba(40,37,33,0.28)';
      c.fillRect(pad + col * (colW + colGap), bodyY + r * rowGap, bw, Math.max(1.5, cw * 0.0095));
    }
  }
  c.restore(); // clip

  const tapeT = easeOut(sp(T, 0.95, 1.35));
  tape(c, cw * 0.1, cw * 0.005, cw * 0.22, cw * 0.062, -0.55, tapeT, 21);
  tape(c, cw * 0.9, cw * 0.005, cw * 0.22, cw * 0.062, 0.5, tapeT, 37);
  c.restore(); // camera

  vignette(c, w, h, 0.55);
  grain(c, w, h, frame, 0.06);
};

/* ═════════════════════════ 2. Photo Annotation ═════════════════════════ */
const photoAnnotate: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const { main, sub } = split(text, 'Satellite view, recorded this morning');
  paperBackground(c, w, h, '#e8e1d2');

  const pw = portrait ? w * 0.82 : w * 0.6;
  const ph = portrait ? h * 0.56 : h * 0.7;
  const pcx = w / 2;
  const pcy = portrait ? h * 0.44 : h * 0.46;
  const border = u * 0.016;
  const drop = easeOut(sp(T, 0, 0.95));
  const rot = lerp(0.14, -0.022, easeBack(sp(T, 0, 1.15)));

  // The circle follows a point picked on the photo, so it stays on the subject in any crop.
  const photo = media && mediaSize(media) ? media : asset(DEFAULT_AERIAL);
  const focus = template.focus ?? { x: 0.5, y: 0.5 };
  const photoZoom = (template.photoZoom ?? 1) * (1.06 + p * 0.1);
  const placed = coverRect(photo, pw, ph, photoZoom, focus.x, focus.y);
  // annotation targets in print-local space (origin = print centre)
  const fx = placed ? -pw / 2 + placed.ox + focus.x * placed.dw : 0;
  const fy = placed ? -ph / 2 + placed.oy + focus.y * placed.dh : 0;
  const rx = Math.min(pw, ph) * (template.focusSize ?? 0.17);
  const ry = rx * 0.82;
  const worldFx = pcx + fx * Math.cos(rot) - fy * Math.sin(rot);
  const worldFy = pcy + fx * Math.sin(rot) + fy * Math.cos(rot);
  const push = easeInOut(sp(T, 2.7, DURATION));
  const camS = lerp(1, portrait ? 1.1 : 1.18, push);
  // Lean toward the circle, but only as far as keeps the whole print (and its label) on screen.
  const keepIn = (target: number, centre: number, half: number, view: number) => {
    const slack = view / (2 * camS) - half - u * 0.03;
    return slack <= 0 ? centre : clamp(target, centre - slack, centre + slack);
  };
  const camX = keepIn(lerp(w / 2, worldFx, push * 0.5), pcx, pw / 2, w);
  const camY = keepIn(lerp(h / 2, worldFy, push * 0.5), h / 2, ph / 2, h);

  c.save();
  c.translate(w / 2, h / 2);
  c.scale(camS, camS);
  c.translate(-camX, -camY);

  c.save();
  c.translate(pcx, pcy + (1 - drop) * h * 0.7);
  c.rotate(rot);
  c.scale(1 + (1 - drop) * 0.25, 1 + (1 - drop) * 0.25);
  c.save();
  c.shadowColor = 'rgba(40,30,15,0.35)';
  c.shadowBlur = u * 0.035;
  c.shadowOffsetY = u * 0.014;
  c.fillStyle = '#fbf9f4';
  c.fillRect(-pw / 2 - border, -ph / 2 - border, pw + border * 2, ph + border * 2);
  c.restore();
  c.save();
  c.beginPath();
  c.rect(-pw / 2, -ph / 2, pw, ph);
  c.clip();
  c.fillStyle = '#6f746f';
  c.fillRect(-pw / 2, -ph / 2, pw, ph);
  c.filter = 'saturate(0.85) contrast(1.06)';
  if (placed && photo) c.drawImage(photo, -pw / 2 + placed.ox, -ph / 2 + placed.oy, placed.dw, placed.dh);
  c.filter = 'none';
  // dim everything except the circled area once it is drawn
  const spot = easeInOut(sp(T, 1.9, 2.6));
  if (spot > 0) {
    c.save();
    c.fillStyle = `rgba(0,0,0,${0.38 * spot})`;
    c.beginPath();
    c.rect(-pw / 2, -ph / 2, pw, ph);
    c.ellipse(fx, fy, rx * 1.12, ry * 1.12, 0, 0, Math.PI * 2, true);
    c.fill('evenodd');
    c.restore();
  }
  c.restore();

  const lw = Math.max(2, u * 0.009);
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.35)';
  c.shadowBlur = lw * 1.5;
  handCircle(c, fx, fy, rx, ry, sp(T, 1.1, 1.95), RED_PEN, lw);
  c.restore();

  // label + arrow
  const label = fit(c, main.toUpperCase(), 850, pw * 0.52, u * (portrait ? 0.05 : 0.045), 2);
  c.font = f(850, label.size);
  const labelW = Math.max(...label.lines.map((line) => c.measureText(line).width));
  const lpad = label.size * 0.32;
  const labelH = label.lines.length * label.size * 1.1 + lpad * 1.2;
  // label sits in the corner opposite the circle; the arrow runs from it to the circle's edge
  const labelLeft = fx > 0;
  const labelTop = fy > 0 || Math.abs(fy) < ph * 0.08;
  const lx = labelLeft ? -pw / 2 + pw * 0.06 : pw / 2 - pw * 0.06 - labelW;
  const ly = labelTop ? -ph / 2 + ph * 0.08 : ph / 2 - ph * 0.08 - labelH;
  const ax = lx + labelW * (labelLeft ? 0.6 : 0.4);
  const ay = labelTop ? ly + labelH + lpad * 0.5 : ly - lpad * 0.5;
  const toLabel = Math.atan2(ay - fy, ax - fx);
  handArrow(c, ax, ay, fx + Math.cos(toLabel) * rx * 1.05, fy + Math.sin(toLabel) * ry * 1.05, labelLeft === labelTop ? -0.22 : 0.22, sp(T, 1.95, 2.55), RED_PEN, lw * 0.9);
  const lt = sp(T, 2.3, 2.75);
  if (lt > 0) {
    c.save();
    const pop = easeBack(lt);
    c.translate(lx, ly);
    c.rotate(-0.025);
    c.scale(pop, pop);
    c.shadowColor = 'rgba(0,0,0,0.3)';
    c.shadowBlur = u * 0.012;
    marker(c, -lpad, 0, labelW + lpad * 2, labelH, 1, template.accent, 9, false);
    c.shadowColor = 'transparent';
    c.fillStyle = '#141414';
    c.textBaseline = 'top';
    c.textAlign = 'left';
    label.lines.forEach((line, i) => c.fillText(line, 0, lpad * 0.7 + i * label.size * 1.1));
    c.restore();
  }
  c.restore(); // print

  // tape on top of the print
  tape(c, pcx + Math.sin(rot) * 0, pcy - ph / 2 - border + (1 - drop) * h * 0.7, u * 0.16, u * 0.045, -0.04 + rot, easeOut(sp(T, 0.75, 1.1)), 51);

  // typewriter caption
  const caption = `FIG. 1 — ${sub}`;
  const capSize = u * (portrait ? 0.034 : 0.03);
  const capY = pcy + ph / 2 + border + u * (portrait ? 0.07 : 0.045);
  const chars = Math.floor(sp(T, 2.9, 2.9 + caption.length * 0.035) * caption.length);
  c.font = f(700, capSize, MONO);
  c.textBaseline = 'top';
  c.textAlign = 'left';
  const capLines = wrap(c, caption, pw);
  let left = chars;
  capLines.forEach((line, i) => {
    const shown = line.slice(0, Math.max(0, left));
    left -= line.length + 1;
    c.fillStyle = '#29251f';
    c.fillText(shown, pcx - pw / 2, capY + i * capSize * 1.35);
    const caretOn = chars > 0 && left < 0 && left > -line.length - 2 && Math.floor(T * 2.4) % 2 === 0;
    if (caretOn) c.fillRect(pcx - pw / 2 + c.measureText(shown).width + capSize * 0.1, capY + i * capSize * 1.35, capSize * 0.55, capSize);
  });
  c.restore(); // camera

  vignette(c, w, h, 0.28);
  grain(c, w, h, frame, 0.05);
};

/* ═════════════════════════ 4. Year Odometer ═════════════════════════ */
const yearOdometer: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const nums = (text.match(/\d+/g) ?? []).map(Number);
  const start = nums[0] ?? 1990;
  const end = nums[1] ?? 2026;
  const caption = text
    .split('|')
    .map((part) => part.trim())
    .filter((part) => part && !/^[\d\s→>~.,–—-]+$|^\d+\s*to\s*\d+$/i.test(part))
    .join(' · ') || 'How much can change in a lifetime';
  const digits = Math.min(6, Math.max(String(start).length, String(end).length));

  paperBackground(c, w, h, '#f1ece2');
  c.strokeStyle = 'rgba(40,30,20,0.05)';
  c.lineWidth = 1;
  const cell = u * 0.06;
  for (let x = (w / 2) % cell; x < w; x += cell) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  for (let y = (h / 2) % cell; y < h; y += cell) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }

  const valueAt = (t: number) => lerp(start, end, easeInOut(sp(t, 0.7, 4.7)));
  const v = valueAt(T);
  const vPrev = valueAt(T - 1 / 30);
  const colPos = (vv: number, place: number) => {
    const pw = 10 ** place;
    const base = Math.floor(vv / pw);
    if (place === 0) return vv;
    return base + clamp(vv - base * pw - (pw - 1));
  };

  c.save();
  const camS = 1 + 0.045 * easeInOut(p);
  c.translate(w / 2, h / 2);
  c.scale(camS, camS);
  c.translate(-w / 2, -h / 2);

  const gap = u * 0.014;
  const tileW = Math.min((w * 0.84 - gap * (digits - 1)) / digits, u * (portrait ? 0.2 : 0.17));
  const tileH = tileW * 1.42;
  const totalW = digits * tileW + (digits - 1) * gap;
  const x0 = (w - totalW) / 2;
  const capMax = u * (portrait ? 0.09 : 0.07);
  const cy = h / 2 - (tileH + u * 0.24 + capMax * 2.3) / 2 + tileH / 2;
  const done = sp(T, 4.6, 5.05);
  const bump = 1 + Math.sin(done * Math.PI) * 0.045;

  c.save();
  c.translate(w / 2, cy);
  c.scale(bump, bump);
  c.translate(-w / 2, -cy);
  for (let i = 0; i < digits; i += 1) {
    const place = digits - 1 - i;
    const enter = easeOut(sp(T, 0.05 + i * 0.08, 0.65 + i * 0.08));
    const tx = x0 + i * (tileW + gap);
    const ty = cy - tileH / 2 + (1 - enter) * u * 0.08;
    c.save();
    c.globalAlpha = enter;
    c.shadowColor = 'rgba(30,20,10,0.35)';
    c.shadowBlur = u * 0.025;
    c.shadowOffsetY = u * 0.01;
    const tg = c.createLinearGradient(0, ty, 0, ty + tileH);
    tg.addColorStop(0, '#242322');
    tg.addColorStop(0.5, '#151514');
    tg.addColorStop(1, '#242322');
    c.fillStyle = tg;
    c.beginPath();
    c.roundRect(tx, ty, tileW, tileH, tileW * 0.1);
    c.fill();
    c.shadowColor = 'transparent';
    c.clip();

    const pos = colPos(v, place);
    const speed = Math.abs(pos - colPos(vPrev, place));
    const step = tileH * 0.95;
    const ghosts = speed > 0.06 ? 5 : 1;
    c.font = f(800, tileH * 0.68);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let gI = 0; gI < ghosts; gI += 1) {
      const pp = pos - (ghosts > 1 ? (speed * gI) / ghosts : 0);
      const d = Math.floor(pp);
      const frac = pp - d;
      c.fillStyle = `rgba(246,241,232,${ghosts > 1 ? 1.6 / ghosts : 1})`;
      for (let k = -1; k <= 1; k += 1) {
        const digit = (((d + k) % 10) + 10) % 10;
        c.fillText(String(digit), tx + tileW / 2, cy + (1 - enter) * u * 0.08 + (k - frac) * step + tileH * 0.03);
      }
    }
    const shade = c.createLinearGradient(0, ty, 0, ty + tileH);
    shade.addColorStop(0, 'rgba(0,0,0,0.75)');
    shade.addColorStop(0.24, 'rgba(0,0,0,0)');
    shade.addColorStop(0.76, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.75)');
    c.fillStyle = shade;
    c.fillRect(tx, ty, tileW, tileH);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(tx, ty + tileH / 2 - 1, tileW, 2);
    c.fillStyle = 'rgba(255,255,255,0.06)';
    c.fillRect(tx, ty + tileH / 2 + 1, tileW, 1);
    c.restore();
  }
  c.restore();

  // timeline ruler with playhead
  const ry = cy + tileH / 2 + u * 0.13;
  const re = easeOut(sp(T, 0.3, 0.95));
  const ppy = u * (portrait ? 0.022 : 0.016);
  c.save();
  c.globalAlpha = re;
  c.fillStyle = 'rgba(25,22,18,0.75)';
  c.fillRect(0, ry, w, Math.max(1, u * 0.002));
  const yMin = Math.floor(v - w / 2 / ppy) - 1;
  const yMax = Math.ceil(v + w / 2 / ppy) + 1;
  c.font = f(800, u * (portrait ? 0.034 : 0.028));
  c.textAlign = 'center';
  c.textBaseline = 'top';
  for (let yr = yMin; yr <= yMax; yr += 1) {
    const x = w / 2 + (yr - v) * ppy;
    const major = yr % 10 === 0;
    const len = major ? u * 0.04 : yr % 5 === 0 ? u * 0.025 : u * 0.012;
    c.fillRect(x - 0.5, ry - len, Math.max(1, u * 0.0016), len);
    if (major) c.fillText(String(yr), x, ry + u * 0.018);
  }
  for (const [yr, col] of [[start, '#1c1a17'], [end, template.accent]] as Array<[number, string]>) {
    const x = w / 2 + (yr - v) * ppy;
    if (x < -20 || x > w + 20) continue;
    c.fillStyle = col;
    c.strokeStyle = '#1c1a17';
    c.lineWidth = Math.max(1, u * 0.002);
    c.beginPath();
    c.arc(x, ry, u * 0.009, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(25,22,18,0.75)';
  }
  const fade = c.createLinearGradient(0, 0, w, 0);
  fade.addColorStop(0, 'rgba(241,236,226,1)');
  fade.addColorStop(0.18, 'rgba(241,236,226,0)');
  fade.addColorStop(0.82, 'rgba(241,236,226,0)');
  fade.addColorStop(1, 'rgba(241,236,226,1)');
  c.fillStyle = fade;
  c.fillRect(0, ry - u * 0.06, w, u * 0.12);
  // playhead
  c.fillStyle = RED_PEN;
  c.fillRect(w / 2 - u * 0.0015, ry - u * 0.07, u * 0.003, u * 0.085);
  c.beginPath();
  c.moveTo(w / 2 - u * 0.014, ry - u * 0.085);
  c.lineTo(w / 2 + u * 0.014, ry - u * 0.085);
  c.lineTo(w / 2, ry - u * 0.065);
  c.closePath();
  c.fill();
  c.restore();

  // caption with marker
  const capT = easeOut(sp(T, 4.85, 5.55));
  if (capT > 0) {
    const cf = fit(c, caption, 860, w * 0.88, capMax, 2);
    const cy2 = ry + u * 0.11;
    c.font = f(860, cf.size);
    c.textAlign = 'center';
    c.textBaseline = 'top';
    cf.lines.forEach((line, i) => {
      const lw = c.measureText(line).width;
      const yy = cy2 + i * cf.size * 1.14 + (1 - capT) * u * 0.03;
      marker(c, w / 2 - lw / 2, yy + cf.size * 0.12, lw, cf.size * 0.9, sp(T, 5.25 + i * 0.35, 5.85 + i * 0.35), template.accent, 5 + i);
      c.globalAlpha = capT;
      c.fillStyle = '#16140f';
      c.fillText(line, w / 2, yy);
      c.globalAlpha = 1;
    });
  }
  c.restore(); // camera

  grain(c, w, h, frame, 0.045);
};

/* ═════════════════════════ 5. Search Bar Typing ═════════════════════════ */
const searchTyping: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const query = text.replace(/\s*\|\s*/g, ' ').trim() || 'why is the sky blue';

  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#f7f8fa');
  bg.addColorStop(1, '#e7eaf0');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(20,30,50,0.06)';
  const dg = u * 0.04;
  for (let x = dg / 2; x < w; x += dg) for (let y = dg / 2; y < h; y += dg) c.fillRect(x, y, Math.max(1, u * 0.002), Math.max(1, u * 0.002));

  // typing schedule with human rhythm
  const typeStart = 0.8;
  const typeDur = Math.min(2.4, Math.max(0.9, query.length * 0.08));
  let total = 0;
  const glyphs = graphemes(query);
  const weights = glyphs.map((ch, i) => {
    const wgt = 0.6 + hash(i * 4.1) * 0.9 + (glyphs[i - 1] === ' ' ? 0.7 : 0) + (ch === ' ' ? 0.3 : 0);
    total += wgt;
    return total;
  });
  const typed = weights.filter((cum) => typeStart + (cum / total) * typeDur <= T).length;
  const typingDone = typeStart + typeDur;
  const typedStr = glyphs.slice(0, typed).join('');
  const indic = isIndic(query);

  const pop = easeBack(sp(T, 0, 0.6));
  const toTop = easeInOut(sp(T, 4.3, 5.1));
  const barW = portrait ? w * 0.9 : Math.min(w * 0.68, u * 1.35);
  const barH = u * (portrait ? 0.135 : 0.11);
  const barCy = lerp(h * (portrait ? 0.3 : 0.24), h * (portrait ? 0.14 : 0.13), toTop);
  const barFade = 1 - easeInOut(sp(T, 4.7, 5.3));
  const barScale = lerp(0.88, 1, pop) * lerp(1, 0.8, toTop);
  const bx = w / 2 - barW / 2;
  const by = barCy - barH / 2;

  // dropdown (drawn before the bar so the bar sits on top)
  const showAt = typeStart + (weights[Math.min(1, weights.length - 1)] / total) * typeDur;
  const open = easeOut(sp(T, showAt, showAt + 0.35)) * (1 - easeInOut(sp(T, 4.1, 4.4)));
  const suggestions = indic
    ? [query, `${query} पूरी खबर`, `${query} 60 सेकंड में`, `${query} सच क्या है`]
    : [query, `${query} explained`, `${query} in 60 seconds`, `${query} facts`];
  const rowH = barH * 0.78;
  const row1Cy = by + barH + u * 0.012 + rowH * 0.5 + rowH * 0.15;
  if (open > 0 && typed > 0) {
    c.save();
    c.translate(w / 2, barCy);
    c.scale(barScale, barScale);
    c.translate(-w / 2, -barCy);
    const cardH = (suggestions.length * rowH + rowH * 0.3) * open;
    const cy0 = by + barH + u * 0.012;
    c.shadowColor = 'rgba(20,30,60,0.16)';
    c.shadowBlur = u * 0.04;
    c.shadowOffsetY = u * 0.012;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.roundRect(bx, cy0, barW, cardH, barH * 0.3);
    c.fill();
    c.shadowColor = 'transparent';
    c.save();
    c.beginPath();
    c.rect(bx, cy0, barW, cardH);
    c.clip();
    const hl = sp(T, 3.75, 3.95);
    suggestions.forEach((s, i) => {
      const ry = cy0 + rowH * 0.15 + i * rowH;
      if (i === 0 && hl > 0) {
        c.fillStyle = `rgba(30,60,120,${0.07 * hl})`;
        c.fillRect(bx, ry, barW, rowH);
      }
      magnifier(c, bx + barH * 0.5, ry + rowH / 2, rowH * 0.18, '#9aa0aa');
      const tx = bx + barH * 0.95;
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.font = f(450, rowH * 0.36);
      c.fillStyle = '#3c4048';
      const shownPrefix = typedStr;
      c.fillText(shownPrefix, tx, ry + rowH / 2);
      const pw = c.measureText(shownPrefix).width;
      c.font = f(750, rowH * 0.36);
      c.fillStyle = '#16181d';
      const rest = s.slice(shownPrefix.length);
      const maxRest = barW - (tx - bx) - pw - barH * 0.3;
      const restG = graphemes(rest);
      let n = restG.length;
      while (n > 1 && c.measureText(restG.slice(0, n).join('')).width > maxRest) n -= 1;
      c.fillText(n === restG.length ? rest : `${restG.slice(0, n - 1).join('')}…`, tx + pw, ry + rowH / 2);
    });
    c.restore();
    c.restore();
  }

  // search bar
  c.save();
  c.translate(w / 2, barCy);
  c.scale(barScale, barScale);
  c.translate(-w / 2, -barCy);
  c.globalAlpha = clamp(pop * 1.4) * barFade;
  c.shadowColor = 'rgba(20,30,60,0.18)';
  c.shadowBlur = u * 0.045;
  c.shadowOffsetY = u * 0.014;
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(bx, by, barW, barH, barH / 2);
  c.fill();
  c.shadowColor = 'transparent';
  c.strokeStyle = 'rgba(20,30,60,0.08)';
  c.lineWidth = Math.max(1, u * 0.0015);
  c.stroke();
  magnifier(c, bx + barH * 0.5, barCy, barH * 0.2, '#7d838e');
  // go button
  c.fillStyle = template.accent;
  c.beginPath();
  c.arc(bx + barW - barH * 0.5, barCy, barH * 0.33, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#ffffff';
  c.lineWidth = barH * 0.06;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(bx + barW - barH * 0.62, barCy);
  c.lineTo(bx + barW - barH * 0.38, barCy);
  c.moveTo(bx + barW - barH * 0.47, barCy - barH * 0.09);
  c.lineTo(bx + barW - barH * 0.38, barCy);
  c.lineTo(bx + barW - barH * 0.47, barCy + barH * 0.09);
  c.stroke();
  // text + caret
  const tx = bx + barH * 0.95;
  const innerW = barW - barH * 1.95;
  c.font = f(500, barH * 0.36);
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  const tw = c.measureText(typedStr).width;
  const scroll = Math.max(0, tw - innerW);
  c.save();
  c.beginPath();
  c.rect(tx, by, innerW + barH * 0.05, barH);
  c.clip();
  if (typed === 0) {
    c.fillStyle = '#a3a8b1';
    c.fillText(indic ? 'यहाँ खोजें' : 'Search anything', tx, barCy);
  }
  c.fillStyle = '#16181d';
  c.fillText(typedStr, tx - scroll, barCy);
  const caretOn = T < 4.3 && (T < typingDone + 0.1 || Math.floor(T * 2.2) % 2 === 0) && T > 0.5;
  if (caretOn) {
    c.fillStyle = template.accent;
    c.fillRect(tx - scroll + tw + barH * 0.03, barCy - barH * 0.22, Math.max(1.5, barH * 0.03), barH * 0.44);
  }
  c.restore();
  // loading line
  const load = sp(T, 4.35, 5.0);
  if (load > 0 && load < 1) {
    c.save();
    c.beginPath();
    c.roundRect(bx, by, barW, barH, barH / 2);
    c.clip();
    c.fillStyle = template.accent;
    c.fillRect(bx, by + barH - barH * 0.06, barW * easeInOut(load), barH * 0.06);
    c.restore();
  }
  c.restore();

  // cursor → click first suggestion
  const move = easeInOut(sp(T, 3.15, 3.85));
  const cursorOut = 1 - sp(T, 4.3, 4.6);
  if (move > 0 && cursorOut > 0) {
    const tx2 = bx + barW * 0.42;
    const ty2 = row1Cy;
    const cxp = lerp(w * 0.92, tx2, move) + Math.sin(move * Math.PI) * u * 0.04;
    const cyp = lerp(h * 0.96, ty2, move);
    const click = sp(T, 3.95, 4.15);
    if (click > 0) {
      c.strokeStyle = `rgba(30,60,120,${0.35 * (1 - click)})`;
      c.lineWidth = Math.max(1.5, u * 0.004);
      c.beginPath();
      c.arc(tx2, ty2, u * 0.06 * easeOut(click), 0, Math.PI * 2);
      c.stroke();
    }
    const cs = u * 0.0024 * (click > 0 && click < 1 ? 0.88 : 1);
    c.save();
    c.globalAlpha = cursorOut;
    c.translate(cxp, cyp);
    c.scale(cs, cs);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 17);
    c.lineTo(4.5, 13);
    c.lineTo(7.5, 20);
    c.lineTo(10.2, 18.8);
    c.lineTo(7.2, 12.2);
    c.lineTo(12.6, 12.2);
    c.closePath();
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#111';
    c.lineWidth = 1.3;
    c.shadowColor = 'rgba(0,0,0,0.3)';
    c.shadowBlur = 4;
    c.fill();
    c.shadowColor = 'transparent';
    c.stroke();
    c.restore();
  }

  // the answer: big type, word by word, marker on the last line
  if (T > 4.6) {
    const big = fit(c, query, 880, w * (portrait ? 0.88 : 0.8), u * (portrait ? 0.16 : 0.13), 4);
    const lh = big.size * leadFor(query, 1.08);
    const blockTop = h * 0.5 - (big.lines.length * lh) / 2;
    c.font = f(880, big.size);
    c.textBaseline = 'top';
    let wi = 0;
    big.lines.forEach((line, li) => {
      const lw = c.measureText(line).width;
      const yy = blockTop + li * lh;
      if (li === big.lines.length - 1) {
        marker(c, w / 2 - lw / 2, yy + big.size * 0.14, lw, big.size * 0.86, sp(T, 5.75, 6.35), template.accent === '#FFFFFF' ? '#FFE45C' : hexAlpha(template.accent, 0.4), 13);
      }
      let x = w / 2 - lw / 2;
      c.textAlign = 'left';
      for (const word of line.split(' ')) {
        const t0 = 4.85 + wi * 0.09;
        const e = easeBack(sp(T, t0, t0 + 0.4));
        const ww = c.measureText(word).width;
        if (e > 0) {
          c.save();
          c.globalAlpha = clamp(sp(T, t0, t0 + 0.25));
          c.translate(x + ww / 2, yy + big.size / 2 + (1 - e) * big.size * 0.35);
          c.scale(0.9 + e * 0.1, 0.9 + e * 0.1);
          c.fillStyle = '#121418';
          c.fillText(word, -ww / 2, -big.size / 2);
          c.restore();
        }
        x += ww + c.measureText(' ').width;
        wi += 1;
      }
    });
  }
  void frame;
};

function hexAlpha(hex: string, alpha: number) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((ch) => ch + ch).join('') : clean;
  const value = Number.parseInt(full.slice(0, 6), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

/* ═════════════════════════ 6. Ranked Bars ═════════════════════════ */
type BarItem = { label: string; value: number; decimals: number; unit: string };
function parseBars(text: string) {
  const items: BarItem[] = [];
  const titles: string[] = [];
  for (const part of text.split(/\s*[|\n;]\s*/).filter(Boolean)) {
    const m = part.match(/^(.*?)[\s:=]+(-?\d[\d,]*(?:\.\d+)?)\s*(%|[a-zA-Z]{1,3})?$/);
    if (m && m[1].trim()) {
      const raw = m[2].replace(/,/g, '');
      items.push({ label: m[1].trim(), value: Number.parseFloat(raw), decimals: (raw.split('.')[1] ?? '').length, unit: m[3] ?? '' });
    } else {
      titles.push(part);
    }
  }
  return { items, titles };
}

const rankedBars: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  let { items, titles } = parseBars(text);
  if (items.length < 2) {
    const fallback = parseBars('India 1441 | China 1425 | USA 341 | Indonesia 279 | Pakistan 245 | Most populous countries');
    items = fallback.items;
    if (!titles.length) titles = fallback.titles;
  }
  items = items.slice(0, 7).sort((a, b) => b.value - a.value);
  const title = titles[0] ?? 'Who comes out on top';
  const subtitle = titles[1] ?? '';
  const n = items.length;

  const paper = template.paper ?? '#f3efe6';
  const ink = template.ink ?? '#16140f';
  paperBackground(c, w, h, paper);
  c.save();
  const camS = 1 + 0.04 * easeInOut(sp(T, 3.5, DURATION));
  c.translate(w / 2, h / 2);
  c.scale(camS, camS);
  c.translate(-w / 2, -h / 2);

  const m = u * 0.075;
  const tt = easeOut(sp(T, 0.1, 0.7));
  const tf = fit(c, title, 850, w - m * 2 - u * 0.03, u * (portrait ? 0.075 : 0.062), 2);
  const titleTop = portrait ? h * 0.09 : h * 0.08;
  c.globalAlpha = tt;
  c.fillStyle = template.accent;
  c.fillRect(m, titleTop + tf.size * 0.12, u * 0.012, tf.lines.length * tf.size * 1.08 - tf.size * 0.2);
  c.fillStyle = ink;
  c.font = f(850, tf.size);
  c.textBaseline = 'top';
  c.textAlign = 'left';
  tf.lines.forEach((line, i) => c.fillText(line, m + u * 0.03, titleTop + i * tf.size * 1.08 + (1 - tt) * u * 0.02));
  let chartTop = titleTop + tf.lines.length * tf.size * 1.08 + u * 0.03;
  if (subtitle) {
    c.font = f(500, u * 0.028);
    c.fillStyle = hexAlpha(ink, 0.62);
    c.fillText(subtitle, m + u * 0.03, chartTop);
    chartTop += u * 0.05;
  }
  c.globalAlpha = 1;
  chartTop += u * 0.05;
  const chartBottom = h - (portrait ? h * 0.1 : u * 0.08);
  const rowH = Math.min((chartBottom - chartTop) / n, u * (portrait ? 0.3 : 0.16));
  const rowsTop = chartTop + (portrait ? ((chartBottom - chartTop) - rowH * n) * 0.35 : 0);

  const fmt = (item: BarItem, value: number) => `${value.toLocaleString('en-US', { minimumFractionDigits: item.decimals, maximumFractionDigits: item.decimals })}${item.unit}`;
  const max = items[0].value || 1;
  const badge = rowH * (portrait ? 0.34 : 0.5);
  c.font = f(850, rowH * (portrait ? 0.3 : 0.38));
  const valueRoom = Math.max(...items.map((it) => c.measureText(fmt(it, it.value)).width)) + u * 0.03;
  c.font = f(750, rowH * 0.36);
  const labelW = portrait ? 0 : Math.min(w * 0.26, Math.max(...items.map((it) => c.measureText(it.label).width)) + u * 0.03);
  const barX = m + badge + u * 0.02 + labelW;
  const barMax = w - m - barX - valueRoom;

  // gridlines
  const rawStep = max / 4;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= rawStep) ?? rawStep;
  const ga = easeOut(sp(T, 0.4, 1.0));
  for (let g = 0; g <= max + 1e-9; g += step) {
    const gx = barX + (barMax * g) / max;
    c.fillStyle = hexAlpha(ink, 0.1 * ga);
    c.fillRect(gx, rowsTop - u * 0.02, Math.max(1, u * 0.0014), rowH * n + u * 0.02);
  }

  items.forEach((item, i) => {
    const t0 = 0.95 + i * 0.2;
    const grow = easeOut(sp(T, t0, t0 + 1.0));
    const appear = easeOut(sp(T, t0 - 0.1, t0 + 0.3));
    const ry = rowsTop + i * rowH;
    const thick = rowH * (portrait ? 0.42 : 0.66);
    const barY = portrait ? ry + rowH * 0.42 : ry + (rowH - thick) / 2;
    const top = i === 0;
    c.globalAlpha = appear;
    // rank badge
    const bcx = m + badge / 2;
    const bcy = barY + thick / 2;
    c.fillStyle = top ? template.accent : ink;
    c.beginPath();
    c.arc(bcx, bcy, badge / 2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = top ? '#16140f' : paper;
    c.font = f(800, badge * 0.5);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(i + 1), bcx, bcy + badge * 0.03);
    // label
    c.fillStyle = ink;
    c.font = f(750, rowH * (portrait ? 0.28 : 0.36));
    if (portrait) {
      c.textAlign = 'left';
      c.textBaseline = 'bottom';
      c.fillText(item.label, barX, barY - rowH * 0.06);
    } else {
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.fillText(item.label, barX - u * 0.02, barY + thick / 2);
    }
    // bar
    const bw = Math.max(thick * 0.1, (barMax * item.value) / max) * grow;
    c.fillStyle = top ? template.accent : hexAlpha(ink, 0.86);
    c.beginPath();
    c.roundRect(barX, barY, bw, thick, Math.min(thick * 0.12, bw / 2));
    c.fill();
    if (top) {
      c.fillStyle = 'rgba(0,0,0,0.08)';
      c.fillRect(barX, barY + thick * 0.82, bw, thick * 0.18);
    }
    // counting value
    c.fillStyle = ink;
    c.font = f(850, rowH * (portrait ? 0.3 : 0.38));
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(fmt(item, item.value * grow), barX + bw + u * 0.016, barY + thick / 2);
    c.globalAlpha = 1;
  });

  // red-pen circle on the leader's value
  const first = items[0];
  c.font = f(850, rowH * (portrait ? 0.3 : 0.38));
  const vw = c.measureText(fmt(first, first.value)).width;
  const thick0 = rowH * (portrait ? 0.42 : 0.66);
  const b0y = (portrait ? rowsTop + rowH * 0.42 : rowsTop + (rowH - thick0) / 2) + thick0 / 2;
  handCircle(c, barX + barMax + u * 0.016 + vw / 2, b0y, vw * 0.68 + u * 0.02, rowH * 0.36, sp(T, 3.4, 4.1), RED_PEN, Math.max(2, u * 0.006), 5);
  c.restore();

  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 7. Editorial Poster Cutout ═════════════════════════ */
const posterCutout: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const { main, sub } = split(text, 'Do the work nobody sees');
  const word = main.toUpperCase();
  const accent = template.accent;
  const ink = template.ink ?? '#141311';
  const cream = template.paper ?? '#e9e1d0';

  const uploaded = media && mediaSize(media) ? media : null;
  const cutout = uploaded ? isCutout(uploaded) : true;
  const subject = uploaded ?? asset(DEFAULT_PORTRAIT);

  // background
  if (uploaded && !cutout) {
    c.fillStyle = '#111';
    c.fillRect(0, 0, w, h);
    c.filter = 'grayscale(1) contrast(1.2) brightness(0.9)';
    drawFocused(c, uploaded, 0, 0, w, h, (template.photoZoom ?? 1) * (1.04 + p * 0.06), template.focus?.x, template.focus?.y);
    c.filter = 'none';
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = accent;
    c.globalAlpha = 0.55;
    c.fillRect(0, 0, w, h);
    c.restore();
  } else {
    paperBackground(c, w, h, cream);
    const cIn = easeBack(sp(T, 0.05, 0.75));
    const cr = (portrait ? w * 0.4 : h * 0.36) * cIn * (1 + 0.03 * p);
    c.fillStyle = accent;
    c.beginPath();
    c.arc(w / 2, portrait ? h * 0.5 : h * 0.52, Math.max(0, cr), 0, Math.PI * 2);
    c.fill();
    halftone(c, 0, 0, w, h, Math.max(3, u * 0.008), 0.05);
  }

  // giant word — letters rise out of a mask, slow parallax drift
  const wf = fit(c, word, 700, w * 0.94, portrait ? h * 0.24 : h * 0.5, portrait ? 2 : 1, COND, '', 12);
  c.font = f(700, wf.size, COND);
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  const asc = c.measureText('H').actualBoundingBoxAscent || wf.size * 0.75;
  // Indic words carry vowel marks above the head-line and below the base, so the reveal mask and the
  // line gap have to make room for them.
  const indicWord = isIndic(word);
  const markTop = indicWord ? Math.max(asc, ...wf.lines.map((l) => c.measureText(l).actualBoundingBoxAscent || 0)) : asc;
  const markBottom = indicWord ? Math.max(wf.size * 0.04, ...wf.lines.map((l) => c.measureText(l).actualBoundingBoxDescent || 0)) : wf.size * 0.04;
  const lineGap = indicWord ? (markTop + markBottom) * 1.06 : asc * 1.08;
  const subjectH = portrait ? h * 0.7 : h * 0.9;
  const headTop = h - subjectH * 0.93;
  const firstBase = Math.max(h * 0.06 + asc, headTop + asc * 0.55 - (wf.lines.length - 1) * lineGap);
  const wordTop = firstBase - asc;
  const drift = lerp(u * 0.02, -u * 0.02, p);
  let li0 = 0;
  wf.lines.forEach((line, li) => {
    const lw = c.measureText(line).width;
    const base = wordTop + asc + li * lineGap;
    c.save();
    c.beginPath();
    c.rect(0, base - markTop - wf.size * 0.1, w, markTop + markBottom + wf.size * 0.1);
    c.clip();
    let x = w / 2 - lw / 2 + drift;
    // animate whole user-perceived characters: splitting a Devanagari syllable leaves dotted circles
    const units = graphemes(line);
    for (let k = 0; k < units.length; k += 1) {
      const ch = units[k];
      const t0 = 0.3 + (li0 + k) * 0.055;
      const e = easeOut(sp(T, t0, t0 + 0.6));
      c.fillStyle = uploaded && !cutout ? cream : ink;
      c.fillText(ch, x, base + (1 - e) * asc * 1.2);
      x += c.measureText(ch).width;
    }
    li0 += units.length;
    c.restore();
  });

  // subject
  const ms = mediaSize(subject);
  if (subject && ms && cutout) {
    const rise = easeOut(sp(T, 0.6, 1.5));
    const ph = subjectH;
    const pw = (ms.width / ms.height) * ph;
    const scale = 1 + 0.06 * p + (1 - rise) * 0.05;
    c.save();
    c.globalAlpha = clamp(rise * 1.5);
    c.translate(w / 2, h + (1 - rise) * h * 0.35);
    c.scale(scale, scale);
    c.shadowColor = 'rgba(20,10,5,0.35)';
    c.shadowBlur = u * 0.03;
    c.shadowOffsetX = u * 0.012;
    c.shadowOffsetY = u * 0.006;
    c.drawImage(subject, -pw / 2, -ph, pw, ph);
    c.restore();
  }

  // caption tag
  const capT = easeOut(sp(T, 1.7, 2.3));
  if (capT > 0) {
    const cap = sub;
    const mm = u * 0.05;
    const cf = fit(c, cap, 800, w * (portrait ? 0.8 : 0.42), u * 0.052, 2);
    c.font = f(800, cf.size);
    const cw = Math.max(...cf.lines.map((l) => c.measureText(l).width));
    const padX = cf.size * 0.6;
    const boxH = cf.lines.length * cf.size * 1.2 + cf.size * 0.7;
    const bx = portrait ? w / 2 - (cw + padX * 2) / 2 : mm;
    const by = h - mm - boxH;
    c.save();
    c.translate((1 - capT) * -u * 0.1, 0);
    c.globalAlpha = capT;
    c.fillStyle = ink;
    c.fillRect(bx, by, (cw + padX * 2) * capT, boxH);
    c.fillStyle = cream;
    c.textAlign = 'left';
    c.textBaseline = 'top';
    cf.lines.forEach((l, i) => c.fillText(l, bx + padX, by + cf.size * 0.4 + i * cf.size * 1.2));
    c.restore();
  }

  grain(c, w, h, frame, 0.055);
};

export const explainerRenderers: Record<string, CanvasRenderer> = {
  'news-clipping': newsClipping,
  'photo-annotate': photoAnnotate,
  'year-odometer': yearOdometer,
  'search-typing': searchTyping,
  'ranked-bars': rankedBars,
  'poster-cutout': posterCutout,
};

/** Shared with explainerKit2.ts. */
export {
  clamp, lerp, sp, easeOut, easeInOut, easeBack, hash, f, asset, mediaSize, isCutout, drawFocused, coverRect,
  wrap, fit, paperBackground, paperOverlay, halftone, grain, vignette, tornRect, marker, handCircle, handArrow, tape, hexAlpha,
  SANS, SERIF, DISPLAY, COND, MONO, DURATION, RED_PEN, DEFAULT_PORTRAIT,
};
export type { Ctx, Media };
