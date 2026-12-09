import type { CanvasRenderer } from './canvasTemplates';
import {
  asset,
  clamp,
  COND,
  type Ctx,
  drawFocused,
  DURATION,
  easeBack,
  easeInOut,
  easeOut,
  f,
  fit,
  grain,
  handArrow,
  handCircle,
  hash,
  hexAlpha,
  lerp,
  marker,
  mediaSize,
  paperBackground,
  RED_PEN,
  SANS,
  SERIF,
  sp,
  vignette,
} from './explainerTemplates';

/**
 * Explainer kit, part three: chapter cards, corrections, checklists, a line chart that
 * tells one story, and a spectrum scale. Moves taken from documentary editing practice:
 * arrive-from-oversize, torn-paper reveals, stroke-drawn charts with a camera that
 * follows the pen, and staggered (domino) builds.
 *
 * As in part two, pen marks advance on twos (12 fps) and boil slightly; camera moves
 * stay smooth.
 */

const onTwos = (t: number) => Math.floor(t * 12) / 12;
const boil = (t: number) => Math.floor(t * 8) % 3;
const slots = (text: string) => text.split('|').map((part) => part.trim());

function luminance(hex: string) {
  const v = Number.parseInt(hex.replace('#', '').slice(0, 6), 16);
  return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
}

function themeOf(template: { accent: string; paper?: string; ink?: string }) {
  const paper = template.paper ?? '#f1ede4';
  const ink = template.ink ?? '#161513';
  return {
    paper,
    ink,
    dark: luminance(paper) < 0.4,
    accent: template.accent,
    onAccent: luminance(template.accent) > 0.55 ? '#161513' : '#ffffff',
  };
}

/** Zooms the whole frame about a point. Call inside save/restore. */
function zoomAbout(c: Ctx, w: number, h: number, zoom: number, cx = w / 2, cy = h / 2) {
  c.translate(w / 2, h / 2);
  c.scale(zoom, zoom);
  c.translate(-cx, -cy);
}

/** Scales about a point that stays where it is on screen. Call inside save/restore. */
function scaleAbout(c: Ctx, zoom: number, cx: number, cy: number) {
  c.translate(cx, cy);
  c.scale(zoom, zoom);
  c.translate(-cx, -cy);
}

/** A straight pen stroke with a slight hand wobble, drawn up to t (0–1). */
function penLine(c: Ctx, x0: number, y0: number, x1: number, y1: number, t: number, color: string, lw: number, seed: number) {
  if (t <= 0) return;
  const e = easeInOut(clamp(t));
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = -(y1 - y0) / len;
  const ny = (x1 - x0) / len;
  const n = Math.max(6, Math.round(len / (lw * 3)));
  c.save();
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const k = (i / n) * e;
    const wob = Math.sin(k * 8 + seed) * lw * 0.4 + (hash(seed * 7 + i) - 0.5) * lw * 0.3;
    const px = x0 + (x1 - x0) * k + nx * wob;
    const py = y0 + (y1 - y0) * k + ny * wob;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.stroke();
  c.restore();
}

/** Hand-drawn tick: a short down-stroke, then a long flick up. */
function handTick(c: Ctx, x: number, y: number, s: number, t: number, color: string, lw: number, seed: number) {
  penLine(c, x - s * 0.42, y - s * 0.02, x - s * 0.1, y + s * 0.34, sp(t, 0, 0.35), color, lw, seed);
  penLine(c, x - s * 0.1, y + s * 0.34, x + s * 0.5, y - s * 0.5, sp(t, 0.3, 1), color, lw, seed + 3);
}

/** Text on a highlighter sweep. On dark paper the sweep is opaque and the text flips colour. */
function highlightedLine(
  c: Ctx, line: string, x: number, y: number, size: number, t: number, textAlpha: number,
  theme: ReturnType<typeof themeOf>, seed: number, align: 'left' | 'center' = 'center',
) {
  const lw = c.measureText(line).width;
  const left = align === 'center' ? x - lw / 2 : x;
  marker(c, left - size * 0.15, y + size * 0.06, lw + size * 0.3, size * 1.0, t, theme.accent, seed, !theme.dark);
  c.globalAlpha = textAlpha;
  c.fillStyle = theme.dark && t > 0.6 ? theme.onAccent : theme.ink;
  c.textAlign = 'left';
  c.fillText(line, left, y);
  c.globalAlpha = 1;
}

/* ═════════════════════════ 1. Chapter Card ═════════════════════════ */

const CHAPTER_LIGHT_BG = '/asset/chapter-light.webp';
if (typeof window !== 'undefined') asset(CHAPTER_LIGHT_BG);

/** Warm dark backdrop that mirrors the light image: deep umber with a soft gold sweep on the right. */
function chapterDarkBackground(c: Ctx, w: number, h: number) {
  c.fillStyle = '#17120e';
  c.fillRect(0, 0, w, h);
  const r = Math.max(w, h);
  const pool = c.createRadialGradient(w * 0.32, h * 0.52, 0, w * 0.32, h * 0.52, r * 0.7);
  pool.addColorStop(0, 'rgba(78, 58, 40, 0.55)');
  pool.addColorStop(1, 'rgba(78, 58, 40, 0)');
  c.fillStyle = pool;
  c.fillRect(0, 0, w, h);
  const sweep = c.createRadialGradient(w * 1.05, h * 0.05, r * 0.18, w * 1.05, h * 0.05, r * 0.62);
  sweep.addColorStop(0, 'rgba(201, 146, 72, 0)');
  sweep.addColorStop(0.55, 'rgba(201, 146, 72, 0.22)');
  sweep.addColorStop(0.7, 'rgba(201, 146, 72, 0.06)');
  sweep.addColorStop(1, 'rgba(201, 146, 72, 0)');
  c.fillStyle = sweep;
  c.fillRect(0, 0, w, h);
}

const chapterCard: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const num = raw[0] || '02';
  const title = raw[1] || 'The year everything moved online';
  const sub = raw.length > 2 ? raw[2] : 'How a stopgap became the normal way to work';
  const darkMode = /^dark/i.test(raw[3] ?? '');
  const base = themeOf(template);
  const th = darkMode ? { ...base, dark: true, paper: '#17120e', ink: '#f3ebdf' } : { ...base, dark: false, paper: '#f3e6d4', ink: '#1d1712' };

  // background: an uploaded picture, or the light / dark backdrop; it drifts very slightly
  const bgZoom = 1.04 + 0.04 * easeInOut(p);
  if (media && mediaSize(media)) {
    drawFocused(c, media, 0, 0, w, h, bgZoom * (template.photoZoom ?? 1), template.focus?.x, template.focus?.y);
    // soften it so the type always reads
    c.fillStyle = darkMode ? 'rgba(18, 13, 9, 0.58)' : 'rgba(246, 236, 222, 0.62)';
    c.fillRect(0, 0, w, h);
  } else if (darkMode) {
    chapterDarkBackground(c, w, h);
  } else {
    const light = asset(CHAPTER_LIGHT_BG);
    if (!light || !drawFocused(c, light, 0, 0, w, h, bgZoom, 0.5, 0.5)) paperBackground(c, w, h, th.paper);
  }

  // ── the giant numeral: bleeds off the edge, drifts the other way to the title (parallax)
  c.font = f(700, 100, COND);
  const perPx = c.measureText(num).width / 100 || 0.5;
  let ns = portrait ? h * 0.46 : h * 1.08;
  const maxW = portrait ? w * 1.02 : w * 0.48;
  if (perPx * ns > maxW) ns = maxW / perPx;
  const numIn = easeOut(sp(T, 0.05, 1.5));
  const drift = easeInOut(p);
  const nx = (portrait ? w * 1.03 : w * 1.03) + (1 - numIn) * u * 0.12 - drift * u * 0.035;
  const ny = portrait ? h * 0.47 : h * 0.5 + ns * 0.36;
  c.save();
  c.font = f(700, ns, COND);
  c.textAlign = 'right';
  c.textBaseline = 'alphabetic';
  c.globalAlpha = numIn;
  if (!th.dark) c.globalCompositeOperation = 'multiply';
  c.fillStyle = th.accent;
  c.fillText(num, nx, ny);
  c.globalCompositeOperation = 'source-over';
  // a hairline ink outline a touch off register, like a two-colour print
  c.globalAlpha = numIn * 0.85;
  c.strokeStyle = hexAlpha(th.ink, th.dark ? 0.4 : 0.6);
  c.lineWidth = Math.max(1.5, u * 0.0028);
  c.strokeText(num, nx - u * 0.009, ny - u * 0.007);
  c.restore();

  // ── title block, on the opposite side, with its own slow push
  const left = w * (portrait ? 0.08 : 0.075);
  const tw = portrait ? w * 0.84 : w * 0.42;
  const tf = fit(c, title, 700, tw, u * (portrait ? 0.1 : 0.098), 3, SERIF, '', u * 0.04);
  const sf = sub ? fit(c, sub, 400, tw, u * (portrait ? 0.048 : 0.044), 2, SERIF, 'italic', u * 0.024) : null;
  const lineH = tf.size * 1.06;
  const ruleGap = u * 0.06;
  const titleH = tf.lines.length * lineH;
  const subH = sf ? u * 0.035 + sf.lines.length * sf.size * 1.32 : 0;
  const blockH = ruleGap + titleH + subH;
  const top = portrait ? h * 0.56 : (h - blockH) / 2;

  c.save();
  scaleAbout(c, 1 + 0.035 * easeInOut(p), left, top + blockH / 2);

  // rule draws left → right
  const rule = easeInOut(sp(T, 0.45, 1.05));
  c.fillStyle = th.ink;
  c.fillRect(left, top, tw * 0.16 * rule, Math.max(2, u * 0.0045));

  // title lines rise out from behind a mask, one after another
  c.font = f(700, tf.size, SERIF);
  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.fillStyle = th.ink;
  tf.lines.forEach((line, i) => {
    const ly = top + ruleGap + i * lineH;
    const k = easeOut(sp(T, 0.8 + i * 0.16, 1.55 + i * 0.16));
    if (k <= 0) return;
    c.save();
    c.beginPath();
    c.rect(left - u * 0.02, ly - tf.size * 0.1, tw + u * 0.2, lineH + tf.size * 0.12);
    c.clip();
    c.fillText(line, left, ly + (1 - k) * lineH * 1.05);
    c.restore();
  });

  if (sf) {
    const st = easeOut(sp(T, 1.5 + tf.lines.length * 0.16, 2.2 + tf.lines.length * 0.16));
    c.globalAlpha = st;
    c.font = f(400, sf.size, SERIF, 'italic');
    c.fillStyle = hexAlpha(th.ink, 0.74);
    const sy = top + ruleGap + titleH + u * 0.035;
    sf.lines.forEach((line, i) => c.fillText(line, left + (1 - st) * u * 0.02, sy + i * sf.size * 1.32));
    c.globalAlpha = 1;
  }
  c.restore();
  vignette(c, w, h, th.dark ? 0.4 : 0.1);
  grain(c, w, h, frame, 0.045);
};

