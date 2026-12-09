import type { CanvasRenderer } from './canvasTemplates';
import {
  asset,
  clamp,
  COND,
  type Ctx,
  DEFAULT_PORTRAIT,
  drawFocused,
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
  isCutout,
  lerp,
  marker,
  mediaSize,
  paperBackground,
  RED_PEN,
  SANS,
  SERIF,
  sp,
  tape,
  tornRect,
  vignette,
  wrap,
} from './explainerTemplates';

/**
 * Explainer kit, part two: formats that keep coming back in explainer videos and reels —
 * marked-up documents, pull quotes, one big number, timelines, message threads and
 * head-to-head comparisons.
 *
 * Hand-drawn marks (pen, highlighter, stamps, redaction) advance "on twos" at 12 fps, the
 * way explainer studios animate their graphics; camera moves stay smooth. That mix is
 * what makes the motion read as made by hand rather than generated.
 */

/** Time quantised to 12 fps for hand-drawn marks. */
const onTwos = (t: number) => Math.floor(t * 12) / 12;
/** Changes a few times a second so pen strokes "boil" slightly, like redrawn frames. */
const boil = (t: number) => Math.floor(t * 8) % 3;

/** Splits on "|" but keeps empty slots, so a cleared optional field stays cleared. */
const slots = (text: string) => text.split('|').map((part) => part.trim());

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** Indices of the words of `phrase` inside `list` (first match), or an empty set. */
function phraseIndices(list: string[], phrase: string) {
  const want = words(phrase).map(bare).filter(Boolean);
  const found = new Set<number>();
  if (!want.length) return found;
  const have = list.map(bare);
  for (let i = 0; i + want.length <= have.length; i += 1) {
    if (want.every((w, k) => have[i + k] === w)) {
      for (let k = 0; k < want.length; k += 1) found.add(i + k);
      return found;
    }
  }
  return found;
}

/** Relative brightness of a #rrggbb colour, 0 (black) to 1 (white). */
function luminance(hex: string) {
  const v = Number.parseInt(hex.replace('#', '').slice(0, 6), 16);
  return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
}

function roundRect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

/** Faint graph-paper rules. */
function gridLines(c: Ctx, w: number, h: number, step: number, color: string) {
  c.fillStyle = color;
  for (let x = step * 0.5; x < w; x += step) c.fillRect(x, 0, 1, h);
  for (let y = step * 0.5; y < h; y += step) c.fillRect(0, y, w, 1);
}

/* ═════════════════════════ 1. Document Evidence ═════════════════════════ */

const BODY_COPY =
  'The committee reviewed the figures submitted for the period and compared them with the records held by each office. ' +
  'Several entries were revised after the first audit, and two accounts could not be traced to a signed approval. ' +
  'Staff were asked to provide supporting papers within thirty days. Responses received after that date were noted separately. ' +
  'The review recommends that payments be paused until the remaining questions are answered in full. ' +
  'A further report will follow once the outstanding material has been examined by the panel.';

