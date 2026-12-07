import type { CanvasRenderer } from './canvasTemplates';
import {
  clamp,
  COND,
  type Ctx,
  DURATION,
  easeBack,
  easeInOut,
  easeOut,
  f,
  fit,
  grain,
  handCircle,
  hash,
  hexAlpha,
  lerp,
  marker,
  paperBackground,
  RED_PEN,
  SERIF,
  sp,
} from './explainerTemplates';

/**
 * Explainer diagrams: process flows, yes/no decisions, mind maps and feedback loops.
 *
 * They share one approach, the one explainer channels use for diagrams: the layout is
 * fixed, and the story is told by what lights up. Each card pops in as the connector
 * reaches it, the newest card carries the accent, and a camera glides from card to card
 * before pulling back to show the whole picture. Every move is eased, so the motion reads
 * as smooth rather than stepped.
 */

type Pt = [number, number];
/** A card, positioned by its centre. */
type Box = { x: number; y: number; w: number; h: number };
type CamKey = { t: number; x: number; y: number; z: number };

const slots = (text: string) => text.split('|').map((part) => part.trim());

function luminance(hex: string) {
  const v = Number.parseInt(hex.replace('#', '').slice(0, 6), 16);
  return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
}

function mix(a: string, b: string, k: number) {
  const pa = Number.parseInt(a.replace('#', '').slice(0, 6), 16);
  const pb = Number.parseInt(b.replace('#', '').slice(0, 6), 16);
  const ch = (shift: number) => Math.round(lerp((pa >> shift) & 255, (pb >> shift) & 255, k));
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

function themeOf(template: { accent: string; paper?: string; ink?: string }) {
  const paper = template.paper ?? '#f1ede4';
  const ink = template.ink ?? '#161513';
  const dark = luminance(paper) < 0.4;
  return {
    paper,
    ink,
    dark,
    accent: template.accent,
    card: dark ? mix(paper, ink, 0.1) : '#fffdf8',
    shadow: dark ? 'rgba(0,0,0,0.55)' : ink,
    onAccent: luminance(template.accent) > 0.55 ? '#161513' : '#ffffff',
  };
}
type Theme = ReturnType<typeof themeOf>;

function roundRectPath(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

/** Point on the edge of a box, on the line from its centre towards `to`, pushed out by `pad`. */
function anchor(box: Box, to: Pt, pad: number): Pt {
  const dx = to[0] - box.x;
  const dy = to[1] - box.y;
  const k = Math.min((box.w / 2 + pad) / Math.max(Math.abs(dx), 1e-6), (box.h / 2 + pad) / Math.max(Math.abs(dy), 1e-6));
  return [box.x + dx * k, box.y + dy * k];
}

function quadPath(a: Pt, ctrl: Pt, b: Pt, steps = 48): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps;
    return [
      (1 - k) ** 2 * a[0] + 2 * (1 - k) * k * ctrl[0] + k * k * b[0],
      (1 - k) ** 2 * a[1] + 2 * (1 - k) * k * ctrl[1] + k * k * b[1],
    ] as Pt;
  });
}

/** Gently bowed connector between two points. */
function bowed(a: Pt, b: Pt, bend: number) {
  const mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * bend;
  const my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * bend;
  return quadPath(a, [mx, my], b);
}

/** Point and heading at fraction `t` of a polyline's length. */
function along(pts: Pt[], t: number) {
  const lens = [0];
  for (let i = 1; i < pts.length; i += 1) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const target = lens[lens.length - 1] * clamp(t);
  let i = 1;
  while (i < pts.length - 1 && lens[i] < target) i += 1;
  const seg = lens[i] - lens[i - 1] || 1;
  const k = (target - lens[i - 1]) / seg;
  const pt: Pt = [lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)];
  return { pt, index: i, angle: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) };
}