/* ═════════════════════════ 2. Correction ═════════════════════════ */

const correction: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const claim = raw[0] || 'Most of the plastic we recycle gets recycled';
  const fix = raw[1] || 'Fewer than one in ten plastic items ever is';
  const note = raw.length > 2 ? raw[2] : 'Source: OECD Global Plastics Outlook';
  const th = themeOf(template);

  paperBackground(c, w, h, th.paper);

  const tw = portrait ? w * 0.84 : w * 0.64;
  const cf = fit(c, claim, 500, tw, u * (portrait ? 0.088 : 0.07), 3, SERIF, '', u * 0.03);
  const ff = fit(c, fix, 800, tw, u * (portrait ? 0.082 : 0.066), 4, SANS, '', u * 0.03);
  const noteSize = u * (portrait ? 0.03 : 0.027);
  const claimLH = cf.size * 1.22;
  const fixLH = ff.size * 1.25;
  const claimH = cf.lines.length * claimLH;
  const fixH = ff.lines.length * fixLH;
  const arrowGap = u * (portrait ? 0.16 : 0.13);
  const noteH = note ? noteSize * 2.6 : 0;
  const top = (h - (claimH + arrowGap + fixH + noteH)) / 2;
  const fixTop = top + claimH + arrowGap;

  // camera starts close on the claim, then pulls back to show the fact
  const pull = easeInOut(sp(T, 2.3, 3.5));
  const zoom = lerp(1.14, 1, pull) + 0.025 * easeInOut(sp(T, 3.5, DURATION));
  const cy = lerp(top + claimH / 2, h / 2, pull);
  c.save();
  zoomAbout(c, w, h, zoom, w / 2, cy);

  // the claim, then a red pen through every line
  const struck = sp(T, 2.6, 3.2);
  c.font = f(500, cf.size, SERIF);
  c.textBaseline = 'top';
  c.textAlign = 'center';
  cf.lines.forEach((line, i) => {
    const ly = top + i * claimLH;
    const appear = easeOut(sp(T, 0.25 + i * 0.22, 0.8 + i * 0.22));
    c.globalAlpha = appear * lerp(1, 0.42, struck);
    c.fillStyle = th.ink;
    c.fillText(line, w / 2, ly + (1 - appear) * u * 0.02);
    c.globalAlpha = 1;
    const lw = c.measureText(line).width;
    const s0 = 1.45 + i * 0.32;
    penLine(
      c, w / 2 - lw / 2 - cf.size * 0.2, ly + cf.size * 0.58, w / 2 + lw / 2 + cf.size * 0.2, ly + cf.size * 0.5,
      sp(H, s0, s0 + 0.36), RED_PEN, Math.max(3, u * 0.009), 11 + i * 5 + boil(T),
    );
  });

  // pen arrow from the struck claim down to the fact
  handArrow(
    c, w / 2 - u * 0.02, top + claimH + arrowGap * 0.12, w / 2 + u * 0.015, fixTop - arrowGap * 0.16, 0.22,
    sp(H, 2.75, 3.25), RED_PEN, Math.max(3, u * 0.008),
  );

  // the fact, written in and highlighted line by line
  c.font = f(800, ff.size, SANS);
  c.textBaseline = 'top';
  ff.lines.forEach((line, i) => {
    const ly = fixTop + i * fixLH;
    const appear = easeOut(sp(T, 3.1 + i * 0.18, 3.6 + i * 0.18));
    const hi = sp(H, 3.7 + i * 0.28, 4.15 + i * 0.28);
    highlightedLine(c, line, w / 2, ly + (1 - appear) * u * 0.02, ff.size, hi, appear, th, 40 + i);
  });

  if (note) {
    const nt = easeOut(sp(T, 4.6, 5.2));
    c.globalAlpha = nt;
    c.font = f(500, noteSize, SANS);
    c.fillStyle = hexAlpha(th.ink, 0.6);
    c.textAlign = 'center';
    c.fillText(note, w / 2, fixTop + fixH + noteSize * 1.4);
    c.globalAlpha = 1;
  }
  c.restore();
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 3. Checklist ═════════════════════════ */

const checklist: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'Before you sign the lease';
  const given = raw.slice(1).filter(Boolean).slice(0, 5);
  const list = given.length ? given : ['Test the water pressure', 'Ask who pays for repairs', 'x Pay the deposit in cash', 'Read the break clause'];
  const items = list.map((item) => {
    const m = item.match(/^(?:x|✗|✕)\s+(.*)$/i);
    return { label: m ? m[1] : item, crossed: Boolean(m) };
  });
  const n = items.length;
  const th = themeOf(template);

  paperBackground(c, w, h, th.paper);

  // notepad rules and a margin line
  const left = portrait ? w * 0.12 : w * 0.2;
  const right = portrait ? w * 0.92 : w * 0.8;
  const rowH = Math.min(u * (portrait ? 0.2 : 0.13), (h * (portrait ? 0.56 : 0.6)) / n);
  const tf = fit(c, title, 700, right - left, u * (portrait ? 0.078 : 0.07), 2, SERIF, '', u * 0.03);
  const titleH = tf.lines.length * tf.size * 1.12;
  const top = (h - (titleH + rowH * 0.7 + n * rowH)) / 2;
  const firstRow = top + titleH + rowH * 0.7;

  // the camera eases toward whichever row is being ticked
  const active = clamp((T - 2.2) / 0.6, 0, n - 1);
  const focusY = lerp(h / 2, firstRow + (active + 0.5) * rowH, 0.18 * easeInOut(sp(T, 1.8, 2.6)));
  c.save();
  zoomAbout(c, w, h, 1.02 + 0.04 * easeInOut(p), w / 2, focusY);

  const ruleIn = easeInOut(sp(T, 0, 0.8));
  c.fillStyle = hexAlpha(th.dark ? th.ink : '#3d6fb6', th.dark ? 0.1 : 0.16);
  for (let ry = firstRow + rowH - 1; ry < h * 1.2; ry += rowH) c.fillRect(0, ry, w * ruleIn, Math.max(1, u * 0.002));
  for (let ry = firstRow - 1; ry > -h * 0.2; ry -= rowH) c.fillRect(0, ry, w * ruleIn, Math.max(1, u * 0.002));
  const marginX = left - u * 0.035;
  c.fillStyle = hexAlpha(RED_PEN, 0.45 * ruleIn);
  c.fillRect(marginX, -h, Math.max(1.5, u * 0.003), h * 3);

  // title, then a highlighter under it
  c.font = f(700, tf.size, SERIF);
  c.textBaseline = 'top';
  const tIn = easeOut(sp(T, 0.2, 0.75));
  tf.lines.forEach((line, i) => {
    highlightedLine(c, line, left, top + i * tf.size * 1.12 + (1 - tIn) * u * 0.02, tf.size, sp(H, 0.8 + i * 0.25, 1.25 + i * 0.25), tIn, th, 70 + i, 'left');
  });

  const box = rowH * 0.42;
  const textX = left + box + rowH * 0.32;
  const lf = Math.min(
    ...items.map((item) => fit(c, item.label, 600, right - textX, rowH * 0.4, 1, SANS, '', u * 0.024).size),
  );
  const penW = Math.max(2.5, u * 0.0075);
  items.forEach((item, i) => {
    const rowY = firstRow + i * rowH;
    const cy = rowY + rowH * 0.5;
    const appear = easeOut(sp(T, 0.9 + i * 0.16, 1.4 + i * 0.16));
    if (appear <= 0) return;
    const shift = (1 - appear) * u * 0.04;
    const t0 = 2.2 + i * 0.6;
    const mark = sp(H, t0, t0 + 0.4);
    const done = sp(T, t0 + 0.3, t0 + 0.7);

    // box, drawn as four quick pen strokes
    const bx = left + shift;
    const by = cy - box / 2;
    const boxPen = Math.max(1.5, u * 0.0045);
    const ink = hexAlpha(th.ink, 0.85 * appear);
    const bt = sp(T, 0.9 + i * 0.16, 1.5 + i * 0.16);
    penLine(c, bx, by, bx + box, by + box * 0.02, sp(bt, 0, 0.25), ink, boxPen, 3 + i);
    penLine(c, bx + box, by + box * 0.02, bx + box * 0.98, by + box, sp(bt, 0.25, 0.5), ink, boxPen, 5 + i);
    penLine(c, bx + box * 0.98, by + box, bx + box * 0.01, by + box * 0.97, sp(bt, 0.5, 0.75), ink, boxPen, 7 + i);
    penLine(c, bx + box * 0.01, by + box * 0.97, bx, by, sp(bt, 0.75, 1), ink, boxPen, 9 + i);

    // label
    c.font = f(600, lf, SANS);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.globalAlpha = appear * (item.crossed ? lerp(1, 0.45, done) : 1);
    c.fillStyle = th.ink;
    c.fillText(item.label, textX + shift, cy);
    c.globalAlpha = 1;
    const lw = c.measureText(item.label).width;

    if (item.crossed) {
      const s = box * 0.9;
      const bcx = bx + box / 2;
      penLine(c, bcx - s / 2, cy - s / 2, bcx + s / 2, cy + s / 2, sp(mark, 0, 0.5), RED_PEN, penW, 20 + i + boil(T));
      penLine(c, bcx + s / 2, cy - s / 2, bcx - s / 2, cy + s / 2, sp(mark, 0.5, 1), RED_PEN, penW, 24 + i + boil(T));
      penLine(c, textX - lf * 0.15, cy + lf * 0.05, textX + lw + lf * 0.2, cy - lf * 0.02, sp(H, t0 + 0.35, t0 + 0.7), RED_PEN, penW * 0.85, 30 + i + boil(T));
    } else {
      handTick(c, bx + box * 0.55, cy - box * 0.1, box * 1.2, mark, th.dark ? th.accent : '#1d4fa8', penW * 1.1, 40 + i + boil(T));
    }
  });
  c.restore();
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 4. Line Chart ═════════════════════════ */