const documentReveal: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'Internal review of supply contracts';
  const key = raw[1] || 'Two accounts could not be traced to any signed approval.';
  const stamp = raw.length > 2 ? raw[2] : 'Confidential';

  const desk = c.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
  desk.addColorStop(0, '#3b4045');
  desk.addColorStop(1, '#141618');
  c.fillStyle = desk;
  c.fillRect(0, 0, w, h);

  // page in its own space: origin top-left, width pw
  const pw = portrait ? w * 0.84 : Math.min(w * 0.5, h * 1.05);
  const m = pw * 0.09;
  const tw = pw - m * 2;
  const bodySize = pw * 0.031;
  const lineH = bodySize * 1.62;

  c.textBaseline = 'alphabetic';
  const head = fit(c, title, 700, tw, pw * 0.06, 2, SERIF);
  c.font = f(400, bodySize, SERIF);
  const sentences = BODY_COPY.split(/(?<=\.)\s+/);
  const before = wrap(c, sentences.slice(0, 2).join(' '), tw);
  const after = wrap(c, sentences.slice(2).join(' '), tw);
  c.font = f(700, bodySize, SERIF);
  const keyLines = wrap(c, key, tw).slice(0, 4);

  let y = m * 1.1;
  const headTop = y;
  y += head.lines.length * head.size * 1.12 + pw * 0.02;
  const ruleY = y;
  y += pw * 0.05;
  const beforeTop = y;
  y += before.length * lineH + lineH * 0.6;
  const keyTop = y;
  y += keyLines.length * lineH + lineH * 0.6;
  const afterTop = y;
  y += after.length * lineH;
  const ph = Math.max(pw * 1.3, y + m);
  const keyMid = keyTop + (keyLines.length * lineH) / 2 - bodySize * 0.4;

  // camera: page arrives, then pushes in on the key paragraph
  const s0 = Math.min((w * 0.9) / pw, (h * 0.92) / ph);
  // push in, but never so far that the text column leaves the frame
  const s1 = Math.min(portrait ? s0 * 1.45 : s0 * 2.2, (w * (portrait ? 0.95 : 0.78)) / (portrait ? tw + m * 1.3 : pw));
  const push = easeInOut(sp(T, 2.0, 5.6));
  const scale = lerp(s0, s1, push);
  const arrive = easeOut(sp(T, 0, 1.0));
  const focusY = lerp(ph / 2, keyMid, push);

  c.save();
  c.translate(w / 2, h / 2 + (1 - arrive) * h * 0.8);
  c.rotate(lerp(0.06, -0.012, easeBack(sp(T, 0, 1.2))));
  c.scale(scale, scale);
  c.translate(-pw / 2, -focusY);

  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)';
  c.shadowBlur = pw * 0.05;
  c.shadowOffsetY = pw * 0.02;
  c.fillStyle = '#f6f3ec';
  c.fillRect(0, 0, pw, ph);
  c.restore();
  const age = c.createLinearGradient(0, 0, pw, ph);
  age.addColorStop(0, 'rgba(170,150,110,0.04)');
  age.addColorStop(1, 'rgba(150,120,70,0.12)');
  c.fillStyle = age;
  c.fillRect(0, 0, pw, ph);

  const ink = '#1d1c1a';
  c.fillStyle = ink;
  c.textAlign = 'left';
  c.font = f(700, head.size, SERIF);
  head.lines.forEach((line, i) => c.fillText(line, m, headTop + head.size * 0.9 + i * head.size * 1.12));
  c.fillRect(m, ruleY, tw, Math.max(1, pw * 0.002));

  c.font = f(400, bodySize, SERIF);
  c.fillStyle = 'rgba(29,28,26,0.78)';
  before.forEach((line, i) => c.fillText(line, m, beforeTop + bodySize + i * lineH));
  after.forEach((line, i) => c.fillText(line, m, afterTop + bodySize + i * lineH));

  // highlighter on the key sentence, line by line (multiply keeps ink black)
  c.font = f(700, bodySize, SERIF);
  keyLines.forEach((line, i) => {
    const lw = c.measureText(line).width;
    const t0 = 2.5 + i * 0.4;
    marker(c, m - bodySize * 0.15, keyTop + i * lineH + bodySize * 0.05, lw + bodySize * 0.3, bodySize * 1.25, sp(H, t0, t0 + 0.45), template.accent, 21 + i);
  });
  c.fillStyle = ink;
  keyLines.forEach((line, i) => c.fillText(line, m, keyTop + bodySize + i * lineH));

  // red margin bracket beside the key paragraph
  const br = sp(H, 3.6, 4.0);
  if (br > 0) {
    const bx = m * 0.45;
    const top = keyTop - lineH * 0.35;
    const full = keyLines.length * lineH + lineH * 0.55;
    const len = full * easeOut(Math.min(1, br * 1.25));
    const tick = m * 0.35;
    c.strokeStyle = RED_PEN;
    c.lineWidth = Math.max(2, pw * 0.006);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(bx + tick, top + boil(T) * 0.4);
    c.lineTo(bx, top + pw * 0.004);
    c.lineTo(bx + boil(T) * 0.6, top + len);
    if (br > 0.8) c.lineTo(bx + tick * easeOut((br - 0.8) / 0.2), top + len + pw * 0.003);
    c.stroke();
  }

  // redaction bars wipe across chosen spans
  const spans: Array<[number, number, number, number]> = [
    [0, 1, 0.42, 0.93],
    [0, 3, 0.05, 0.38],
    [1, 2, 0.3, 0.88],
  ];
  spans.forEach(([block, line, a, b], i) => {
    const lines = block === 0 ? before : after;
    if (line >= lines.length) return;
    const top = (block === 0 ? beforeTop : afterTop) + line * lineH + bodySize * 0.05;
    const t = easeInOut(sp(H, 1.15 + i * 0.25, 1.5 + i * 0.25));
    if (t <= 0) return;
    c.fillStyle = '#121212';
    tornRect(c, m + tw * a, top, tw * (b - a) * t, bodySize * 1.2, 70 + i * 13, bodySize * 0.08);
    c.fill();
  });

  // stamp slams in near the top corner
  if (stamp) {
    const st = sp(H, 4.3, 4.55);
    if (st > 0) {
      c.save();
      c.font = f(700, pw * 0.062, COND);
      const label = stamp.toUpperCase();
      const sw = c.measureText(label).width + pw * 0.06;
      const sh = pw * 0.1;
      // lands just under the key sentence so it is in shot after the push
      c.translate(pw - m - sw / 2, afterTop + sh * 0.35);
      c.rotate(-0.13);
      const k = lerp(1.7, 1, easeOut(st));
      c.scale(k, k);
      c.globalAlpha = 0.82 * clamp(st * 2.5);
      c.globalCompositeOperation = 'multiply';
      c.strokeStyle = '#c4271f';
      c.fillStyle = '#c4271f';
      c.lineWidth = pw * 0.007;
      roundRect(c, -sw / 2, -sh / 2, sw, sh, sh * 0.12);
      c.stroke();
      roundRect(c, -sw / 2 + pw * 0.009, -sh / 2 + pw * 0.009, sw - pw * 0.018, sh - pw * 0.018, sh * 0.08);
      c.lineWidth = pw * 0.0025;
      c.stroke();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, 0, sh * 0.04);
      // ink gaps so the stamp is not perfectly solid
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 40; i += 1) {
        c.globalAlpha = 0.5;
        c.fillRect((hash(i * 3.1) - 0.5) * sw, (hash(i * 7.7) - 0.5) * sh, pw * 0.006 * hash(i), pw * 0.003);
      }
      c.restore();
    }
  }

  tape(c, pw / 2, -pw * 0.005, pw * 0.2, pw * 0.05, -0.03, easeOut(sp(T, 0.7, 1.05)), 33);
  c.restore();

  vignette(c, w, h, 0.4);
  grain(c, w, h, frame, 0.05);
};