/** Draws a connector up to fraction `t`, with an arrowhead once it lands and a dot on the drawing tip. */
function connector(c: Ctx, pts: Pt[], t: number, th: Theme, lw: number, opts: { color?: string; head?: boolean; tipDot?: boolean } = {}) {
  if (t <= 0 || pts.length < 2) return;
  const e = clamp(t);
  const { pt, index, angle } = along(pts, e);
  c.save();
  c.strokeStyle = opts.color ?? th.ink;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < index; i += 1) c.lineTo(pts[i][0], pts[i][1]);
  c.lineTo(pt[0], pt[1]);
  c.stroke();
  const headK = sp(e, 0.86, 1);
  if (opts.head !== false && headK > 0) {
    const len = lw * 4 * easeOut(headK);
    c.beginPath();
    c.moveTo(pt[0] + Math.cos(angle + 2.55) * len, pt[1] + Math.sin(angle + 2.55) * len);
    c.lineTo(pt[0], pt[1]);
    c.lineTo(pt[0] + Math.cos(angle - 2.55) * len, pt[1] + Math.sin(angle - 2.55) * len);
    c.stroke();
  }
  if (opts.tipDot !== false && e < 1) {
    c.fillStyle = th.accent;
    c.lineWidth = lw * 0.7;
    c.beginPath();
    c.arc(pt[0], pt[1], lw * 1.9, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.restore();
}

type CardStyle = {
  t: number;
  fill: string;
  textColor: string;
  th: Theme;
  u: number;
  seed: number;
  maxSize: number;
  weight?: number;
  number?: string;
  alpha?: number;
};

/** A paper card with a hard offset shadow and a slightly doubled pen outline. */
function card(c: Ctx, box: Box, text: string, s: CardStyle) {
  if (s.t <= 0) return;
  const pop = 0.82 + 0.18 * easeBack(clamp(s.t));
  const lw = s.u * 0.0055;
  const r = Math.min(box.w, box.h) * 0.16;
  c.save();
  c.globalAlpha = clamp(s.t * 3) * (s.alpha ?? 1);
  c.translate(box.x, box.y);
  c.scale(pop, pop);
  const x = -box.w / 2;
  const y = -box.h / 2;
  c.fillStyle = s.th.shadow;
  roundRectPath(c, x + s.u * 0.008, y + s.u * 0.01, box.w, box.h, r);
  c.fill();
  c.fillStyle = s.fill;
  roundRectPath(c, x, y, box.w, box.h, r);
  c.fill();
  c.strokeStyle = s.th.ink;
  c.lineWidth = lw;
  c.stroke();
  // a second, lighter pass of the pen, a hair off the first
  c.globalAlpha *= 0.3;
  c.lineWidth = lw * 0.6;
  roundRectPath(c, x + (hash(s.seed) - 0.5) * lw * 1.4, y + (hash(s.seed + 1) - 0.5) * lw * 1.4, box.w, box.h, r * 1.05);
  c.stroke();
  c.globalAlpha /= 0.3;

  const padX = box.w * 0.09;
  // the floor scales with the frame so small previews shrink text instead of spilling it
  const tf = fit(c, text, s.weight ?? 700, box.w - padX * 2, s.maxSize, 3, undefined, '', Math.max(4, s.u * 0.014));
  c.fillStyle = s.textColor;
  c.font = f(s.weight ?? 700, tf.size);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const lh = tf.size * 1.16;
  tf.lines.forEach((line, i) => c.fillText(line, 0, (i - (tf.lines.length - 1) / 2) * lh));

  if (s.number) {
    const br = s.u * 0.03;
    c.fillStyle = s.th.ink;
    c.beginPath();
    c.arc(x + br * 0.4, y + br * 0.4, br, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = s.th.paper;
    c.font = f(700, br * 1.2, COND);
    c.fillText(s.number, x + br * 0.4, y + br * 0.46);
  }
  c.restore();
}

/** Camera that glides to each key, arriving at the key's time. */
function camera(T: number, keys: CamKey[], travel = 0.85) {
  let cur = keys[0];
  for (let i = 1; i < keys.length; i += 1) {
    const k = keys[i];
    const dur = Math.min(travel, Math.max(0.2, k.t - keys[i - 1].t));
    const e = easeInOut(sp(T, k.t - dur, k.t));
    if (e <= 0) break;
    cur = { t: k.t, x: lerp(cur.x, k.x, e), y: lerp(cur.y, k.y, e), z: lerp(cur.z, k.z, e) };
  }
  return cur;
}

function applyCamera(c: Ctx, w: number, h: number, cam: CamKey) {
  c.translate(w / 2, h / 2);
  c.scale(cam.z, cam.z);
  c.translate(-cam.x, -cam.y);
}

/** Prefer a one-line title; wrap only when one line would get too small. */
function titleFit(c: Ctx, title: string, maxW: number, size: number) {
  const floor = Math.max(4, size * 0.25);
  const one = fit(c, title, 850, maxW, size, 1, undefined, '', floor);
  return one.size >= size * 0.78 ? one : fit(c, title, 850, maxW, size, 2, undefined, '', floor);
}

function headingHeight(c: Ctx, title: string, maxW: number, size: number) {
  const tf = titleFit(c, title, maxW, size);
  return tf.lines.length * tf.size * 1.08;
}

/** Bold title with an accent bar, as used across the explainer kit. Returns its bottom edge. */
function heading(c: Ctx, title: string, x: number, y: number, maxW: number, size: number, th: Theme, t: number) {
  if (!title) return y;
  const tf = titleFit(c, title, maxW, size);
  const lh = tf.size * 1.08;
  c.save();
  c.globalAlpha = easeOut(clamp(t));
  c.fillStyle = th.accent;
  c.fillRect(x, y + tf.size * 0.12, tf.size * 0.17, tf.lines.length * lh - tf.size * 0.2);
  c.fillStyle = th.ink;
  c.font = f(850, tf.size);
  c.textAlign = 'left';
  c.textBaseline = 'top';
  tf.lines.forEach((line, i) => c.fillText(line, x + tf.size * 0.45, y + i * lh + (1 - easeOut(clamp(t))) * tf.size * 0.4));
  c.restore();
  return y + tf.lines.length * lh;
}

function pill(c: Ctx, at: Pt, label: string, t: number, th: Theme, size: number, highlight: boolean) {
  if (t <= 0 || !label) return;
  c.save();
  c.font = f(800, size);
  const tw = c.measureText(label).width;
  const pw = tw + size * 1.1;
  const ph = size * 1.6;
  const k = 0.7 + 0.3 * easeBack(clamp(t));
  c.globalAlpha = clamp(t * 3);
  c.translate(at[0], at[1]);
  c.scale(k, k);
  c.fillStyle = highlight ? th.accent : th.card;
  roundRectPath(c, -pw / 2, -ph / 2, pw, ph, ph / 2);
  c.fill();
  c.strokeStyle = th.ink;
  c.lineWidth = size * 0.1;
  c.stroke();
  c.fillStyle = highlight ? th.onAccent : th.ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(label, 0, size * 0.06);
  c.restore();
}

/* ------------------------------------------------------------------ */
/* Process flow                                                         */
/* ------------------------------------------------------------------ */

const DEFAULT_STEPS = ['You tap “buy”', 'The store asks your bank', 'The bank checks your balance', 'Money is held for the store', 'The order ships'];

const processFlow: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const th = themeOf(template);
  const raw = slots(text);
  const title = raw.length > 1 ? raw[0] : 'What happens when you pay by card';
  let steps = raw.slice(1, 7).filter(Boolean);
  if (steps.length < 2) steps = DEFAULT_STEPS;
  const n = steps.length;

  paperBackground(c, w, h, th.paper);

  const m = u * 0.075;
  const titleY = portrait ? h * 0.07 : h * 0.08;
  const titleSize = u * (portrait ? 0.066 : 0.056);
  const titleW = w - m * 2 - u * 0.04;
  const top = title ? headingHeight(c, title, titleW, titleSize) + titleY + u * (portrait ? 0.07 : 0.05) : titleY;
  const bottom = h - (portrait ? h * 0.08 : u * 0.09);

  const boxes: Box[] = [];
  if (portrait) {
    const slot = (bottom - top) / n;
    const bh = Math.min(u * 0.2, slot * 0.64);
    steps.forEach((_, i) => boxes.push({ x: w / 2 + (i % 2 ? 1 : -1) * w * 0.05, y: top + slot * (i + 0.5), w: w * 0.66, h: bh }));
  } else if (n <= 4) {
    const slot = (w - m * 2) / n;
    const bw = Math.min(slot * 0.76, w * 0.23);
    const bh = Math.min(bw * 0.66, (bottom - top) * 0.5);
    steps.forEach((_, i) => boxes.push({ x: m + slot * (i + 0.5), y: (top + bottom) / 2 + (i % 2 ? 1 : -1) * u * 0.03, w: bw, h: bh }));
  } else {
    const perRow = Math.ceil(n / 2);
    const slot = (w - m * 2) / perRow;
    const bw = slot * 0.72;
    const bh = Math.min(bw * 0.58, (bottom - top) * 0.34);
    steps.forEach((_, i) => {
      const row = i < perRow ? 0 : 1;
      const j = row ? i - perRow : i;
      const count = row ? n - perRow : perRow;
      const offset = ((perRow - count) * slot) / 2;
      boxes.push({ x: m + offset + slot * (j + 0.5), y: lerp(top, bottom, row ? 0.77 : 0.25), w: bw, h: bh });
    });
  }

  const first = 0.8;
  const last = DURATION - 2.0;
  const beat = (last - first) / (n - 1);
  const at = (i: number) => first + i * beat;
  const activeIndex = (() => {
    let k = -1;
    for (let i = 0; i < n; i += 1) if (T >= at(i)) k = i;
    return k;
  })();

  const cx = w / 2;
  const cy = h / 2;
  const keys: CamKey[] = [{ t: 0, x: cx, y: cy, z: 1 }];
  boxes.forEach((b, i) => keys.push({ t: at(i) + 0.1, x: lerp(cx, b.x, 0.4), y: lerp(cy, b.y, 0.4), z: portrait ? 1.08 : 1.12 }));
  keys.push({ t: DURATION - 0.45, x: cx, y: cy, z: 1 });

  c.save();
  applyCamera(c, w, h, camera(T, keys, Math.min(0.85, beat)));
  heading(c, title, m, titleY, titleW, titleSize, th, sp(T, 0.05, 0.6));

  const lw = u * 0.0055;
  for (let i = 1; i < n; i += 1) {
    const a = boxes[i - 1];
    const b = boxes[i];
    const pa = anchor(a, [b.x, b.y], u * 0.018);
    const pb = anchor(b, [a.x, a.y], u * 0.024);
    const wraps = !portrait && n > 4 && b.y > a.y + u * 0.1;
    const pts = wraps ? quadPath(pa, [pb[0], pa[1] + (pb[1] - pa[1]) * 0.1], pb) : bowed(pa, pb, portrait ? 0 : 0.06 * (i % 2 ? 1 : -1));
    connector(c, pts, easeInOut(sp(T, at(i) - Math.min(0.75, beat * 0.7), at(i) - 0.04)), th, lw);
  }
  boxes.forEach((b, i) => {
    const active = i === activeIndex;
    card(c, b, steps[i], {
      t: sp(T, at(i) - 0.05, at(i) + 0.4),
      fill: active ? th.accent : th.card,
      textColor: active ? th.onAccent : th.ink,
      th,
      u,
      seed: 11 + i * 7,
      maxSize: u * (portrait ? 0.046 : 0.04),
      number: String(i + 1),
    });
  });
  c.restore();
  grain(c, w, h, frame, 0.035);
};

/* ------------------------------------------------------------------ */
/* Yes / no decision                                                    */
/* ------------------------------------------------------------------ */

const decisionTree: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const th = themeOf(template);
  const raw = slots(text);
  const question = raw[0] || 'Is the repair under half the price of a new one?';
  const labelA = raw.length > 1 ? raw[1] : 'Yes';
  const outA = raw[2] || 'Repair it and keep it running';
  const labelB = raw.length > 3 ? raw[3] : 'No';
  const outB = raw[4] || 'Trade it in and recycle the old one';
  const pickRaw = (raw.length > 5 ? raw[5] : labelA).toLowerCase();
  const pick = pickRaw && (pickRaw === labelA.toLowerCase() || pickRaw === 'left') ? 0 : pickRaw && (pickRaw === labelB.toLowerCase() || pickRaw === 'right') ? 1 : -1;

  paperBackground(c, w, h, th.paper);

  const q: Box = portrait ? { x: w / 2, y: h * 0.3, w: w * 0.8, h: h * 0.15 } : { x: w / 2, y: h * 0.27, w: w * 0.44, h: h * 0.24 };
  const outs: Box[] = portrait
    ? [{ x: w * 0.27, y: h * 0.68, w: w * 0.41, h: h * 0.18 }, { x: w * 0.73, y: h * 0.68, w: w * 0.41, h: h * 0.18 }]
    : [{ x: w * 0.27, y: h * 0.72, w: w * 0.33, h: h * 0.24 }, { x: w * 0.73, y: h * 0.72, w: w * 0.33, h: h * 0.24 }];

  const edgeT = [[1.0, 1.8], [2.2, 3.0]];
  const decide = 4.0;
  const chooseK = pick >= 0 ? easeInOut(sp(T, decide, decide + 0.5)) : 0;

  const cx = w / 2;
  const cy = h / 2;
  const toward = (b: Box, k: number, z: number, t: number): CamKey => ({ t, x: lerp(cx, b.x, k), y: lerp(cy, b.y, k), z });
  const lean = portrait ? 0.1 : 0.25;
  const keys: CamKey[] = [{ t: 0, x: cx, y: cy, z: 1.04 }, toward(q, 0.3, 1.06, 0.6), toward(outs[0], lean, portrait ? 1.02 : 1.06, 2.0), toward(outs[1], lean, portrait ? 1.02 : 1.06, 3.2), { t: decide, x: cx, y: cy, z: 1 }];
  // portrait has little room either side, so it leans in only slightly
  if (pick >= 0) keys.push(toward(outs[pick], portrait ? 0.12 : 0.35, portrait ? 1.03 : 1.1, 5.4));

  c.save();
  applyCamera(c, w, h, camera(T, keys));
  const lw = u * 0.0055;
  outs.forEach((b, i) => {
    const qa: Pt = [q.x + (i ? 1 : -1) * q.w * 0.22, q.y + q.h / 2 + u * 0.02];
    const ob: Pt = [b.x, b.y - b.h / 2 - u * 0.026];
    const pts = quadPath(qa, [ob[0], qa[1] + (ob[1] - qa[1]) * 0.15], ob);
    const dim = pick >= 0 && i !== pick ? lerp(1, 0.32, chooseK) : 1;
    c.save();
    c.globalAlpha = dim;
    connector(c, pts, easeInOut(sp(T, edgeT[i][0], edgeT[i][1])), th, lw * (pick === i ? lerp(1, 1.5, chooseK) : 1));
    pill(c, along(pts, 0.5).pt, i ? labelB : labelA, sp(T, edgeT[i][0] + 0.45, edgeT[i][0] + 0.85), th, u * (portrait ? 0.04 : 0.036), pick === i && chooseK > 0.5);
    c.restore();
  });
  card(c, q, question, { t: sp(T, 0.2, 0.6), fill: th.ink, textColor: th.paper, th, u, seed: 3, maxSize: u * (portrait ? 0.05 : 0.046), weight: 800 });
  outs.forEach((b, i) => {
    const chosen = pick === i;
    const base = sp(T, edgeT[i][1] - 0.05, edgeT[i][1] + 0.35);
    card(c, b, i ? outB : outA, {
      t: base,
      fill: chosen && chooseK > 0 ? mix(th.card, th.accent, chooseK) : th.card,
      textColor: chosen && chooseK > 0.5 ? th.onAccent : th.ink,
      th,
      u,
      seed: 21 + i * 5,
      maxSize: u * (portrait ? 0.044 : 0.04),
      alpha: pick >= 0 && !chosen ? lerp(1, 0.4, chooseK) : 1,
    });
  });
  if (pick >= 0) {
    const b = outs[pick];
    handCircle(c, b.x, b.y, b.w * 0.62, b.h * 0.72, sp(T, decide + 0.5, decide + 1.3), RED_PEN, u * 0.008, 4);
  }
  c.restore();
  grain(c, w, h, frame, 0.035);
};