/** A believable, slightly bumpy series that trends up (or down) — same shape every render. */
function trendSeries(falling: boolean, n = 16) {
  return Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1);
    if (i === 0) return falling ? 0.86 : 0.12;
    if (i === n - 1) return falling ? 0.1 : 0.9;
    const trend = falling ? 1 - k : k;
    const bump = (hash(i * 3.1 + 7) - 0.5) * 0.2 + Math.sin(i * 1.7) * 0.05;
    return clamp(0.12 + trend * 0.76 + bump, 0.04, 0.96);
  });
}

const lineChart: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'Homes sold each month';
  const falling = /^(fall|down|drop|declin|shrink)/i.test(raw[1] ?? '');
  const th = themeOf(template);
  const tone = falling ? (th.dark ? '#FF6B5E' : '#D2382C') : th.dark ? '#4ADE80' : '#1E9A4E';

  paperBackground(c, w, h, th.paper);

  const values = trendSeries(falling);
  const n = values.length;
  const x0 = w * (portrait ? 0.1 : 0.1);
  const x1 = w * (portrait ? 0.9 : 0.9);
  const yTop = h * (portrait ? 0.32 : 0.32);
  const yBot = h * (portrait ? 0.78 : 0.84);
  const pts = values.map((v, i) => [lerp(x0, x1, i / (n - 1)), lerp(yBot, yTop, v)] as [number, number]);

  const draw = easeInOut(sp(T, 0.5, 3.6)) * (n - 1);
  const seg = Math.min(n - 2, Math.floor(draw));
  const k = draw - seg;
  const tip: [number, number] = [lerp(pts[seg][0], pts[seg + 1][0], k), lerp(pts[seg][1], pts[seg + 1][1], k)];

  // camera rides with the pen on a softened path, then pulls back
  let wy = 0;
  let wsum = 0;
  pts.forEach(([, py], i) => {
    const g = Math.exp(-(((i - draw) / 1.8) ** 2));
    wy += py * g;
    wsum += g;
  });
  const settle = easeInOut(sp(T, 3.3, 4.5));
  const zoom = lerp(1.35, 1, settle) + 0.025 * easeInOut(sp(T, 4.5, DURATION));
  const followX = lerp(x0, x1, draw / (n - 1));
  // keep the view inside the frame so the start of the line is never cut off
  const halfW = w / 2 / zoom;
  const halfH = h / 2 / zoom;
  const camX = clamp(lerp(followX, w / 2, settle), halfW, w - halfW);
  const camY = clamp(lerp(lerp((yTop + yBot) / 2, wy / wsum, 0.5), h / 2, settle), halfH, h - halfH);
  c.save();
  zoomAbout(c, w, h, zoom, camX, camY);

  const gridIn = easeInOut(sp(T, 0, 0.8));
  c.fillStyle = hexAlpha(th.ink, 0.08);
  for (let g = 1; g <= 4; g += 1) c.fillRect(x0, lerp(yBot, yTop, g / 4), (x1 - x0) * gridIn, Math.max(1, u * 0.002));
  c.fillStyle = hexAlpha(th.ink, 0.6);
  c.fillRect(x0, yBot, (x1 - x0) * gridIn, Math.max(2, u * 0.004));

  // area, line, pen tip
  c.beginPath();
  c.moveTo(pts[0][0], yBot);
  for (let i = 0; i <= seg; i += 1) c.lineTo(pts[i][0], pts[i][1]);
  c.lineTo(tip[0], tip[1]);
  c.lineTo(tip[0], yBot);
  c.closePath();
  const fill = c.createLinearGradient(0, yTop, 0, yBot);
  fill.addColorStop(0, hexAlpha(tone, th.dark ? 0.32 : 0.26));
  fill.addColorStop(1, hexAlpha(tone, 0.02));
  c.fillStyle = fill;
  c.fill();

  c.strokeStyle = tone;
  c.lineWidth = Math.max(3, u * 0.011);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= seg; i += 1) c.lineTo(pts[i][0], pts[i][1]);
  c.lineTo(tip[0], tip[1]);
  c.stroke();

  // a single soft ring goes out from the end point once the line lands
  const ring = sp(T, 3.7, 4.6);
  if (ring > 0 && ring < 1) {
    c.strokeStyle = hexAlpha(tone, 0.5 * (1 - ring));
    c.lineWidth = Math.max(2, u * 0.005);
    c.beginPath();
    c.arc(tip[0], tip[1], u * (0.02 + 0.06 * easeOut(ring)), 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = tone;
  c.strokeStyle = th.paper;
  c.lineWidth = Math.max(2, u * 0.006);
  c.beginPath();
  c.arc(tip[0], tip[1], u * 0.018, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();

  // title in screen space over a paper fade; its colour stays constant
  const fade = c.createLinearGradient(0, 0, 0, h * 0.3);
  fade.addColorStop(0, hexAlpha(th.paper, 1));
  fade.addColorStop(0.7, hexAlpha(th.paper, 0.92));
  fade.addColorStop(1, hexAlpha(th.paper, 0));
  c.fillStyle = fade;
  c.fillRect(0, 0, w, h * 0.3);
  const tf = fit(c, title, 700, w * (portrait ? 0.84 : 0.8), u * (portrait ? 0.085 : 0.08), 2, SERIF, '', u * 0.03);
  c.font = f(700, tf.size, SERIF);
  c.fillStyle = th.ink;
  c.textAlign = portrait ? 'center' : 'left';
  c.textBaseline = 'top';
  tf.lines.forEach((line, i) => c.fillText(line, portrait ? w / 2 : x0, h * (portrait ? 0.11 : 0.08) + i * tf.size * 1.1));
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 5. Spectrum Scale ═════════════════════════ */

const percent = (value: string | undefined, fallback: number) => {
  const v = Number.parseFloat((value ?? '').replace(/[^\d.-]/g, ''));
  return clamp(Number.isFinite(v) ? v : fallback, 0, 100) / 100;
};

function rgbOf(hex: string) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((ch) => ch + ch).join('') : clean.slice(0, 6);
  const v = Number.parseInt(full, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function toOklab([r, g, b]: number[]) {
  const lin = (x: number) => {
    const v = x / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q];
}

function fromOklab([L, A, Bb]: number[]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * Bb) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * Bb) ** 3;
  const q = (L - 0.0894841775 * A - 1.291485548 * Bb) ** 3;
  const enc = (x: number) => {
    const v = clamp(x, 0, 1);
    return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  };
  return [
    enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * q),
    enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * q),
    enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * q),
  ];
}