/* ═════════════════════════ 2. Pull Quote ═════════════════════════ */

const pullQuote: CanvasRenderer = (c, w, h, p, frame, text, template, media) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const quote = raw[0] || 'We did not set out to change the city. We set out to fix one street, and then the next.';
  const highlight = raw[1] ?? '';
  const name = raw[2] || 'Asha Menon';
  const role = raw[3] || 'Urban planner';
  const paper = template.paper ?? '#efe9dd';
  const ink = template.ink ?? '#161513';
  const dark = luminance(paper) < 0.4;

  paperBackground(c, w, h, paper);
  const drift = 1 + 0.025 * p;
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(drift, drift);
  c.translate(-w / 2, -h / 2);

  const left = portrait ? w * 0.09 : w * 0.1;
  const maxW = portrait ? w * 0.82 : w * 0.62;
  const qf = fit(c, quote, 500, maxW, u * (portrait ? 0.085 : 0.08), 7, SERIF, '', u * 0.035);
  const lineH = qf.size * 1.22;
  const blockH = qf.lines.length * lineH;
  const attribH = u * 0.16;
  const top = portrait ? Math.max(h * 0.2, (h - blockH - attribH) / 2) : Math.max(h * 0.16, (h - blockH - attribH * 0.6) / 2);

  // oversized opening quote mark
  const qm = easeBack(sp(T, 0.15, 0.7));
  c.save();
  c.globalAlpha = clamp(qm);
  c.fillStyle = template.accent;
  c.font = f(700, u * 0.32 * qm, SERIF);
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  c.fillText('“', left - u * 0.02, top + u * 0.1);
  c.restore();

  // words, with the highlight phrase marked
  const all = words(quote);
  const marked = phraseIndices(all, highlight);
  c.font = f(500, qf.size, SERIF);
  const space = c.measureText(' ').width;
  let wi = 0;
  const placed: Array<{ word: string; x: number; y: number; line: number; idx: number; width: number }> = [];
  qf.lines.forEach((line, li) => {
    let x = left;
    for (const word of words(line)) {
      const width = c.measureText(word).width;
      placed.push({ word, x, y: top + u * 0.06 + li * lineH, line: li, idx: wi, width });
      x += width + space;
      wi += 1;
    }
  });
  const lineIn = (li: number) => easeOut(sp(T, 0.55 + li * 0.32, 1.15 + li * 0.32));
  const lastLine = qf.lines.length - 1;
  const hlStart = 1.0 + lastLine * 0.32 + 0.5;
  // marker runs per line
  const runs = new Map<number, { x0: number; x1: number; y: number }>();
  for (const item of placed) {
    if (!marked.has(item.idx)) continue;
    const run = runs.get(item.line);
    if (run) run.x1 = item.x + item.width;
    else runs.set(item.line, { x0: item.x, x1: item.x + item.width, y: item.y });
  }
  [...runs.values()].forEach((run, i) => {
    const t0 = hlStart + i * 0.3;
    marker(c, run.x0 - qf.size * 0.12, run.y - qf.size * 0.02, run.x1 - run.x0 + qf.size * 0.24, qf.size * 1.12, sp(H, t0, t0 + 0.4), template.accent, 40 + i, !dark);
  });
  c.textBaseline = 'top';
  for (const item of placed) {
    const t = lineIn(item.line);
    if (t <= 0) continue;
    c.globalAlpha = t;
    c.fillStyle = marked.has(item.idx) && dark && sp(H, hlStart, hlStart + 0.4) > 0.5 ? '#141414' : ink;
    c.fillText(item.word, item.x, item.y + (1 - t) * qf.size * 0.4);
  }
  c.globalAlpha = 1;

  // attribution
  const at = easeOut(sp(T, hlStart + 0.6, hlStart + 1.2));
  if (at > 0) {
    const ay = top + u * 0.06 + blockH + u * (portrait ? 0.07 : 0.05);
    const d = u * (portrait ? 0.13 : 0.12);
    c.save();
    c.globalAlpha = at;
    c.translate((1 - at) * -u * 0.04, 0);
    const uploaded = media && mediaSize(media) ? media : null;
    const face = uploaded ?? asset(DEFAULT_PORTRAIT);
    const cx = left + d / 2;
    const cy = ay + d / 2;
    c.save();
    c.beginPath();
    c.arc(cx, cy, d / 2, 0, Math.PI * 2);
    c.fillStyle = template.accent;
    c.fill();
    c.clip();
    if (face) {
      if (uploaded && !isCutout(uploaded)) drawFocused(c, uploaded, cx - d / 2, cy - d / 2, d, d, template.photoZoom ?? 1, template.focus?.x, template.focus?.y);
      else {
        const ms = mediaSize(face);
        if (ms) {
          const fh = d * 1.75;
          const fw = (ms.width / ms.height) * fh;
          c.drawImage(face, cx - fw / 2, cy - d * 0.42, fw, fh);
        }
      }
    }
    c.restore();
    const tx = left + d + u * 0.03;
    c.fillStyle = ink;
    c.textBaseline = 'alphabetic';
    c.font = f(800, u * 0.045);
    c.fillText(name, tx, cy - u * 0.004);
    c.font = f(500, u * 0.034);
    c.fillStyle = hexAlpha(ink, 0.62);
    c.fillText(role, tx, cy + u * 0.042);
    c.restore();
  }
  c.restore();
  grain(c, w, h, frame, 0.045);
};