/* ------------------------------------------------------------------ */
/* Mind map                                                             */
/* ------------------------------------------------------------------ */

const mindMap: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const th = themeOf(template);
  const raw = slots(text);
  const centre = raw[0] || 'Why rents keep rising';
  let ideas = raw.slice(1, 7).filter(Boolean);
  if (ideas.length < 2) ideas = ['Too few new homes', 'Low interest years', 'Short-term lets', 'Wages moved to cities', 'Zoning rules'];
  const k = ideas.length;

  paperBackground(c, w, h, th.paper);

  const cx = w / 2;
  // in portrait, a group without its outer card leaves a gap; nudge the map to stay centred
  const upperCount = Math.ceil(k / 2);
  const hasOuter = (count: number) => count === 1 || count === 3;
  const nudge = portrait ? ((hasOuter(upperCount) ? 1 : 0) - (hasOuter(k - upperCount) ? 1 : 0)) * h * 0.065 : 0;
  const cy = (portrait ? h * 0.5 : h * 0.52) + nudge;
  const hub: Box = portrait ? { x: cx, y: cy, w: w * 0.5, h: h * 0.12 } : { x: cx, y: cy, w: w * 0.26, h: h * 0.2 };
  const rx = portrait ? w * 0.28 : w * 0.33;
  const ry = portrait ? h * 0.3 : h * 0.32;
  let nodes: Box[];
  if (portrait) {
    // tall frame: ideas sit in rows above and below the centre, never beside it
    const group = (count: number, sign: number): Box[] => {
      const inner = cy + sign * h * 0.175;
      const outer = cy + sign * ry;
      const card = (x: number, y: number): Box => ({ x, y, w: w * 0.38, h: h * 0.1 });
      if (count === 1) return [card(cx, outer)];
      if (count === 2) return [card(w * 0.27, inner), card(w * 0.73, inner)];
      return [card(cx, outer), card(w * 0.27, inner), card(w * 0.73, inner)];
    };
    nodes = [...group(upperCount, -1), ...group(k - upperCount, 1)];
    // reveal clockwise from twelve o'clock
    const turn = (b: Box) => (Math.atan2(b.y - cy, b.x - cx) + Math.PI * 2.5) % (Math.PI * 2);
    nodes.sort((a, b) => turn(a) - turn(b));
  } else {
    nodes = ideas.map((_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / k;
      return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, w: w * 0.19, h: h * 0.16 };
    });
  }

  const first = 1.0;
  const beat = 3.8 / k;
  const at = (i: number) => first + i * beat;
  let active = -1;
  for (let i = 0; i < k; i += 1) if (T >= at(i)) active = i;
  const settled = T > DURATION - 1.4;

  const keys: CamKey[] = [{ t: 0, x: cx, y: cy, z: 1.12 }, { t: 0.7, x: cx, y: cy, z: 1.06 }];
  nodes.forEach((b, i) => keys.push({ t: at(i) + 0.1, x: lerp(cx, b.x, 0.28), y: lerp(cy, b.y, 0.28), z: 1.1 }));
  keys.push({ t: DURATION - 0.5, x: cx, y: cy, z: 1 });

  c.save();
  applyCamera(c, w, h, camera(T, keys, Math.min(0.8, beat)));
  const lw = u * 0.0055;
  nodes.forEach((b, i) => {
    const pa = anchor(hub, [b.x, b.y], u * 0.016);
    const pb = anchor(b, [hub.x, hub.y], u * 0.022);
    connector(c, bowed(pa, pb, 0.08 * (i % 2 ? 1 : -1)), easeInOut(sp(T, at(i) - Math.min(0.6, beat * 0.75), at(i) - 0.03)), th, lw, { head: false });
  });
  card(c, hub, centre, { t: sp(T, 0.15, 0.55), fill: th.ink, textColor: th.paper, th, u, seed: 2, maxSize: u * (portrait ? 0.056 : 0.05), weight: 800 });
  nodes.forEach((b, i) => {
    const on = i === active && !settled;
    card(c, b, ideas[i], {
      t: sp(T, at(i) - 0.05, at(i) + 0.4),
      fill: on ? th.accent : th.card,
      textColor: on ? th.onAccent : th.ink,
      th,
      u,
      seed: 31 + i * 3,
      maxSize: u * (portrait ? 0.042 : 0.036),
    });
  });
  c.restore();
  grain(c, w, h, frame, 0.035);
};