/** Mixes two colours in OKLab, so the steps between stay clean instead of going muddy. */
function mixOklab(a: string, b: string, k: number) {
  const A = toOklab(rgbOf(a));
  const B = toOklab(rgbOf(b));
  const [r, g, bl] = fromOklab(A.map((v, i) => lerp(v, B[i], k)));
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const spectrum: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'How strict are the new building rules?';
  const leftEnd = raw[1] || 'Relaxed';
  const rightEnd = raw[2] || 'Strict';
  const label = raw.length > 3 ? raw[3] : 'This year';
  const from = percent(raw[4], 22);
  const to = percent(raw[5], 81);
  const th = themeOf(template);

  paperBackground(c, w, h, th.paper);
  // soft pool of light behind the scale
  const glow = c.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, Math.max(w, h) * 0.6);
  glow.addColorStop(0, th.dark ? hexAlpha(th.accent, 0.07) : 'rgba(255,255,255,0.35)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);

  const x0 = w * (portrait ? 0.09 : 0.13);
  const x1 = w * (portrait ? 0.91 : 0.87);
  const barY = h * (portrait ? 0.56 : 0.6);
  const trackH = u * (portrait ? 0.064 : 0.07);

  const slide = sp(T, 2.7, 4.1);
  const pos = from + (to - from) * (slide < 1 ? easeBack(easeInOut(slide) * 0.92 + slide * 0.08) : 1);
  const needleX = lerp(x0, x1, clamp(pos, -0.02, 1.02));

  c.save();
  zoomAbout(c, w, h, 1 + 0.045 * easeInOut(p), lerp(w / 2, needleX, 0.12 * easeInOut(sp(T, 2.4, 4.4))), barY - u * 0.05);

  // title
  const tf = fit(c, title, 700, portrait ? w * 0.84 : w * 0.7, u * (portrait ? 0.084 : 0.076), 3, SERIF, '', u * 0.03);
  const tIn = easeOut(sp(T, 0.1, 0.65));
  c.font = f(700, tf.size, SERIF);
  c.fillStyle = th.ink;
  c.textAlign = 'center';
  c.textBaseline = 'bottom';
  const titleBottom = barY - u * (portrait ? 0.3 : 0.24);
  c.globalAlpha = tIn;
  tf.lines.forEach((line, i) => {
    c.fillText(line, w / 2, titleBottom - (tf.lines.length - 1 - i) * tf.size * 1.1 + (1 - tIn) * u * 0.02);
  });
  c.globalAlpha = 1;

  // five graded tints of one colour, paper → accent, falling into place left to right
  const N = 5;
  const gap = u * 0.009;
  const segW = (x1 - x0 - gap * (N - 1)) / N;
  // start from a quiet neutral (paper nudged toward ink), not the paper itself
  const base = mixOklab(th.paper, th.ink, th.dark ? 0.26 : 0.1);
  const r = Math.min(trackH / 2, u * 0.03);
  const activeSeg = Math.min(N - 1, Math.max(0, Math.floor(pos * N)));
  const settled = sp(T, 4.0, 4.5);
  for (let i = 0; i < N; i += 1) {
    const k = sp(H, 0.5 + i * 0.1, 0.85 + i * 0.1);
    if (k <= 0) continue;
    const lift = i === activeSeg ? easeOut(settled) * trackH * 0.16 : 0;
    const sh = trackH * easeBack(k) + lift * 2;
    const sx = x0 + i * (segW + gap);
    c.fillStyle = mixOklab(base, th.accent, (i / (N - 1)) ** 0.85);
    const radii = [i === 0 ? r : r * 0.25, i === N - 1 ? r : r * 0.25, i === N - 1 ? r : r * 0.25, i === 0 ? r : r * 0.25];
    c.beginPath();
    c.roundRect(sx, barY - sh / 2, segW, sh, radii);
    c.fill();
  }
  // a fine outline round the whole track, so pale tints still read on pale paper
  const outlineIn = sp(T, 1.0, 1.3);
  if (outlineIn > 0) {
    c.strokeStyle = hexAlpha(th.ink, 0.18 * outlineIn);
    c.lineWidth = Math.max(1, u * 0.002);
    for (let i = 0; i < N; i += 1) {
      const sx = x0 + i * (segW + gap);
      const radii = [i === 0 ? r : r * 0.25, i === N - 1 ? r : r * 0.25, i === N - 1 ? r : r * 0.25, i === 0 ? r : r * 0.25];
      c.beginPath();
      c.roundRect(sx, barY - trackH / 2, segW, trackH, radii);
      c.stroke();
    }
  }

  // fine ruler under the track
  for (let i = 0; i <= 20; i += 1) {
    const tk = sp(H, 1.0 + i * 0.03, 1.2 + i * 0.03);
    if (tk <= 0) continue;
    const major = i % 10 === 0;
    c.fillStyle = hexAlpha(th.ink, major ? 0.6 : 0.28);
    c.fillRect(lerp(x0, x1, i / 20) - 0.5, barY + trackH / 2 + u * 0.018, Math.max(1.5, u * 0.0026), u * (major ? 0.03 : 0.016) * easeOut(tk));
  }

  // the two ends, in serif italic
  const endSize = u * (portrait ? 0.05 : 0.044);
  const endIn = easeOut(sp(T, 1.35, 1.9));
  c.globalAlpha = endIn;
  c.font = f(500, endSize, SERIF, 'italic');
  c.fillStyle = hexAlpha(th.ink, 0.85);
  c.textBaseline = 'top';
  const endY = barY + trackH / 2 + u * 0.07 + (1 - endIn) * u * 0.015;
  c.textAlign = 'left';
  c.fillText(leftEnd, x0, endY);
  c.textAlign = 'right';
  c.fillText(rightEnd, x1, endY);
  c.globalAlpha = 1;

  const needleTop = barY - trackH / 2 - u * 0.055;
  const needleBot = barY + trackH / 2 + u * 0.012;
  const lw = Math.max(2.5, u * 0.0055);

  // ghost of where it started
  const fromX = lerp(x0, x1, from);
  if (slide > 0) {
    c.strokeStyle = hexAlpha(th.ink, 0.42 * clamp(slide * 4));
    c.lineWidth = lw * 0.8;
    c.setLineDash([u * 0.01, u * 0.008]);
    c.beginPath();
    c.moveTo(fromX, needleTop + u * 0.02);
    c.lineTo(fromX, needleBot);
    c.stroke();
    c.setLineDash([]);
  }

  // the needle drops in, then travels
  const drop = sp(T, 1.8, 2.35);
  if (drop > 0) {
    const dy = -(1 - easeBack(drop)) * u * 0.12;
    c.save();
    c.globalAlpha = clamp(drop * 3);
    c.shadowColor = 'rgba(0,0,0,0.2)';
    c.shadowBlur = u * 0.012;
    c.shadowOffsetY = u * 0.004;
    c.strokeStyle = th.ink;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(needleX, needleTop + dy);
    c.lineTo(needleX, needleBot + dy);
    c.stroke();
    c.fillStyle = th.ink;
    c.beginPath();
    c.arc(needleX, needleTop + dy, u * 0.016, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // red pen arc showing the move, once it lands
  if (Math.abs(to - from) > 0.08) {
    const dir = Math.sign(to - from);
    handArrow(
      c, fromX + dir * u * 0.02, needleTop + u * 0.01, needleX - dir * u * 0.03, needleTop + u * 0.01, 0.3 * dir,
      sp(H, 4.2, 4.75), RED_PEN, Math.max(3, u * 0.007),
    );
  }

  // label tag above the needle
  if (label) {
    const pin = easeBack(sp(T, 2.15, 2.6));
    if (pin > 0) {
      const ls = u * (portrait ? 0.046 : 0.04);
      c.font = f(700, ls, SANS);
      const tagW = c.measureText(label).width + ls * 1.2;
      const tagH = ls * 1.75;
      const tagY = needleTop - u * 0.03 - tagH;
      const tcx = clamp(needleX, x0 - w * 0.04 + tagW / 2, x1 + w * 0.04 - tagW / 2);
      c.save();
      c.translate(needleX, needleTop);
      c.scale(pin, pin);
      c.translate(-needleX, -needleTop);
      c.fillStyle = th.ink;
      c.beginPath();
      c.roundRect(tcx - tagW / 2, tagY, tagW, tagH, tagH * 0.22);
      c.fill();
      c.beginPath();
      c.moveTo(needleX - ls * 0.3, tagY + tagH - 1);
      c.lineTo(needleX + ls * 0.3, tagY + tagH - 1);
      c.lineTo(needleX, tagY + tagH + ls * 0.34);
      c.closePath();
      c.fill();
      c.fillStyle = th.paper;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, tcx, tagY + tagH / 2 + ls * 0.04);
      c.restore();
    }
  }
  c.restore();
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ shared bits for 6–10 ═════════════════════════ */

const num = (value: string | undefined, fallback: number) => {
  const v = Number.parseFloat((value ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(v) ? v : fallback;
};

/** A circle with a slight hand wobble. Builds the path only. */
function wobblyCircle(c: Ctx, cx: number, cy: number, r: number, seed: number, wob = 0.03) {
  const n = Math.round(clamp(r / 3, 24, 160));
  c.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (Math.sin(a * 3 + seed) * 0.6 + (hash(seed * 3 + (i % n)) - 0.5) * 0.4) * wob;
    const x = cx + Math.cos(a) * r * k;
    const y = cy + Math.sin(a) * r * k;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}

/** A fixed band of paper behind a screen-space title so it reads over anything moving below. */
function titleBand(c: Ctx, w: number, bottom: number, paper: string) {
  const g = c.createLinearGradient(0, 0, 0, bottom);
  g.addColorStop(0, hexAlpha(paper, 0.96));
  g.addColorStop(0.72, hexAlpha(paper, 0.9));
  g.addColorStop(1, hexAlpha(paper, 0));
  c.fillStyle = g;
  c.fillRect(0, 0, w, bottom);
}

/** Serif title lines that rise out from behind a mask, one after another. */
function risingLines(
  c: Ctx, lines: string[], x: number, top: number, size: number, lineH: number, T: number, start: number,
  color: string, align: CanvasTextAlign, weight = 700, family = SERIF, style = '',
) {
  c.save();
  c.font = f(weight, size, family, style);
  c.textAlign = align;
  c.textBaseline = 'top';
  c.fillStyle = color;
  lines.forEach((line, i) => {
    const k = easeOut(sp(T, start + i * 0.14, start + 0.6 + i * 0.14));
    if (k <= 0) return;
    const ly = top + i * lineH;
    c.save();
    c.beginPath();
    c.rect(-10000, ly - size * 0.12, 20000, lineH + size * 0.14);
    c.clip();
    c.fillText(line, x, ly + (1 - k) * lineH * 1.05);
    c.restore();
  });
  c.restore();
}

/* ═════════════════════════ 6. Cost Receipt ═════════════════════════ */

const MONO = 'ui-monospace, "SFMono-Regular", "Cascadia Mono", Consolas, monospace';

/** "Fuel: 140" → { name: 'Fuel', value: 140 }. The last number in the line is the amount. */
function lineItem(value: string) {
  const match = value.match(/(-?[\d,]*\.?\d+)\s*$/);
  const amountValue = match ? Number.parseFloat(match[1].replace(/,/g, '')) : Number.NaN;
  const name = (match ? value.slice(0, match.index) : value).replace(/[:\-–—=\s]+$/, '').trim();
  return { name: name || 'Item', value: Number.isFinite(amountValue) ? amountValue : 0 };
}

const money = (value: number, cur: string) =>
  `${cur}${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const receipt: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'What a car really costs each month';
  const cur = raw.length > 1 ? raw[1] : '$';
  const given = raw.slice(2, 7).filter(Boolean);
  const items = (given.length ? given : ['Loan payment: 410', 'Insurance: 160', 'Fuel: 140', 'Parking: 90', 'Repairs: 75']).map(lineItem);
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const th = themeOf(template);
  paperBackground(c, w, h, th.paper);

  const paperCol = '#fcfbf6';
  const inkCol = '#22211e';
  const room = h * (portrait ? 0.8 : 0.84);
  let rw = portrait ? w * 0.72 : Math.min(w * 0.4, h * 0.68);

  // receipt layout, from the top of the paper down
  const build = () => {
    const pad = rw * 0.08;
    const fs = rw * 0.056;
    const hf = fit(c, title, 800, rw - pad * 2, rw * 0.078, 3, SANS, '', fs);
    const rows: { kind: string; y: number; h: number; i?: number; line?: string }[] = [];
    let y = pad * 1.1;
    hf.lines.forEach((line) => {
      rows.push({ kind: 'head', y, h: hf.size * 1.18, line });
      y += hf.size * 1.18;
    });
    y += fs * 0.6;
    rows.push({ kind: 'rule', y, h: fs * 1.2 });
    y += fs * 1.2;
    items.forEach((_, i) => {
      rows.push({ kind: 'item', y, h: fs * 1.75, i });
      y += fs * 1.75;
    });
    rows.push({ kind: 'rule', y, h: fs * 1.2 });
    y += fs * 1.2;
    rows.push({ kind: 'total', y, h: fs * 2.1 });
    y += fs * 2.1 + fs * 0.8;
    rows.push({ kind: 'code', y, h: rw * 0.13 });
    y += rw * 0.13 + pad;
    return { pad, fs, hf, rows, len: y };
  };
  let L = build();
  if (L.len > room) {
    rw *= room / L.len;
    L = build();
  }
  const { pad, fs, hf, rows, len } = L;
  // the finished receipt ends up centred in the frame
  const slotY = h / 2 + len / 2 + u * 0.015;
  const cx = portrait ? w / 2 : w * 0.5;
  const left = cx - rw / 2;

  // the paper feeds out in steps, one printed row at a time
  const per = 0.3;
  const idx = Math.max(0, (T - 0.45) / per);
  const k = Math.min(rows.length - 1, Math.floor(idx));
  const step = easeInOut(sp(idx - k, 0, 0.6));
  const endOf = (i: number) => (i < 0 ? pad * 0.6 : rows[i].y + rows[i].h);
  const shown = idx >= rows.length ? len : lerp(endOf(k - 1), endOf(k), step);
  const fed = Math.min(len, shown + (idx >= rows.length - 1 ? (len - endOf(rows.length - 1)) * sp(idx, rows.length - 1, rows.length) : 0));
  const top = slotY - fed;

  c.save();
  scaleAbout(c, 1 + 0.04 * easeInOut(sp(T, 3.5, DURATION)), cx, h / 2);

  // paper (clipped at the slot), with a zigzag top edge where it was torn
  c.save();
  c.beginPath();
  c.rect(0, 0, w, slotY);
  c.clip();
  const teeth = 16;
  const tooth = rw / teeth;
  c.beginPath();
  c.moveTo(left, top + tooth * 0.5);
  for (let i = 0; i < teeth; i += 1) {
    c.lineTo(left + tooth * (i + 0.5), top);
    c.lineTo(left + tooth * (i + 1), top + tooth * 0.5);
  }
  c.lineTo(left + rw, slotY + 4);
  c.lineTo(left, slotY + 4);
  c.closePath();
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.18)';
  c.shadowBlur = u * 0.035;
  c.shadowOffsetY = u * 0.01;
  c.fillStyle = paperCol;
  c.fill();
  c.restore();

  // printed rows
  c.textBaseline = 'middle';
  for (const [i, row] of rows.entries()) {
    if (i > idx) break;
    const ry = top + row.y;
    const mid = ry + row.h / 2;
    c.fillStyle = inkCol;
    c.strokeStyle = inkCol;
    if (row.kind === 'head') {
      c.font = f(800, hf.size, SANS);
      c.textAlign = 'center';
      c.fillText(row.line ?? '', cx, mid);
    } else if (row.kind === 'rule') {
      c.save();
      c.setLineDash([fs * 0.35, fs * 0.3]);
      c.lineWidth = Math.max(1, fs * 0.08);
      c.globalAlpha = 0.6;
      c.beginPath();
      c.moveTo(left + pad, mid);
      c.lineTo(left + rw - pad, mid);
      c.stroke();
      c.restore();
    } else if (row.kind === 'item' && row.i !== undefined) {
      const item = items[row.i];
      const amt = money(item.value, cur);
      c.font = f(500, fs, MONO);
      const aw = c.measureText(amt).width;
      let name = item.name;
      const maxName = rw - pad * 2 - aw - fs * 1.4;
      while (name.length > 3 && c.measureText(name).width > maxName) name = name.slice(0, -2);
      if (name !== item.name) name = `${name.trimEnd()}…`;
      c.textAlign = 'left';
      c.fillText(name, left + pad, mid);
      c.textAlign = 'right';
      c.fillText(amt, left + rw - pad, mid);
      // dotted leader
      const nw = c.measureText(name).width;
      c.globalAlpha = 0.35;
      for (let x = left + pad + nw + fs * 0.5; x < left + rw - pad - aw - fs * 0.5; x += fs * 0.6) c.fillRect(x, mid + fs * 0.3, fs * 0.1, fs * 0.1);
      c.globalAlpha = 1;
    } else if (row.kind === 'total') {
      const ts = fs * 1.3;
      const amt = money(total, cur);
      c.font = f(800, ts, MONO);
      const aw = c.measureText(amt).width;
      marker(c, left + rw - pad - aw - ts * 0.25, mid - ts * 0.62, aw + ts * 0.5, ts * 1.24, sp(H, idx >= rows.length ? 4.1 : 99, 4.6), th.accent, 7, true);
      c.fillStyle = inkCol;
      c.textAlign = 'left';
      c.fillText('Total', left + pad, mid);
      c.textAlign = 'right';
      c.fillText(amt, left + rw - pad, mid);
    } else if (row.kind === 'code') {
      c.globalAlpha = 0.85;
      let x = left + pad * 1.6;
      let n = 0;
      while (x < left + rw - pad * 1.6) {
        const bw = fs * (0.08 + hash(n * 7 + 3) * 0.22);
        c.fillRect(x, ry, bw, row.h);
        x += bw + fs * (0.08 + hash(n * 11 + 5) * 0.16);
        n += 1;
      }
      c.globalAlpha = 1;
    }
  }
  c.restore();

  // the printer slot sits in front of the paper
  const sw = rw * 1.22;
  c.fillStyle = mixOklab(th.paper, '#1a1916', th.dark ? 0.55 : 0.86);
  c.beginPath();
  c.roundRect(cx - sw / 2, slotY - u * 0.006, sw, u * 0.032, u * 0.016);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.5)';
  c.fillRect(cx - rw * 0.53, slotY - u * 0.002, rw * 1.06, u * 0.006);

  // red pen tick beside the total once it is highlighted
  const totalRow = rows.find((row) => row.kind === 'total');
  if (totalRow && idx >= rows.length) {
    const ty = top + totalRow.y + totalRow.h / 2;
    handArrow(c, left + rw + u * 0.085, ty + u * 0.06, left + rw + u * 0.012, ty, -0.3, sp(H, 4.6, 5.1), RED_PEN, Math.max(3, u * 0.008));
  }
  c.restore();
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 7. Share Donut ═════════════════════════ */

const shareDonut: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'Where the town gets its power';
  const share = percent(raw[1], 37);
  const shareLabel = raw[2] || 'Wind and solar';
  const restLabel = raw.length > 3 ? raw[3] : 'Everything else';
  const th = themeOf(template);
  paperBackground(c, w, h, th.paper);

  const R = portrait ? w * 0.3 : h * 0.3;
  const thick = R * 0.36;
  const cx = portrait ? w / 2 : w * 0.68;
  const cy = portrait ? h * 0.47 : h * 0.5;
  const tw = portrait ? w * 0.84 : w * 0.4;
  const tx = portrait ? w / 2 : w * 0.07;
  const align: CanvasTextAlign = portrait ? 'center' : 'left';
  const tf = fit(c, title, 700, tw, u * (portrait ? 0.074 : 0.068), 3, SERIF, '', u * 0.03);
  const tLH = tf.size * 1.12;

  c.save();
  scaleAbout(c, 1 + 0.05 * easeInOut(p), cx, cy);

  const a0 = -Math.PI / 2;
  const track = easeInOut(sp(H, 0.35, 1.15));
  const sweep = easeInOut(sp(T, 1.4, 3.0));
  const end = a0 + Math.PI * 2 * share * sweep;
  const restCol = mixOklab(th.paper, th.ink, th.dark ? 0.24 : 0.14);
  const mid = (Math.PI * 2 * share) / 2 + a0;
  const pop = easeBack(sp(T, 3.25, 3.8)) * R * 0.07;

  // the whole ring as "the rest", drawn round on twos
  c.lineCap = 'butt';
  c.lineWidth = thick;
  c.strokeStyle = restCol;
  c.beginPath();
  c.arc(cx, cy, R - thick / 2, a0, a0 + Math.PI * 2 * track);
  c.stroke();

  // the share, sweeping round, then stepping out of the ring
  if (sweep > 0) {
    const ox = Math.cos(mid) * pop;
    const oy = Math.sin(mid) * pop;
    c.strokeStyle = th.accent;
    c.beginPath();
    c.arc(cx + ox, cy + oy, R - thick / 2, a0, end);
    c.stroke();
    // paper gaps at both ends so the slice reads as cut
    c.strokeStyle = th.paper;
    c.lineWidth = Math.max(2, u * 0.006);
    for (const a of [a0, end]) {
      c.beginPath();
      c.moveTo(cx + ox + Math.cos(a) * (R - thick - 2), cy + oy + Math.sin(a) * (R - thick - 2));
      c.lineTo(cx + ox + Math.cos(a) * (R + 2), cy + oy + Math.sin(a) * (R + 2));
      c.stroke();
    }
  }

  // a pen outline round the ring for the hand-made feel
  const ink = sp(H, 0.2, 1.0);
  if (ink > 0) {
    c.save();
    c.globalAlpha = 0.5 * ink;
    c.strokeStyle = th.ink;
    c.lineWidth = Math.max(1.2, u * 0.0028);
    wobblyCircle(c, cx, cy, R + u * 0.006, 5 + boil(T) * 31, 0.012);
    c.stroke();
    wobblyCircle(c, cx, cy, R - thick - u * 0.006, 9 + boil(T) * 31, 0.015);
    c.stroke();
    c.restore();
  }

  // the number in the middle counts with the sweep
  const ni = easeOut(sp(T, 1.2, 1.6));
  if (ni > 0) {
    c.save();
    c.globalAlpha = ni;
    const val = Math.round(share * 100 * sweep);
    const ns = (R - thick) * 0.95;
    c.font = f(700, ns, COND);
    c.textBaseline = 'alphabetic';
    const nw = c.measureText(String(val)).width;
    c.font = f(700, ns * 0.42, COND);
    const pw = c.measureText('%').width;
    const x0 = cx - (nw + pw) / 2;
    const base = cy + ns * 0.35;
    c.fillStyle = th.ink;
    c.textAlign = 'left';
    c.font = f(700, ns, COND);
    c.fillText(String(val), x0, base);
    c.font = f(700, ns * 0.42, COND);
    c.fillText('%', x0 + nw, base - ns * 0.36);
    c.restore();
  }
  c.restore();

  // title and key
  const keySize = u * (portrait ? 0.046 : 0.042);
  const keyGap = keySize * 1.75;
  const keyRows = [
    { color: th.accent, label: `${Math.round(share * 100)}%  ${shareLabel}`, t: 3.5 },
    { color: restCol, label: `${100 - Math.round(share * 100)}%  ${restLabel}`, t: 3.75 },
  ].filter((row) => row.label.trim());
  const keyH = keyRows.length * keyGap;
  const titleTop = portrait ? h * 0.08 : (h - (tf.lines.length * tLH + u * 0.08 + keyH)) / 2;
  risingLines(c, tf.lines, tx, titleTop, tf.size, tLH, T, 0.15, th.ink, align);

  const keyTop = portrait ? cy + R + u * 0.1 : titleTop + tf.lines.length * tLH + u * 0.08;
  c.font = f(500, keySize, SERIF);
  const widest = Math.max(...keyRows.map((row) => c.measureText(row.label).width));
  const sw = keySize * 0.9;
  const kx = portrait ? w / 2 - (widest + sw + keySize * 0.6) / 2 : tx;
  keyRows.forEach((row, i) => {
    const k = easeOut(sp(T, row.t, row.t + 0.45));
    if (k <= 0) return;
    const ky = keyTop + i * keyGap;
    c.globalAlpha = k;
    c.fillStyle = row.color;
    c.beginPath();
    c.roundRect(kx, ky + keySize * 0.08, sw, sw, sw * 0.22);
    c.fill();
    c.strokeStyle = hexAlpha(th.ink, 0.45);
    c.lineWidth = Math.max(1, u * 0.002);
    c.stroke();
    c.fillStyle = th.ink;
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.font = f(i === 0 ? 700 : 500, keySize, SERIF);
    c.fillText(row.label, kx + sw + keySize * 0.6 + (1 - k) * u * 0.015, ky);
    c.globalAlpha = 1;
  });
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 8. Size Compare ═════════════════════════ */

function amount(value: number, unit: string) {
  const s = value >= 1000 ? Math.round(value).toLocaleString('en-US') : String(+value.toFixed(1));
  return unit ? `${s} ${unit}` : s;
}

const sizeCompare: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'Water it takes to make';
  const unit = raw.length > 1 ? raw[1] : 'litres';
  let a = { name: raw[2] || 'A slice of bread', v: Math.max(0.0001, num(raw[3], 40)) };
  let b = { name: raw[4] || 'A beef burger', v: Math.max(0.0001, num(raw[5], 2400)) };
  if (a.v > b.v) [a, b] = [b, a];
  const th = themeOf(template);
  paperBackground(c, w, h, th.paper);

  // world layout: two circles by area, sitting on one line
  const R = portrait ? w * 0.36 : h * 0.27;
  const r = Math.max(R * Math.sqrt(a.v / b.v), R * 0.012);
  const gap = u * 0.05;
  const base = portrait ? h * 0.6 : h * 0.75;
  const groupW = 2 * r + gap + 2 * R;
  const left = (w - groupW) / 2;
  const sx = left + r;
  const sy = base - r;
  const bx = left + 2 * r + gap + R;
  const by = base - R;

  // camera: starts close on the small one so it looks big, then pulls all the way back
  const Z0 = clamp((u * 0.3) / (2 * r), 1, 40);
  const k = easeInOut(sp(T, 2.3, 4.1));
  const zoom = Math.exp(lerp(Math.log(Z0), 0, k)) * (1 + 0.03 * easeInOut(sp(T, 4.1, DURATION)));
  const kf = Z0 > 1.001 ? clamp((1 / Math.min(zoom, Z0) - 1 / Z0) / (1 - 1 / Z0)) : 1;
  const fx = lerp(sx, w / 2, kf);
  const fy = lerp(sy, h / 2, kf);
  const toScreen = (x: number, y: number): [number, number] => [w / 2 + (x - fx) * zoom, h / 2 + (y - fy) * zoom];

  c.save();
  zoomAbout(c, w, h, zoom, fx, fy);
  const lw = Math.max(1.2, u * 0.003) / zoom;
  // ground line
  const gl = easeInOut(sp(H, 0.2, 0.9));
  c.strokeStyle = hexAlpha(th.ink, 0.45);
  c.lineWidth = lw;
  c.beginPath();
  c.moveTo(sx - (r + u * 0.4 / zoom) * gl, base);
  c.lineTo(sx + (bx + R * 1.3 - sx) * gl, base);
  c.stroke();

  // the big one is waiting off to the side
  const bigIn = easeOut(sp(T, 1.6, 2.4));
  if (bigIn > 0) {
    c.globalAlpha = bigIn;
    wobblyCircle(c, bx, by, R, 17 + boil(T) * 41, 0.008);
    c.fillStyle = th.accent;
    c.fill();
    c.strokeStyle = hexAlpha(th.ink, 0.7);
    c.lineWidth = lw;
    c.stroke();
    c.globalAlpha = 1;
  }
  // the small one pops in
  const pop = easeBack(sp(H, 0.35, 0.8));
  if (pop > 0) {
    wobblyCircle(c, sx, base - r * pop, r * pop, 3 + boil(T) * 37, 0.03);
    c.fillStyle = th.ink;
    c.fill();
  }
  c.restore();

  // labels in screen space, so they stay readable at any zoom
  const nameSize = u * (portrait ? 0.044 : 0.04);
  const label = (x: number, yTop: number, name: string, val: number, alpha: number) => {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.fillStyle = th.ink;
    c.font = f(700, nameSize, SANS);
    c.fillText(name, x, yTop);
    c.font = f(500, nameSize * 0.92, SERIF, 'italic');
    c.fillStyle = hexAlpha(th.ink, 0.72);
    c.fillText(amount(val, unit), x, yTop + nameSize * 1.3);
    c.globalAlpha = 1;
  };
  const [lsx, lsy] = toScreen(sx, base);
  label(clamp(lsx, u * 0.2, w - u * 0.2), lsy + u * 0.03, a.name, a.v, easeOut(sp(T, 0.7, 1.2)));
  const [lbx, lby] = toScreen(bx, base);
  label(clamp(lbx, u * 0.2, w - u * 0.2), lby + u * 0.03, b.name, b.v, easeOut(sp(T, 3.9, 4.4)));

  // how many times bigger, stamped inside the big one
  const st = easeBack(sp(H, 4.4, 4.85));
  if (st > 0 && k >= 1) {
    const [cxs, cys] = toScreen(bx, by);
    const ratio = b.v / a.v;
    const ratioText = `${ratio >= 10 ? Math.round(ratio).toLocaleString('en-US') : +ratio.toFixed(1)}×`;
    const size = R * zoom * 0.62;
    c.save();
    c.translate(cxs, cys);
    c.scale(st, st);
    c.rotate(-0.05);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.font = f(700, size, COND);
    let s = size;
    while (c.measureText(ratioText).width > R * zoom * 1.5 && s > 10) {
      s *= 0.9;
      c.font = f(700, s, COND);
    }
    c.fillStyle = th.onAccent;
    c.fillText(ratioText, 0, s * 0.22);
    c.font = f(500, s * 0.24, SERIF, 'italic');
    c.fillText('as much', 0, s * 0.22 + s * 0.34);
    c.restore();
  }

  // title, fixed on screen
  const tw = w * (portrait ? 0.84 : 0.7);
  const tf = fit(c, title, 700, tw, u * (portrait ? 0.074 : 0.066), 2, SERIF, '', u * 0.03);
  const tLH = tf.size * 1.12;
  titleBand(c, w, h * 0.06 + tf.lines.length * tLH + u * 0.06, th.paper);
  risingLines(c, tf.lines, w / 2, h * 0.06, tf.size, tLH, T, 0.1, th.ink, 'center');
  vignette(c, w, h, th.dark ? 0.3 : 0.08);
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 9. Route Map ═════════════════════════ */

/** A map pin: round head with a point, its tip at (x, y). */
function mapPin(c: Ctx, x: number, y: number, s: number, fill: string, edge: string, dot: string) {
  c.save();
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x - s * 0.35, y - s * 0.55, x - s * 0.5, y - s * 0.8, x - s * 0.5, y - s * 1.05);
  c.arc(x, y - s * 1.05, s * 0.5, Math.PI, 0);
  c.bezierCurveTo(x + s * 0.5, y - s * 0.8, x + s * 0.35, y - s * 0.55, x, y);
  c.closePath();
  c.shadowColor = 'rgba(0,0,0,0.25)';
  c.shadowBlur = s * 0.35;
  c.shadowOffsetY = s * 0.1;
  c.fillStyle = fill;
  c.fill();
  c.shadowColor = 'transparent';
  c.strokeStyle = edge;
  c.lineWidth = Math.max(1, s * 0.07);
  c.stroke();
  c.fillStyle = dot;
  c.beginPath();
  c.arc(x, y - s * 1.05, s * 0.19, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

const routeMap: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const from = raw[0] || 'Home';
  const to = raw[1] || 'Office';
  const note = raw.length > 2 ? raw[2] : '14 km · 40 min by bus';
  const th = themeOf(template);

  // ── the map: muted land, a river, parks and a loose street grid
  const land = mixOklab(th.paper, th.dark ? '#2a2f2a' : '#e9e4d6', 0.5);
  const water = mixOklab(th.paper, '#5aa0d8', th.dark ? 0.32 : 0.38);
  const park = mixOklab(th.paper, '#79b97c', th.dark ? 0.24 : 0.32);
  const road = mixOklab(th.paper, th.dark ? '#5a5a55' : '#ffffff', th.dark ? 0.5 : 0.8);
  const roadEdge = mixOklab(th.paper, th.ink, th.dark ? 0.3 : 0.16);
  const A = portrait ? { x: w * 0.27, y: h * 0.74 } : { x: w * 0.2, y: h * 0.7 };
  const B = portrait ? { x: w * 0.72, y: h * 0.3 } : { x: w * 0.79, y: h * 0.32 };

  // route: a smooth S from A to B, sampled by length so the pen moves at an even pace
  const P1 = { x: A.x, y: lerp(A.y, B.y, 0.62) };
  const P2 = { x: B.x, y: lerp(A.y, B.y, 0.38) };
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= 160; i += 1) {
    const t = i / 160;
    const m = 1 - t;
    pts.push({
      x: m ** 3 * A.x + 3 * m * m * t * P1.x + 3 * m * t * t * P2.x + t ** 3 * B.x,
      y: m ** 3 * A.y + 3 * m * m * t * P1.y + 3 * m * t * t * P2.y + t ** 3 * B.y,
    });
  }
  const acc = [0];
  for (let i = 1; i < pts.length; i += 1) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = acc[acc.length - 1];
  const at = (d: number) => {
    let i = 1;
    while (i < acc.length - 1 && acc[i] < d) i += 1;
    const k = clamp((d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1));
    return { x: lerp(pts[i - 1].x, pts[i].x, k), y: lerp(pts[i - 1].y, pts[i].y, k), i };
  };

  const draw = easeInOut(sp(T, 1.0, 3.6));
  const tip = at(total * draw);

  // camera: close on the start, rides the pen, then pulls back to the whole trip
  const settle = easeInOut(sp(T, 3.5, 4.6));
  const zoom = lerp(1.55, 1, settle) + 0.03 * easeInOut(sp(T, 4.6, DURATION));
  const halfW = w / 2 / zoom;
  const halfH = h / 2 / zoom;
  const camX = clamp(lerp(tip.x, w / 2, settle), halfW, w - halfW);
  const camY = clamp(lerp(tip.y, h / 2, settle), halfH, h - halfH);
  c.save();
  zoomAbout(c, w, h, zoom, camX, camY);

  c.fillStyle = land;
  c.fillRect(-w, -h, w * 3, h * 3);
  // parks
  c.fillStyle = park;
  for (const [px, py, pr] of [[0.1, 0.18, 0.16], [0.86, 0.82, 0.18], [0.5, 0.58, 0.1]] as const) {
    c.beginPath();
    c.roundRect(w * px - u * pr, h * py - u * pr * 0.7, u * pr * 2, u * pr * 1.4, u * 0.04);
    c.fill();
  }
  // river
  c.strokeStyle = water;
  c.lineCap = 'round';
  c.lineWidth = u * 0.07;
  c.beginPath();
  for (let i = 0; i <= 60; i += 1) {
    const x = -w * 0.1 + (w * 1.2 * i) / 60;
    const y = h * (portrait ? 0.5 : 0.52) + Math.sin(i * 0.16 + 1.2) * u * 0.09 + (x - w / 2) * (portrait ? -0.35 : -0.25);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
  // streets
  const street = (horizontal: boolean, k: number, width: number) => {
    c.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const t = -0.1 + (1.2 * i) / 40;
      const wob = Math.sin(t * Math.PI * 1.4 + k * 2.1) * u * 0.025;
      const x = horizontal ? w * t : w * k + wob;
      const y = horizontal ? h * k + wob : h * t;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.strokeStyle = roadEdge;
    c.lineWidth = width + Math.max(2, u * 0.005);
    c.stroke();
    c.strokeStyle = road;
    c.lineWidth = width;
    c.stroke();
  };
  [0.12, 0.33, 0.68, 0.9].forEach((k, i) => street(true, k, u * (i === 1 ? 0.026 : 0.016)));
  [0.08, 0.38, 0.6, 0.93].forEach((k, i) => street(false, k, u * (i === 2 ? 0.026 : 0.016)));

  // the route, drawn by the pen
  if (draw > 0) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < tip.i; i += 1) c.lineTo(pts[i].x, pts[i].y);
    c.lineTo(tip.x, tip.y);
    c.strokeStyle = th.dark ? '#0d0d0c' : th.ink;
    c.lineWidth = u * 0.02;
    c.stroke();
    c.strokeStyle = th.accent;
    c.lineWidth = u * 0.012;
    c.stroke();
    if (draw < 1) {
      c.fillStyle = th.ink;
      c.beginPath();
      c.arc(tip.x, tip.y, u * 0.014, 0, Math.PI * 2);
      c.fill();
    }
  }

  // pins and their name tags
  const pinS = u * 0.07 / zoom ** 0.5;
  const tagSize = u * (portrait ? 0.04 : 0.036) / zoom ** 0.5;
  const tag = (x: number, y: number, label: string, alpha: number, below: boolean) => {
    if (alpha <= 0 || !label) return;
    c.save();
    c.globalAlpha = alpha;
    c.font = f(700, tagSize, SANS);
    const tw = c.measureText(label).width + tagSize * 1.1;
    const th2 = tagSize * 1.7;
    const tx = clamp(x - tw / 2, u * 0.03, w - u * 0.03 - tw);
    const ty = below ? y + tagSize * 0.6 : y - pinS * 1.75 - th2;
    c.fillStyle = th.dark ? '#f2eee6' : '#ffffff';
    c.shadowColor = 'rgba(0,0,0,0.18)';
    c.shadowBlur = tagSize * 0.6;
    c.beginPath();
    c.roundRect(tx, ty, tw, th2, th2 * 0.3);
    c.fill();
    c.shadowColor = 'transparent';
    c.fillStyle = '#1b1a17';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, tx + tw / 2, ty + th2 / 2);
    c.restore();
  };
  const dropA = easeBack(sp(T, 0.35, 0.8));
  if (dropA > 0) mapPin(c, A.x, A.y - (1 - dropA) * u * 0.08, pinS * clamp(dropA * 1.4), th.ink, th.ink, th.paper);
  tag(A.x, A.y, from, easeOut(sp(T, 0.7, 1.1)), true);
  const dropB = easeBack(sp(T, 3.45, 3.9));
  if (dropB > 0) mapPin(c, B.x, B.y - (1 - dropB) * u * 0.08, pinS * clamp(dropB * 1.4), th.accent, th.ink, th.ink);
  tag(B.x, B.y, to, easeOut(sp(T, 3.8, 4.2)), false);
  c.restore();

  // distance note, a dark tag at the middle of the route, in screen space
  const nt = easeBack(sp(H, 4.6, 5.0));
  if (note && nt > 0) {
    const mid = at(total * 0.5);
    const sx = w / 2 + (mid.x - camX) * zoom;
    const sy = h / 2 + (mid.y - camY) * zoom;
    const size = u * (portrait ? 0.042 : 0.038);
    c.save();
    c.font = f(700, size, SANS);
    const tw = c.measureText(note).width + size * 1.4;
    const tH = size * 2;
    const x = clamp(sx + u * 0.04, u * 0.03, w - u * 0.03 - tw);
    c.translate(x + tw / 2, sy - tH / 2);
    c.scale(nt, nt);
    c.rotate(-0.025);
    c.fillStyle = th.dark ? th.accent : '#1b1a17';
    c.beginPath();
    c.roundRect(-tw / 2, -tH / 2, tw, tH, tH * 0.28);
    c.fill();
    c.fillStyle = th.dark ? th.onAccent : '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(note, 0, 0);
    c.restore();
  }
  vignette(c, w, h, th.dark ? 0.35 : 0.14);
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 10. Calendar Date ═════════════════════════ */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function monthIndex(value: string) {
  const n = Number.parseInt(value, 10);
  if (Number.isFinite(n) && n >= 1 && n <= 12) return n - 1;
  const v = value.trim().slice(0, 3).toLowerCase();
  const i = MONTHS.findIndex((m) => m.slice(0, 3).toLowerCase() === v);
  return i < 0 ? 2 : i;
}

const calendarDate: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const m = monthIndex(raw[0] || 'March');
  const day = Math.round(clamp(num(raw[1], 11), 1, 31));
  const yearRaw = raw.length > 2 ? raw[2] : '2020';
  const year = /^\d{3,4}$/.test(yearRaw) ? Number(yearRaw) : null;
  const caption = raw.length > 3 ? raw[3] : 'The day offices across the country went quiet';
  const th = themeOf(template);
  paperBackground(c, w, h, th.paper);

  const pages = [3, 2, 1, 0].map((back) => new Date(year ?? 2001, m, day - back));
  const card = '#fbf8f1';
  const cardInk = '#1b1a17';

  const ch = portrait ? Math.min(w * 0.62, h * 0.4) : h * 0.6;
  const cw = ch * 0.88;
  const ccx = portrait ? w / 2 : w * 0.3;
  const drop = easeBack(sp(T, 0.1, 0.7));
  const ctop = (portrait ? h * 0.13 : (h - ch) / 2) - (1 - drop) * u * 0.25;
  const cl = ccx - cw / 2;

  c.save();
  scaleAbout(c, 1 + 0.07 * easeInOut(sp(T, 2.2, DURATION)), ccx, ctop + ch * 0.6);
  c.globalAlpha = clamp(drop * 1.5);

  // pad thickness and shadow
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.22)';
  c.shadowBlur = u * 0.05;
  c.shadowOffsetY = u * 0.015;
  c.fillStyle = '#e6e0d3';
  c.beginPath();
  c.roundRect(cl, ctop + u * 0.012, cw, ch, cw * 0.05);
  c.fill();
  c.restore();
  c.fillStyle = '#efe9dd';
  c.beginPath();
  c.roundRect(cl, ctop + u * 0.006, cw, ch, cw * 0.05);
  c.fill();

  const page = (d: Date) => {
    c.fillStyle = card;
    c.beginPath();
    c.roundRect(cl, ctop, cw, ch, cw * 0.05);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = th.accent;
    c.fillRect(cl, ctop, cw, ch * 0.24);
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,0.12)';
    c.lineWidth = Math.max(1, u * 0.002);
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = th.onAccent;
    const head = `${MONTHS[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`;
    const hf = fit(c, head, 800, cw * 0.84, ch * 0.1, 1, SANS, '', 8);
    c.font = f(800, hf.size, SANS);
    c.fillText(hf.lines[0], ccx, ctop + ch * 0.13);
    c.fillStyle = cardInk;
    c.font = f(700, ch * 0.5, COND);
    c.textBaseline = 'alphabetic';
    c.fillText(String(d.getDate()), ccx, ctop + ch * 0.79);
    if (year) {
      c.font = f(500, ch * 0.068, SERIF, 'italic');
      c.fillStyle = 'rgba(27,26,23,0.62)';
      c.fillText(WEEKDAYS[d.getDay()], ccx, ctop + ch * 0.92);
    }
  };

  // target page underneath, then the pages above it tear off one by one
  page(pages[3]);
  for (let j = 2; j >= 0; j -= 1) {
    const t0 = 0.95 + j * 0.42;
    const k = sp(T, t0, t0 + 0.6);
    if (k >= 1) continue;
    const fall = k * k;
    const dir = j % 2 ? -1 : 1;
    c.save();
    c.globalAlpha = clamp(drop * 1.5) * (1 - sp(k, 0.75, 1));
    c.translate(ccx + dir * fall * u * 0.12, ctop + fall * h * 0.7);
    c.rotate(dir * fall * 0.45);
    c.translate(-ccx, -ctop);
    page(pages[j]);
    c.restore();
  }

  // binding rings
  c.fillStyle = '#2b2925';
  for (const rx of [0.3, 0.7]) {
    c.beginPath();
    c.roundRect(cl + cw * rx - cw * 0.03, ctop - ch * 0.045, cw * 0.06, ch * 0.09, cw * 0.03);
    c.fill();
  }
  c.globalAlpha = 1;

  // red pen round the day
  handCircle(c, ccx, ctop + ch * 0.6, cw * 0.38, ch * 0.24, sp(H, 2.55, 3.25), RED_PEN, Math.max(3, u * 0.009), 4 + boil(T));
  c.restore();

  // caption
  if (caption) {
    const tw = portrait ? w * 0.84 : w * 0.38;
    const cf = fit(c, caption, 700, tw, u * (portrait ? 0.068 : 0.08), 3, SERIF, '', u * 0.03);
    const lh = cf.size * 1.26;
    const capTop = portrait ? ctop + ch + u * 0.13 : (h - cf.lines.length * lh) / 2;
    const cx = portrait ? w / 2 : w * 0.55;
    c.font = f(700, cf.size, SERIF);
    c.textBaseline = 'top';
    cf.lines.forEach((line, i) => {
      const a = easeOut(sp(T, 3.2 + i * 0.16, 3.7 + i * 0.16));
      const hi = sp(H, 3.9 + i * 0.28, 4.35 + i * 0.28);
      highlightedLine(c, line, cx, capTop + i * lh + (1 - a) * u * 0.02, cf.size, hi, a, th, 90 + i, portrait ? 'center' : 'left');
    });
  }
  grain(c, w, h, frame, 0.04);
};

export const explainerKit3: Record<string, CanvasRenderer> = {
  'chapter-card': chapterCard,
  correction,
  checklist,
  'line-chart': lineChart,
  spectrum,
  receipt,
  'share-donut': shareDonut,
  'size-compare': sizeCompare,
  'route-map': routeMap,
  'calendar-date': calendarDate,
};