/* ═════════════════════════ 3. Big Number ═════════════════════════ */

function parseFigure(value: string) {
  const m = value.match(/^(.*?)(-?\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!m) return null;
  const digits = m[2].replace(/,/g, '');
  return {
    prefix: m[1],
    target: Number.parseFloat(digits),
    decimals: (digits.split('.')[1] ?? '').length,
    commas: m[2].includes(',') || Math.abs(Number.parseFloat(digits)) >= 10000,
    suffix: m[3],
  };
}

const bigNumber: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const figureText = raw[0] || '4.2 billion';
  const label = raw[1] || 'people still cook over an open fire';
  const context = raw[2] ?? '';
  const source = raw[3] ?? '';
  const paper = template.paper ?? '#f2eee6';
  const ink = template.ink ?? '#151412';

  paperBackground(c, w, h, paper);
  gridLines(c, w, h, u * 0.06, hexAlpha(ink, 0.045));

  const fig = parseFigure(figureText);
  const count = easeOut(sp(T, 0.25, 2.4)) ** 0.8;
  const show = (k: number) => {
    if (!fig) return figureText;
    const v = fig.target * k;
    const num = v.toLocaleString('en-US', {
      minimumFractionDigits: fig.decimals,
      maximumFractionDigits: fig.decimals,
      useGrouping: fig.commas,
    });
    return `${fig.prefix}${num}${fig.suffix}`;
  };
  const finalText = show(1);
  const nf = fit(c, finalText, 700, w * 0.88, portrait ? h * 0.17 : h * 0.36, 1, COND, '', 20);
  const lf = fit(c, label, 800, portrait ? w * 0.84 : w * 0.7, u * (portrait ? 0.07 : 0.062), 3);
  const cf = context ? fit(c, context, 400, portrait ? w * 0.8 : w * 0.6, u * (portrait ? 0.045 : 0.04), 3, SERIF, 'italic') : null;

  const gap = u * 0.05;
  const numH = nf.size * 0.82;
  const labelH = lf.lines.length * lf.size * 1.15;
  const ctxH = cf ? cf.lines.length * cf.size * 1.3 + gap * 0.7 : 0;
  const total = numH + gap + labelH + ctxH;
  let y = (h - total) / 2 - (source ? u * 0.03 : 0);

  const cam = 1 + 0.035 * easeInOut(p);
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(cam, cam);
  c.translate(-w / 2, -h / 2);

  // the number — anchored to its final width so it does not shuffle while counting
  c.font = f(700, nf.size, COND);
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  const finalW = c.measureText(finalText).width;
  const nx = w / 2 - finalW / 2;
  const rise = easeOut(sp(T, 0.1, 0.6));
  c.globalAlpha = rise;
  c.fillStyle = ink;
  c.fillText(show(count), nx, y + numH + (1 - rise) * u * 0.04);
  c.globalAlpha = 1;
  // pen underline under the number
  const ul = sp(H, 2.3, 2.75);
  if (ul > 0) {
    const uy = y + numH + nf.size * 0.12;
    c.strokeStyle = RED_PEN;
    c.lineWidth = Math.max(3, u * 0.009);
    c.lineCap = 'round';
    c.beginPath();
    const steps = 30;
    for (let i = 0; i <= steps * easeInOut(ul); i += 1) {
      const k = i / steps;
      const px = nx + finalW * (-0.02 + k * 1.04);
      const py = uy + Math.sin(k * 7 + boil(T)) * u * 0.003 + k * u * 0.006;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
  }
  y += numH + gap;

  // label with marker
  c.font = f(800, lf.size);
  c.textBaseline = 'top';
  c.textAlign = 'center';
  const lt = easeOut(sp(T, 1.2, 1.8));
  lf.lines.forEach((line, i) => {
    const lw = c.measureText(line).width;
    const ly = y + i * lf.size * 1.15;
    const t0 = 2.7 + i * 0.3;
    marker(c, w / 2 - lw / 2 - lf.size * 0.15, ly + lf.size * 0.08, lw + lf.size * 0.3, lf.size * 0.95, sp(H, t0, t0 + 0.4), template.accent, 60 + i);
    c.globalAlpha = lt;
    c.fillStyle = ink;
    c.fillText(line, w / 2, ly + (1 - lt) * u * 0.02);
    c.globalAlpha = 1;
  });
  y += labelH + gap * 0.7;

  if (cf) {
    const ct = easeOut(sp(T, 3.6, 4.2));
    c.globalAlpha = ct;
    c.font = f(400, cf.size, SERIF, 'italic');
    c.fillStyle = hexAlpha(ink, 0.8);
    cf.lines.forEach((line, i) => c.fillText(line, w / 2, y + i * cf.size * 1.3));
    c.globalAlpha = 1;
  }
  c.restore();

  if (source) {
    const st = easeOut(sp(T, 4.3, 4.9));
    c.globalAlpha = st;
    c.font = f(500, u * (portrait ? 0.03 : 0.026));
    c.fillStyle = hexAlpha(ink, 0.6);
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    c.fillText(source, w / 2, h - u * 0.07);
    c.globalAlpha = 1;
  }
  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 4. Timeline ═════════════════════════ */

type Event = { when: string; what: string };
function parseEvents(parts: string[]) {
  return parts
    .filter(Boolean)
    .map((part): Event => {
      const m = part.match(/^(\S+?)(?:\s*[:—–-]\s*|\s+)(.+)$/);
      return m ? { when: m[1], what: m[2] } : { when: part, what: '' };
    });
}

const timeline: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const title = raw[0] || 'How the internet grew up';
  let events = parseEvents(raw.slice(1, 6));
  if (events.length < 2) events = parseEvents(['1969 First message sent', '1991 The web goes public', '2007 Phones get the internet', '2026 Most people are online']);
  const n = events.length;
  const paper = template.paper ?? '#f1ede4';
  const ink = template.ink ?? '#161513';

  paperBackground(c, w, h, paper);

  // title stays put while the line scrolls
  const tt = easeOut(sp(T, 0.1, 0.7));
  const m = u * 0.075;
  const titleSize = u * (portrait ? 0.07 : 0.06);
  // prefer one line; only wrap when one line would get too small
  const oneLine = fit(c, title, 850, w - m * 2 - u * 0.03, titleSize, 1);
  const tf = oneLine.size >= titleSize * 0.78 ? oneLine : fit(c, title, 850, w - m * 2 - u * 0.03, titleSize, 2);
  const titleTop = portrait ? h * 0.07 : h * 0.08;
  const contentTop = titleTop + tf.lines.length * tf.size * 1.08 + u * 0.06;
  const drawTitle = () => {
  c.globalAlpha = tt;
  c.fillStyle = template.accent;
  c.fillRect(m, titleTop + tf.size * 0.12, u * 0.012, tf.lines.length * tf.size * 1.08 - tf.size * 0.2);
  c.fillStyle = ink;
  c.font = f(850, tf.size);
  c.textBaseline = 'top';
  c.textAlign = 'left';
  tf.lines.forEach((line, i) => c.fillText(line, m + u * 0.03, titleTop + i * tf.size * 1.08));
  c.globalAlpha = 1;
  };

  // each event gets a beat; the drawing head travels along the line
  const t0 = 0.7;
  const beat = (DURATION - t0 - 1.1) / n;
  const reach = (i: number) => t0 + i * beat;
  const headK = clamp((T - t0) / (beat * (n - 1) + 0.0001) , 0, 1);
  const spacing = portrait ? (h - contentTop) * 0.36 : w * 0.3;
  const span = spacing * (n - 1);
  const along = easeInOut(clamp(headK)) * span;

  c.save();
  if (portrait) {
    // the line scrolls up under the title: draw it on its own layer and fade its top edge out
    const layer = document.createElement('canvas');
    layer.width = w;
    layer.height = h;
    const lc = layer.getContext('2d')!;
    const lineX = w * 0.17;
    const startY = contentTop + u * 0.08;
    const view = h - startY - h * 0.22;
    const scroll = Math.max(0, Math.min(span - view, along - view * 0.45));
    lc.translate(0, -scroll);
    lc.fillStyle = hexAlpha(ink, 0.15);
    lc.fillRect(lineX - u * 0.003, startY, u * 0.006, span + u * 0.05);
    lc.fillStyle = ink;
    lc.fillRect(lineX - u * 0.004, startY, u * 0.008, along);
    events.forEach((ev, i) => {
      const ey = startY + i * spacing;
      drawEvent(lc, ev, i, lineX, ey, true);
    });
    lc.setTransform(1, 0, 0, 1, 0, 0);
    const fade = lc.createLinearGradient(0, contentTop, 0, contentTop + u * 0.1);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    lc.globalCompositeOperation = 'destination-out';
    lc.fillStyle = fade;
    lc.fillRect(0, 0, w, contentTop + u * 0.1);
    c.drawImage(layer, 0, 0);
  } else {
    const lineY = contentTop + (h - contentTop) * 0.3;
    const startX = m + u * 0.12;
    const view = w - startX - m - u * 0.1;
    const scroll = Math.max(0, Math.min(span - view, along - view * 0.55));
    c.translate(-scroll, 0);
    c.fillStyle = hexAlpha(ink, 0.15);
    c.fillRect(startX, lineY - u * 0.003, span + w, u * 0.006);
    c.fillStyle = ink;
    c.fillRect(startX, lineY - u * 0.004, along, u * 0.008);
    events.forEach((ev, i) => drawEvent(c, ev, i, startX + i * spacing, lineY, false));
  }
  c.restore();
  drawTitle();
  grain(c, w, h, frame, 0.04);

  function drawEvent(cx: Ctx, ev: Event, i: number, x: number, y: number, vertical: boolean) {
    const at = reach(i);
    const pop = easeBack(sp(T, at - 0.05, at + 0.35));
    if (pop <= 0) return;
    const active = T >= at && (i === n - 1 || T < reach(i + 1));
    const r = u * 0.022;
    cx.fillStyle = paper;
    cx.strokeStyle = active ? template.accent : ink;
    cx.lineWidth = u * 0.008;
    cx.beginPath();
    cx.arc(x, y, r * pop, 0, Math.PI * 2);
    cx.fill();
    cx.stroke();
    if (active) {
      cx.fillStyle = template.accent;
      cx.beginPath();
      cx.arc(x, y, r * 0.45 * pop, 0, Math.PI * 2);
      cx.fill();
    }
    const tIn = easeOut(sp(T, at, at + 0.45));
    cx.globalAlpha = tIn;
    const yearSize = u * (vertical ? 0.1 : 0.095);
    const textW = vertical ? w * 0.66 : spacing * 0.82;
    const body = fit(cx, ev.what, 700, textW, u * (vertical ? 0.045 : 0.04), 3);
    cx.textAlign = 'left';
    if (vertical) {
      const tx = x + u * 0.07;
      cx.fillStyle = ink;
      cx.font = f(700, yearSize, COND);
      cx.textBaseline = 'middle';
      cx.fillText(ev.when, tx + (1 - tIn) * u * 0.03, y);
      cx.font = f(700, body.size);
      cx.textBaseline = 'top';
      cx.fillStyle = hexAlpha(ink, 0.85);
      body.lines.forEach((line, k) => cx.fillText(line, tx, y + yearSize * 0.62 + k * body.size * 1.2));
      const yw = (cx.font = f(700, yearSize, COND), cx.measureText(ev.when).width);
      if (active) marker(cx, tx - yearSize * 0.06, y - yearSize * 0.42, yw + yearSize * 0.12, yearSize * 0.84, sp(H, at + 0.25, at + 0.6), template.accent, 80 + i);
    } else {
      cx.fillStyle = ink;
      cx.font = f(700, yearSize, COND);
      cx.textBaseline = 'alphabetic';
      const yw = cx.measureText(ev.when).width;
      if (active) marker(cx, x - yw / 2 - yearSize * 0.06, y - u * 0.05 - yearSize * 0.78, yw + yearSize * 0.12, yearSize * 0.84, sp(H, at + 0.25, at + 0.6), template.accent, 80 + i);
      cx.textAlign = 'center';
      cx.fillText(ev.when, x, y - u * 0.05 - (1 - tIn) * u * 0.02);
      cx.font = f(700, body.size);
      cx.textBaseline = 'top';
      cx.fillStyle = hexAlpha(ink, 0.85);
      body.lines.forEach((line, k) => cx.fillText(line, x, y + u * 0.06 + k * body.size * 1.2));
    }
    cx.globalAlpha = 1;
  }
};

/* ═════════════════════════ 5. Message Thread ═════════════════════════ */

const messageThread: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const contact = raw[0] || 'Maya';
  const msgs = raw
    .slice(1, 7)
    .map((body, i) => ({ body, mine: i % 2 === 1 }))
    .filter((msg) => msg.body);
  const thread = msgs.length ? msgs : [
    { body: 'Did you see the water bill this month?', mine: false },
    { body: 'No, why?', mine: true },
    { body: 'It tripled. Same usage as last year.', mine: false },
  ];
  const highlight = raw[7] ?? '';
  const paper = template.paper ?? '#ece7de';
  const accent = template.accent;

  paperBackground(c, w, h, paper);

  const cardW = portrait ? w * 0.86 : Math.min(w * 0.44, h * 0.62);
  const cardH = portrait ? h * 0.78 : h * 0.86;
  const fontSize = cardW * 0.047;
  const padX = cardW * 0.06;
  const bubblePad = fontSize * 0.62;
  const maxBubble = cardW * 0.72;
  const headerH = cardW * 0.2;

  // layout every bubble up front
  c.font = f(500, fontSize);
  let cursor = headerH + cardW * 0.05;
  const laid = thread.map((msg, i) => {
    const lines = wrap(c, msg.body, maxBubble - bubblePad * 2).slice(0, 6);
    const bw = Math.max(...lines.map((line) => c.measureText(line).width)) + bubblePad * 2;
    const bh = lines.length * fontSize * 1.3 + bubblePad * 1.3;
    const item = { ...msg, lines, bw, bh, y: cursor, at: 0.55 + i * (4.4 / Math.max(3, thread.length)) };
    cursor += bh + fontSize * 0.55;
    return item;
  });
  let focus = laid.findIndex((item) => highlight && item.body.toLowerCase().includes(highlight.toLowerCase()));
  if (focus < 0) focus = laid.length - 1;
  const hlAt = Math.max(laid[laid.length - 1].at + 0.9, 5.0);

  // camera: card arrives, then leans in on the circled bubble
  const arrive = easeOut(sp(T, 0, 0.8));
  const push = easeInOut(sp(T, hlAt - 0.2, hlAt + 1.1));
  const scale = lerp(1, portrait ? 1.06 : 1.3, push);
  const visible = cardH - headerH - cardW * 0.06;
  const lastShown = laid.filter((item) => T >= item.at - 0.5).pop() ?? laid[0];
  const scroll = Math.max(0, lastShown.y + lastShown.bh - headerH - visible);
  const target = laid[focus];
  const cardX = w / 2 - cardW / 2;
  const cardY = h / 2 - cardH / 2;
  const focusY = cardY + target.y + target.bh / 2 - scroll;

  c.save();
  c.translate(w / 2, h / 2 + (1 - arrive) * h * 0.6);
  c.scale(scale, scale);
  c.rotate(-0.015);
  c.translate(-w / 2, -lerp(h / 2, focusY, push * 0.8));

  c.save();
  c.shadowColor = 'rgba(30,25,15,0.28)';
  c.shadowBlur = u * 0.05;
  c.shadowOffsetY = u * 0.02;
  c.fillStyle = '#ffffff';
  roundRect(c, cardX, cardY, cardW, cardH, cardW * 0.06);
  c.fill();
  c.restore();

  // messages, clipped under the header
  c.save();
  roundRect(c, cardX, cardY + headerH, cardW, cardH - headerH, cardW * 0.06);
  c.clip();
  laid.forEach((item, i) => {
    const typing = !item.mine && T >= item.at - 0.55 && T < item.at;
    const by = cardY + item.y - scroll;
    const bx = item.mine ? cardX + cardW - padX - item.bw : cardX + padX;
    if (typing) {
      const tw = fontSize * 3;
      c.fillStyle = '#ecebe8';
      roundRect(c, cardX + padX, by, tw, fontSize * 1.9, fontSize * 0.95);
      c.fill();
      for (let k = 0; k < 3; k += 1) {
        const bounce = Math.sin(T * 9 - k * 0.8) * 0.5 + 0.5;
        c.fillStyle = `rgba(60,60,60,${0.35 + bounce * 0.45})`;
        c.beginPath();
        c.arc(cardX + padX + tw * (0.3 + k * 0.2), by + fontSize * 0.95 - bounce * fontSize * 0.15, fontSize * 0.13, 0, Math.PI * 2);
        c.fill();
      }
      return;
    }
    const pop = easeBack(sp(T, item.at, item.at + 0.35));
    if (pop <= 0) return;
    const dim = i === focus ? 1 : lerp(1, 0.35, push);
    c.save();
    c.globalAlpha = clamp(pop) * dim;
    const ox = item.mine ? bx + item.bw : bx;
    c.translate(ox, by + item.bh);
    c.scale(pop, pop);
    c.translate(-ox, -(by + item.bh));
    c.fillStyle = item.mine ? accent : '#ecebe8';
    roundRect(c, bx, by, item.bw, item.bh, fontSize * 0.9);
    c.fill();
    c.fillStyle = item.mine ? '#ffffff' : '#141414';
    c.font = f(500, fontSize);
    c.textBaseline = 'top';
    c.textAlign = 'left';
    item.lines.forEach((line, k) => c.fillText(line, bx + bubblePad, by + bubblePad * 0.65 + k * fontSize * 1.3));
    c.restore();
  });
  c.restore();

  // header
  c.fillStyle = '#fafaf8';
  roundRect(c, cardX, cardY, cardW, headerH, cardW * 0.06);
  c.fill();
  c.fillRect(cardX, cardY + headerH * 0.5, cardW, headerH * 0.5);
  c.fillStyle = 'rgba(0,0,0,0.08)';
  c.fillRect(cardX, cardY + headerH - 1, cardW, Math.max(1, u * 0.0015));
  const av = headerH * 0.52;
  c.fillStyle = hexAlpha(accent, 0.18);
  c.beginPath();
  c.arc(cardX + padX + av / 2, cardY + headerH / 2, av / 2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = accent;
  c.font = f(800, av * 0.48);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(contact.slice(0, 1).toUpperCase(), cardX + padX + av / 2, cardY + headerH / 2 + av * 0.02);
  c.fillStyle = '#141414';
  c.textAlign = 'left';
  c.font = f(800, headerH * 0.24);
  c.fillText(contact, cardX + padX + av + cardW * 0.04, cardY + headerH / 2);

  // red pen circle round the key message
  const tb = laid[focus];
  const tbx = tb.mine ? cardX + cardW - padX - tb.bw : cardX + padX;
  const tby = cardY + tb.y - scroll;
  handCircle(c, tbx + tb.bw / 2, tby + tb.bh / 2, tb.bw * 0.62, tb.bh * 0.82, sp(H, hlAt + 0.4, hlAt + 1.1), RED_PEN, Math.max(3, u * 0.008), 4 + boil(T) * 0.4);
  c.restore();

  grain(c, w, h, frame, 0.04);
};

/* ═════════════════════════ 6. Versus ═════════════════════════ */

type Row = { label: string; a: string; b: string; av: number; bv: number };
function parseRows(parts: string[]) {
  const rows: Row[] = [];
  for (const part of parts) {
    const m = part.match(/^(.*?)[:\s]+(\S*?\d[\d.,]*\S*)\s+vs\.?\s+(\S*?\d[\d.,]*\S*)$/i);
    if (!m) continue;
    const num = (s: string) => Number.parseFloat(s.replace(/[^\d.-]/g, '')) || 0;
    rows.push({ label: m[1].trim(), a: m[2], b: m[3], av: num(m[2]), bv: num(m[3]) });
  }
  return rows;
}

const versus: CanvasRenderer = (c, w, h, p, frame, text, template) => {
  const T = p * DURATION;
  const H = onTwos(T);
  const u = Math.min(w, h);
  const portrait = h > w;
  const raw = slots(text);
  const leftName = raw[0] || 'Trains';
  const rightName = raw[1] || 'Planes';
  let rows = parseRows(raw.slice(2, 7));
  if (!rows.length) rows = parseRows(['Hours door to door: 5.5 vs 4', 'CO₂ per seat kg: 14 vs 120', 'Ticket price $: 60 vs 95']);
  const n = rows.length;
  const paper = template.paper ?? '#f1ede4';
  const ink = template.ink ?? '#161513';
  const colA = template.accent;
  const colB = template.accent2 ?? '#2F6BFF';

  paperBackground(c, w, h, paper);
  const cam = 1 + 0.03 * easeInOut(p);
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(cam, cam);
  c.translate(-w / 2, -h / 2);

  const mid = w / 2;
  const colW = portrait ? w * 0.4 : w * 0.34;
  const nameTop = portrait ? h * 0.1 : h * 0.1;
  const nameMax = u * (portrait ? 0.08 : 0.085);
  const nameA = fit(c, leftName, 900, colW, nameMax, 2);
  const nameB = fit(c, rightName, 900, colW, nameMax, 2);
  const nameSize = Math.min(nameA.size, nameB.size);
  const nameLines = Math.max(nameA.lines.length, nameB.lines.length);

  const drawName = (lines: string[], cx: number, color: string, from: number, t0: number) => {
    const t = easeOut(sp(T, t0, t0 + 0.55));
    c.globalAlpha = t;
    c.font = f(900, nameSize);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'top';
    lines.forEach((line, i) => c.fillText(line, cx + (1 - t) * from, nameTop + i * nameSize * 1.05));
    c.fillStyle = color;
    const barY = nameTop + nameLines * nameSize * 1.05 + u * 0.015;
    c.fillRect(cx - colW * 0.3 * t, barY, colW * 0.6 * t, u * 0.012);
    c.globalAlpha = 1;
  };
  drawName(nameA.lines, portrait ? w * 0.27 : w * 0.28, colA, -u * 0.08, 0.15);
  drawName(nameB.lines, portrait ? w * 0.73 : w * 0.72, colB, u * 0.08, 0.3);

  // vs badge
  const vb = easeBack(sp(T, 0.55, 0.95));
  if (vb > 0) {
    const r = u * 0.055 * vb;
    const vy = nameTop + (nameLines * nameSize * 1.05) / 2;
    c.fillStyle = ink;
    c.beginPath();
    c.arc(mid, vy, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = paper;
    c.font = f(700, r * 0.95, COND);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('VS', mid, vy + r * 0.04);
  }

  // rows: a shared centre axis, bars grow outward
  const rowsTop = nameTop + nameLines * nameSize * 1.05 + u * (portrait ? 0.14 : 0.1);
  const rowsBottom = h - u * 0.08;
  const rowH = Math.min((rowsBottom - rowsTop) / n, u * (portrait ? 0.26 : 0.17));
  const startY = rowsTop + ((rowsBottom - rowsTop) - rowH * n) * (portrait ? 0.3 : 0.2);
  const thick = rowH * 0.32;
  // leave room beside the longest bar for its number and the red circle
  c.font = f(850, thick * 0.9);
  const valueW = Math.max(...rows.flatMap((row) => [c.measureText(row.a).width, c.measureText(row.b).width]));
  const barMax = Math.max(u * 0.08, Math.min(portrait ? w * 0.34 : w * 0.3, w / 2 - u * 0.02 - valueW - u * 0.07));
  rows.forEach((row, i) => {
    const t0 = 1.2 + i * 0.55;
    const appear = easeOut(sp(T, t0 - 0.1, t0 + 0.3));
    const grow = easeOut(sp(T, t0, t0 + 0.9));
    if (appear <= 0) return;
    const y = startY + i * rowH;
    const top = Math.max(row.av, row.bv) || 1;
    c.globalAlpha = appear;
    c.fillStyle = hexAlpha(ink, 0.72);
    c.font = f(700, rowH * (portrait ? 0.17 : 0.2));
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.fillText(row.label, mid, y);
    const by = y + rowH * (portrait ? 0.3 : 0.34);
    const wa = barMax * (row.av / top) * grow;
    const wb = barMax * (row.bv / top) * grow;
    // both sides stay solid: a bigger number is not always the better one
    c.fillStyle = colA;
    roundRect(c, mid - u * 0.006 - wa, by, wa, thick, thick * 0.2);
    c.fill();
    c.fillStyle = colB;
    roundRect(c, mid + u * 0.006, by, wb, thick, thick * 0.2);
    c.fill();
    c.fillStyle = ink;
    c.font = f(850, thick * 0.9);
    c.textBaseline = 'middle';
    const vt = sp(T, t0 + 0.5, t0 + 0.8);
    c.globalAlpha = appear * vt;
    c.textAlign = 'right';
    c.fillText(row.a, mid - u * 0.02 - wa, by + thick / 2);
    c.textAlign = 'left';
    c.fillText(row.b, mid + u * 0.02 + wb, by + thick / 2);
    c.globalAlpha = 1;
  });
  c.fillStyle = hexAlpha(ink, 0.25);
  c.fillRect(mid - 0.5, startY + rowH * 0.25, 1, rowH * n * easeOut(sp(T, 1.0, 2.0)));

  // pen tick on the row with the widest gap
  let best = 0;
  rows.forEach((row, i) => {
    const gap = Math.abs(row.av - row.bv) / (Math.max(row.av, row.bv) || 1);
    const bestRow = rows[best];
    if (gap > Math.abs(bestRow.av - bestRow.bv) / (Math.max(bestRow.av, bestRow.bv) || 1)) best = i;
  });
  const br = rows[best];
  const by = startY + best * rowH + rowH * (portrait ? 0.3 : 0.34) + thick / 2;
  c.font = f(850, thick * 0.9);
  const winA = br.av >= br.bv;
  const vw = c.measureText(winA ? br.a : br.b).width;
  const wx = winA ? mid - u * 0.02 - barMax - vw / 2 : mid + u * 0.02 + barMax + vw / 2;
  handCircle(c, wx, by, vw * 0.7 + u * 0.02, thick * 0.95, sp(H, 1.2 + n * 0.55 + 0.8, 1.2 + n * 0.55 + 1.5), RED_PEN, Math.max(3, u * 0.007), 6 + boil(T) * 0.4);
  c.restore();
  grain(c, w, h, frame, 0.04);
};

export const explainerKit2: Record<string, CanvasRenderer> = {
  'document-reveal': documentReveal,
  'pull-quote': pullQuote,
  'big-number': bigNumber,
  timeline,
  'message-thread': messageThread,
  versus,
};