/* ------------------------------------------------------------------ */
/* Feedback loop                                                        */
/* ------------------------------------------------------------------ */

const feedbackLoop: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const u = Math.min(w, h);
  const portrait = h > w;
  const th = themeOf(template);
  const raw = slots(text);
  const name = raw[0] || 'The traffic loop';
  let stages = raw.slice(1, 6).filter(Boolean);
  if (stages.length < 3) stages = ['A new road is built', 'Driving gets quicker', 'More people drive', 'Traffic is back'];
  const n = stages.length;

  paperBackground(c, w, h, th.paper);

  const cx = w / 2;
  const cy = portrait ? h * 0.5 : h * 0.52;
  const rx = portrait ? w * 0.3 : Math.min(w * 0.28, h * 0.5);
  const ry = portrait ? h * 0.27 : h * 0.31;
  // a tall frame has no room for cards at 3 and 9 o'clock next to the name, so four stages sit on the diagonals
  const start = portrait && n === 4 ? -Math.PI / 4 : -Math.PI / 2;
  const angle = (i: number) => start + (i * Math.PI * 2) / n;
  const nodes: Box[] = stages.map((_, i) => ({
    x: cx + Math.cos(angle(i)) * rx,
    y: cy + Math.sin(angle(i)) * ry,
    w: portrait ? w * 0.37 : w * 0.2,
    h: portrait ? h * 0.09 : h * 0.15,
  }));

  // arcs follow the ellipse between neighbours, trimmed where they would run under a card
  const pad = u * 0.025;
  const inside = (b: Box, pt: Pt) => Math.abs(pt[0] - b.x) < b.w / 2 + pad && Math.abs(pt[1] - b.y) < b.h / 2 + pad;
  const arcs: Pt[][] = nodes.map((b, i) => {
    const nb = nodes[(i + 1) % n];
    const a0 = angle(i);
    const a1 = angle(i) + (Math.PI * 2) / n;
    const pts: Pt[] = [];
    for (let s = 0; s <= 64; s += 1) {
      const a = lerp(a0, a1, s / 64);
      const pt: Pt = [cx + Math.cos(a) * rx * 1.04, cy + Math.sin(a) * ry * 1.04];
      if (!inside(b, pt) && !inside(nb, pt)) pts.push(pt);
    }
    return pts;
  });

  const first = 0.5;
  const beat = 3.1 / n;
  const at = (i: number) => first + i * beat;
  const closed = at(n - 1) + beat;
  // after the loop closes, a dot goes round it, faster each lap
  const run = Math.max(0, T - closed - 0.2);
  const travelled = run * 0.9 + run * run * 0.32;
  let flashing = -1;
  let flashK = 0;
  if (run > 0) {
    const arrived = Math.floor(travelled);
    flashing = (arrived + 1) % n;
    flashK = 1 - clamp((travelled - arrived) / 0.45);
  }
  let building = -1;
  for (let i = 0; i < n; i += 1) if (T >= at(i)) building = i;

  const keys: CamKey[] = [{ t: 0, x: cx, y: cy, z: 1.08 }];
  nodes.forEach((b, i) => keys.push({ t: at(i) + 0.1, x: lerp(cx, b.x, 0.22), y: lerp(cy, b.y, 0.22), z: 1.08 }));
  keys.push({ t: closed + 0.4, x: cx, y: cy, z: 1 });
  keys.push({ t: DURATION, x: cx, y: cy, z: 1.05 });

  c.save();
  applyCamera(c, w, h, camera(T, keys, Math.min(0.85, beat)));
  const lw = u * 0.0055;
  arcs.forEach((pts, i) => connector(c, pts, easeInOut(sp(T, at(i) + 0.25, at(i) + beat)), th, lw));

  // loop name in the middle, revealed as the loop closes
  const nt = sp(T, closed - 0.1, closed + 0.5);
  if (nt > 0) {
    const tf = fit(c, name, 700, rx * 1.15, u * (portrait ? 0.07 : 0.064), 2, SERIF, 'italic');
    c.save();
    c.globalAlpha = easeOut(nt);
    c.font = f(700, tf.size, SERIF, 'italic');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const lh = tf.size * 1.1;
    tf.lines.forEach((line, i) => {
      const y = cy + (i - (tf.lines.length - 1) / 2) * lh + (1 - easeOut(nt)) * u * 0.02;
      const lw2 = c.measureText(line).width;
      marker(c, cx - lw2 / 2 - tf.size * 0.1, y - tf.size * 0.42, lw2 + tf.size * 0.2, tf.size * 0.8, sp(T, closed + 0.3 + i * 0.25, closed + 0.75 + i * 0.25), th.accent, 9 + i, !th.dark);
      c.fillStyle = th.dark && sp(T, closed + 0.3, closed + 0.75) > 0.5 ? th.onAccent : th.ink;
      c.fillText(line, cx, y);
    });
    c.restore();
  }

  nodes.forEach((b, i) => {
    const on = run > 0 ? i === flashing && flashK > 0 : i === building && T < closed;
    const k = run > 0 ? (i === flashing ? flashK : 0) : on ? 1 : 0;
    card(c, b, stages[i], {
      t: sp(T, at(i) - 0.05, at(i) + 0.4),
      fill: k > 0 ? mix(th.card, th.accent, k) : th.card,
      textColor: k > 0.5 ? th.onAccent : th.ink,
      th,
      u,
      seed: 41 + i * 5,
      maxSize: u * (portrait ? 0.042 : 0.036),
    });
  });

  if (run > 0) {
    // the travelling dot, with a short fading trail
    for (let s = 6; s >= 0; s -= 1) {
      const d = Math.max(0, travelled - s * 0.035);
      const seg = Math.floor(d) % n;
      const { pt } = along(arcs[seg], d - Math.floor(d));
      c.save();
      c.globalAlpha = s === 0 ? 1 : 0.35 * (1 - s / 7);
      c.fillStyle = th.accent;
      c.strokeStyle = th.ink;
      c.lineWidth = lw * 0.8;
      c.beginPath();
      c.arc(pt[0], pt[1], lw * (s === 0 ? 2.6 : 2.1), 0, Math.PI * 2);
      c.fill();
      if (s === 0) c.stroke();
      c.restore();
    }
  }
  c.restore();
  grain(c, w, h, frame, 0.035);
};

export const explainerDiagrams: Record<string, CanvasRenderer> = {
  'process-flow': processFlow,
  'decision-tree': decisionTree,
  'mind-map': mindMap,
  'feedback-loop': feedbackLoop,
};
