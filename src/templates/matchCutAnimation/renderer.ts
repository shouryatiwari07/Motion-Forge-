import type { Beat } from './types';
import { CUT_LENGTHS, LEAD_CUT_COUNT, cutIndexAt } from './timeline';

/**
 * Canvas renderer for the match cut, modelled on the reference edit:
 * crumpled paper that never moves, a different article snippet + typeface on every cut,
 * the highlighted anchor locked on one point, and depth-of-field blur away from it.
 * The same code draws the preview and the MP4 frames, so they are pixel-identical.
 */

export type Aspect = '9:16' | '16:9';

interface Face {
  head: string;
  body: string;
  headWeight: number;
  bodyWeight: number;
  upper?: boolean;
}

const FACES: Face[] = [
  { head: "'Roboto Slab'", body: "'Roboto Slab'", headWeight: 700, bodyWeight: 400 },
  { head: "'Montserrat'", body: "'Montserrat'", headWeight: 700, bodyWeight: 500 },
  { head: "'Oswald'", body: "'Inter Variable', 'Inter'", headWeight: 600, bodyWeight: 400 },
  { head: "'Newsreader'", body: "'Newsreader'", headWeight: 700, bodyWeight: 400 },
  { head: "'Space Grotesk'", body: "'Space Grotesk'", headWeight: 700, bodyWeight: 400 },
  { head: "'Playfair Display'", body: "'Newsreader'", headWeight: 700, bodyWeight: 400 },
  { head: "'JetBrains Mono'", body: "'JetBrains Mono'", headWeight: 700, bodyWeight: 400 },
  { head: "'Mona Sans Variable', 'Mona Sans'", body: "'Mona Sans Variable', 'Mona Sans'", headWeight: 700, bodyWeight: 400 },
];
const FALLBACK = ", 'Segoe UI', Arial, sans-serif";

/** Every web font face the renderer uses (the exporter waits for these). */
export const RENDER_FONTS = FACES.flatMap((f) => [
  `${f.headWeight} 48px ${f.head.split(',')[0]}`,
  `${f.bodyWeight} 32px ${f.body.split(',')[0]}`,
]);

const SCALES = [1, 1.14, 0.94, 1.22, 1.04, 0.98, 1.16, 1.08, 0.96, 1.1];
const CRUMBS = ['Something / Here / Home', 'Archive / Essays', 'Journal / Issue 12 / Home', 'Library / Here', 'Notes / Field guide / Home'];

/** Per-topic look: paper, inks, marker colour and which typefaces the cuts rotate through. */
export interface Theme {
  id: string;
  paper: string;
  dark: boolean;
  head: string;
  body: string;
  lead: string;
  crumb: string;
  highlight: string;
  anchorInk: string;
  faces: number[];
  /** How the anchor is marked: flat block, slanted marker, glowing pill, soft pill or ink underline. */
  marker: 'block' | 'slant' | 'glow' | 'pill' | 'underline' | 'tag';
  /** Depth-of-field strength (1 = reference). */
  blur: number;
  upperHead?: boolean;
}
const THEMES: Record<string, Theme> = {
  cinema: { id: 'cinema', paper: '#F1F0ED', dark: false, head: '#1E1E1C', body: '#262624', lead: '#4A4A46', crumb: '#8E8D88', highlight: '#F6E651', anchorInk: '#121211', faces: [0, 1, 2, 3, 4, 5, 6, 7], marker: 'block', blur: 1 },
  // Kinetic news: clean newsprint, one sans family, the anchor set as a black news tag.
  vox: { id: 'vox', paper: '#F6F5F2', dark: false, head: '#121212', body: '#232323', lead: '#4D4D4D', crumb: '#A09C95', highlight: '#141414', anchorInk: '#FFFFFF', faces: [1, 7], marker: 'tag', blur: 0.8 },
  noir: { id: 'noir', paper: '#141414', dark: true, head: '#F4F4F2', body: '#DEDEDB', lead: '#A3A3A0', crumb: '#6F6F6C', highlight: '#E5484D', anchorInk: '#FFFFFF', faces: [3, 5, 0], marker: 'block', blur: 1.25 },
  blueprint: { id: 'blueprint', paper: '#163B6E', dark: true, head: '#F2F7FF', body: '#D6E4FA', lead: '#A6BEE3', crumb: '#7F9CC8', highlight: '#7FE7FF', anchorInk: '#0B2447', faces: [6, 4], marker: 'pill', blur: 1 },
  magazine: { id: 'magazine', paper: '#FBF7F4', dark: false, head: '#0F0F0F', body: '#1E1E1E', lead: '#555555', crumb: '#A59C96', highlight: '#FF9EC4', anchorInk: '#1A0710', faces: [5, 3, 1], marker: 'slant', blur: 1, upperHead: true },
  terminal: { id: 'terminal', paper: '#0C110D', dark: true, head: '#B8F5C8', body: '#8FDDA4', lead: '#5E9C70', crumb: '#3F6B4C', highlight: '#5BF08A', anchorInk: '#04140A', faces: [6], marker: 'block', blur: 1.1 },
  cosmos: { id: 'cosmos', paper: '#141826', dark: true, head: '#F1F2FA', body: '#DADCEB', lead: '#A9ADC6', crumb: '#7D82A3', highlight: '#B3A8FF', anchorInk: '#0D0F1A', faces: [4, 6, 7, 1], marker: 'glow', blur: 1.35 },
  brain: { id: 'brain', paper: '#E9F1EC', dark: false, head: '#10231B', body: '#1B2E25', lead: '#45574E', crumb: '#7F9188', highlight: '#C4EEDA', anchorInk: '#0C1F17', faces: [7, 4, 1, 3], marker: 'pill', blur: 0.9 },
  history: { id: 'history', paper: '#E8DBBE', dark: false, head: '#33230F', body: '#3E2C17', lead: '#6A5536', crumb: '#94805E', highlight: '#D89A3A', anchorInk: '#2A1C0A', faces: [0, 3, 5], marker: 'underline', blur: 1.15 },
};
export const themeFor = (topic = 'cinema') => THEMES[topic] ?? THEMES.cinema;
/** Looks the user can pick independently of the writing style. */
export const MATCH_CUT_LOOKS = [
  { value: 'auto', label: 'Match style' },
  { value: 'cinema', label: 'Paper' },
  { value: 'vox', label: 'News' },
  { value: 'magazine', label: 'Magazine' },
  { value: 'history', label: 'Parchment' },
  { value: 'brain', label: 'Mint' },
  { value: 'cosmos', label: 'Night' },
  { value: 'noir', label: 'Noir' },
  { value: 'blueprint', label: 'Blueprint' },
  { value: 'terminal', label: 'Terminal' },
] as const;
const FILL =
  'Researchers note that the pattern repeats across formats, regions and decades. Understanding it helps editors, writers and audiences read the frame faster. The same structure appears in long-form essays, explainers and archival documentaries.';
/** Body size in 1080/1920 design px. The example's text is ~100px tall on a 1080-wide frame. */
const BODY_PORTRAIT = 82;
const BODY_LANDSCAPE = 62;

interface Snippet {
  crumb?: string;
  lead?: string;
  heading: string;
  body: string;
  anchorIn: 'heading' | 'body';
  face: Face;
  scale: number;
}

export interface MatchCutPlan {
  anchor: string;
  snippets: Snippet[];
  key: string;
  theme: Theme;
}

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase())
    .trim();

function splitContext(value = '') {
  const match = value.match(/^(.{3,80}?)\s+[—–]\s+([\s\S]*)$/);
  return match ? { kicker: match[1], body: match[2] } : { kicker: '', body: value };
}

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

function withAnchor(text: string, anchor: string) {
  return text.toLowerCase().includes(anchor.toLowerCase()) ? text : `${anchor}: ${text}`;
}

/** Spread the source lines across 40 fast cuts + 1 hero, rotating layout, face and size. */
export function buildPlan(beats: Beat[], anchor: string, topic = 'cinema'): MatchCutPlan {
  const theme = themeFor(topic);
  const face = (i: number) => FACES[theme.faces[(i * 3) % theme.faces.length]];
  const sources = beats.length ? beats : [{ text: anchor, contextBefore: '', contextAfter: '' } as Beat];
  const leads = sources.length > 1 ? sources.slice(0, -1) : sources;
  const heroBeat = sources[sources.length - 1];
  const snippets: Snippet[] = [];
  for (let i = 0; i < LEAD_CUT_COUNT; i += 1) {
    const beat = leads[i % leads.length];
    const before = splitContext(beat.contextBefore);
    const after = splitContext(beat.contextAfter);
    const title = titleCase((before.kicker || 'Field notes').split('·')[0]) || 'Field notes';
    const line = withAnchor(beat.text, anchor);
    const anchorIn = i % 3 === 1 ? 'heading' : 'body';
    snippets.push({
      crumb: i % 2 === 0 ? CRUMBS[(i >> 1) % CRUMBS.length] : undefined,
      // Text above the anchor too, so the snippet fills the frame like the reference.
      lead: anchorIn === 'heading' ? before.body : undefined,
      heading: anchorIn === 'heading' ? line : title,
      body: anchorIn === 'heading' ? `${after.body} ${FILL}` : `${before.body.split(/(?<=\.)\s/)[0] ?? ''} ${line} ${after.body} ${FILL}`,
      anchorIn,
      face: face(i),
      scale: SCALES[i % SCALES.length],
    });
  }
  const heroAfter = splitContext(heroBeat.contextAfter);
  snippets.push({
    crumb: CRUMBS[0],
    lead: splitContext(heroBeat.contextBefore).body,
    heading: withAnchor(heroBeat.text, anchor),
    body: `${heroAfter.body} ${FILL}`,
    anchorIn: 'heading',
    face: FACES[theme.faces.includes(3) ? 3 : theme.faces[0]],
    scale: 1.18,
  });
  const key = `${theme.id}|${anchor}|${snippets.map((s) => s.heading.length + s.body.length).join(',')}|${sources.map((b) => b.text).join('|')}`;
  return { anchor, snippets, key, theme };
}

// ── Layout ────────────────────────────────────────────────────────────────

interface Word {
  text: string;
  x: number;
  w: number;
  anchor: boolean;
}
interface Line {
  words: Word[];
  y: number; // centre line, logical px
  font: string;
  size: number;
  color: string;
  isAnchorLine: boolean;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function measure(font: string, text: string) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * 10;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

/**
 * Word-wrap, keeping the anchor run together on one line. With `lead` > 0 the anchor's line is
 * built so at least `lead` px of words sit before the anchor and `tail` px after it, so once the
 * anchor is centred the text bleeds off both frame edges (as in the reference), in any aspect.
 */
function wrap(text: string, font: string, maxWidth: number, anchorTokens: string[], markAnchor: boolean, lead = 0, tail = 0) {
  const tokens = text.split(/\s+/).filter(Boolean);
  const space = measure(font, ' ');
  let anchorStart = -1;
  if (markAnchor && anchorTokens.length) {
    for (let i = 0; i + anchorTokens.length <= tokens.length; i += 1) {
      if (anchorTokens.every((t, k) => norm(tokens[i + k]) === t)) {
        anchorStart = i;
        break;
      }
    }
  }
  if (anchorStart >= 0 && lead > 0) return wrapAroundAnchor(tokens, font, maxWidth, anchorStart, anchorTokens.length, lead, tail);
  const lines: Word[][] = [[]];
  let x = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const isAnchor = anchorStart >= 0 && i >= anchorStart && i < anchorStart + anchorTokens.length;
    const w = measure(font, tokens[i]);
    // Width of the whole anchor run, so it never splits across lines.
    const runWidth =
      i === anchorStart
        ? tokens.slice(i, i + anchorTokens.length).reduce((s, t) => s + measure(font, t), 0) + space * (anchorTokens.length - 1)
        : w;
    const current = lines[lines.length - 1];
    if (current.length && x + runWidth > maxWidth && !(isAnchor && i !== anchorStart)) {
      lines.push([]);
      x = 0;
    }
    lines[lines.length - 1].push({ text: tokens[i], x, w, anchor: isAnchor });
    x += w + space;
  }
  return lines;
}

function wrapAroundAnchor(tokens: string[], font: string, maxWidth: number, start: number, count: number, lead: number, tail: number) {
  const space = measure(font, ' ');
  const widths = tokens.map((t) => measure(font, t));
  // Take words before the anchor (nearest first) until the lead is filled.
  let first = start;
  let leadW = 0;
  while (first > 0 && leadW < lead) {
    first -= 1;
    leadW += widths[first] + space;
  }
  // Words after the anchor until the line runs past the visible right edge.
  const anchorW = widths.slice(start, start + count).reduce((a, b) => a + b, 0) + space * (count - 1);
  let last = start + count;
  let tailW = 0;
  while (last < tokens.length && (tailW < tail || leadW + anchorW + tailW < maxWidth)) {
    tailW += space + widths[last];
    last += 1;
  }
  const flow = (from: number, to: number) => {
    const out: Word[][] = [];
    let line: Word[] = [];
    let x = 0;
    for (let i = from; i < to; i += 1) {
      if (line.length && x + widths[i] > maxWidth) {
        out.push(line);
        line = [];
        x = 0;
      }
      line.push({ text: tokens[i], x, w: widths[i], anchor: false });
      x += widths[i] + space;
    }
    if (line.length) out.push(line);
    return out;
  };
  const anchorLine: Word[] = [];
  let x = 0;
  for (let i = first; i < last; i += 1) {
    anchorLine.push({ text: tokens[i], x, w: widths[i], anchor: i >= start && i < start + count });
    x += widths[i] + space;
  }
  // Text before the anchor line is filled from the end, so the line right above the anchor is
  // full and any short line sits at the top of the paragraph, far from focus.
  const before: Word[][] = [];
  let end = first;
  while (end > 0) {
    let begin = end - 1;
    let w = widths[begin];
    while (begin > 0 && w + space + widths[begin - 1] <= maxWidth) {
      begin -= 1;
      w += space + widths[begin];
    }
    before.unshift(flow(begin, end)[0]);
    end = begin;
  }
  return [...before, anchorLine, ...flow(last, tokens.length)];
}

interface Layout {
  lines: Line[];
  anchorBox: { x0: number; x1: number; y: number; h: number } | null;
}

function layoutSnippet(snippet: Snippet, aspect: Aspect, W: number, anchor: string, theme: Theme): Layout {
  const portrait = aspect === '9:16';
  let s = theme.upperHead ? { ...snippet, heading: snippet.heading.toUpperCase() } : snippet;
  const body = (portrait ? BODY_PORTRAIT : BODY_LANDSCAPE) * s.scale;
  const head = body * 1.12;
  const crumbSize = body * 0.62;
  // Wider than the frame: lines run off both edges, as in the reference.
  const colW = portrait ? W * 1.6 : W * 1.3;
  const anchorTokens = anchor.split(/\s+/).map(norm).filter(Boolean);

  const headFont = `${s.face.headWeight} ${head}px ${s.face.head}${FALLBACK}`;
  const bodyFont = `${s.face.bodyWeight} ${body}px ${s.face.body}${FALLBACK}`;
  const crumbFont = `500 ${crumbSize}px 'Inter Variable', 'Inter'${FALLBACK}`;
  // The anchor is centred, so its line needs half a frame of words on each side (+ bleed).
  const sideW = W * 0.5 + body * 0.8;
  const anchorFont = s.anchorIn === 'heading' ? headFont : bodyFont;
  const anchorW = measure(anchorFont, anchor);
  const lead = Math.max(0, sideW - anchorW / 2);
  if (s.anchorIn === 'heading') {
    const idx = s.heading.toLowerCase().indexOf(anchor.toLowerCase());
    const before = idx > 0 ? measure(headFont, s.heading.slice(0, idx)) : 0;
    // Too few words before the anchor in the heading: run lead + heading into the body instead.
    if (before < lead * 0.9) {
      s = { ...s, anchorIn: 'body', body: `${s.lead ?? ''} ${s.heading} ${s.body}`, lead: undefined, heading: titleCase(s.crumb?.split('/')[0] ?? 'Field notes') };
    }
  }
  const lines: Line[] = [];
  let y = 0;
  const push = (rows: Word[][], font: string, size: number, lh: number, color: string, max = 99) => {
    for (const words of rows.slice(0, max)) {
      y += lh / 2;
      lines.push({ words, y, font, size, color, isAnchorLine: words.some((w) => w.anchor) });
      y += lh / 2;
    }
  };
  if (s.crumb) {
    push(wrap(s.crumb, crumbFont, colW, [], false), crumbFont, crumbSize, crumbSize * 1.5, theme.crumb);
    y += body * 0.5;
  }
  if (s.lead) {
    push(wrap(s.lead, bodyFont, colW, [], false), bodyFont, body, body * 1.5, theme.lead, 3);
    y += body * 0.4;
  }
  push(wrap(s.heading, headFont, colW, anchorTokens, s.anchorIn === 'heading', lead, sideW), headFont, head, head * 1.18, theme.head, 3);
  y += body * 0.55;
  push(wrap(s.body, bodyFont, colW, anchorTokens, s.anchorIn === 'body', lead, sideW), bodyFont, body, body * 1.5, theme.body, 12);

  const anchorLine = lines.find((l) => l.isAnchorLine);
  if (!anchorLine) return { lines, anchorBox: null };
  const aw = anchorLine.words.filter((w) => w.anchor);
  return {
    lines,
    anchorBox: { x0: aw[0].x, x1: aw[aw.length - 1].x + aw[aw.length - 1].w, y: anchorLine.y, h: anchorLine.size },
  };
}

// ── Paper ─────────────────────────────────────────────────────────────────

const paperCache = new Map<string, HTMLCanvasElement>();

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Crumpled paper, generated once per orientation from a fixed seed and scaled to any size. */
function paper(landscape: boolean, theme: Theme) {
  const pw = landscape ? 1280 : 720;
  const ph = landscape ? 720 : 1280;
  const key = `${theme.id}|${landscape ? 'l' : 'p'}`;
  const hit = paperCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const ctx = c.getContext('2d')!;
  const rand = rng(7);
  const u = Math.max(pw, ph) / 1920;
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, pw, ph);
  // Facets: soft light/dark planes like crushed paper.
  ctx.filter = `blur(${Math.round(26 * u)}px)`;
  for (let i = 0; i < 120; i += 1) {
    const cx = rand() * pw;
    const cy = rand() * ph;
    const r = (120 + rand() * 360) * u;
    ctx.beginPath();
    const sides = 3 + Math.floor(rand() * 3);
    const rot = rand() * Math.PI;
    for (let k = 0; k < sides; k += 1) {
      const a = rot + (k / sides) * Math.PI * 2 + rand() * 0.6;
      const rr = r * (0.5 + rand() * 0.6);
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${0.05 + rand() * 0.08})` : `rgba(90,88,82,${0.015 + rand() * 0.022})`;
    ctx.fill();
  }
  // Creases: a bright edge beside a soft shadow.
  ctx.filter = `blur(${(1.4 * u).toFixed(1)}px)`;
  for (let i = 0; i < 55; i += 1) {
    let x = rand() * pw;
    let y = rand() * ph;
    let a = rand() * Math.PI * 2;
    const pts: Array<[number, number]> = [[x, y]];
    const steps = 3 + Math.floor(rand() * 5);
    for (let k = 0; k < steps; k += 1) {
      a += (rand() - 0.5) * 0.9;
      const len = (60 + rand() * 180) * u;
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      pts.push([x, y]);
    }
    const strokeAt = (dx: number, dy: number, style: string, width: number) => {
      ctx.beginPath();
      pts.forEach(([px, py], k) => (k ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy)));
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const o = 1.6 * u;
    strokeAt(o, o, `rgba(90,86,78,${0.035 + rand() * 0.05})`, 3 * u);
    strokeAt(-o * 0.6, -o * 0.6, `rgba(255,255,255,${0.2 + rand() * 0.25})`, 2 * u);
  }
  ctx.filter = 'none';
  // Fine grain.
  const img = ctx.getImageData(0, 0, pw, ph);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 7;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  // Gentle vignette.
  const g = ctx.createRadialGradient(pw / 2, ph * 0.42, Math.min(pw, ph) * 0.3, pw / 2, ph / 2, Math.max(pw, ph) * 0.75);
  g.addColorStop(0, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(40,36,30,0.06)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, pw, ph);
  if (paperCache.size > 6) paperCache.delete(paperCache.keys().next().value!);
  paperCache.set(key, c);
  return c;
}

// ── Frame drawing ─────────────────────────────────────────────────────────

const cutCache = new Map<string, HTMLCanvasElement>();
/** Keep cached cuts under ~160MB whatever the canvas size. */
const cacheLimit = (pw: number, ph: number) => Math.max(4, Math.min(64, Math.floor(160e6 / (pw * ph * 4))));

/** Forget measured text and cached cuts (call after web fonts finish loading). */
export function resetRendererCache() {
  cutCache.clear();
}

function drawCut(ctx: CanvasRenderingContext2D, pw: number, ph: number, plan: MatchCutPlan, index: number, aspect: Aspect) {
  const W = aspect === '9:16' ? 1080 : 1920;
  const H = aspect === '9:16' ? 1920 : 1080;
  const k = Math.min(pw / W, ph / H);
  const ox = (pw - W * k) / 2;
  const oy = (ph - H * k) / 2;
  const s = plan.snippets[Math.min(index, plan.snippets.length - 1)];
  const { lines, anchorBox } = layoutSnippet(s, aspect, W, plan.anchor, plan.theme);

  const lockX = W * 0.5;
  const lockY = aspect === '9:16' ? H * 0.38 : H * 0.5;
  const dx = anchorBox ? lockX - (anchorBox.x0 + anchorBox.x1) / 2 : W * 0.08;
  const dy = anchorBox ? lockY - anchorBox.y : lockY - (lines[0]?.y ?? 0);

  ctx.drawImage(paper(pw > ph, plan.theme), 0, 0, pw, ph);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(k, k);
  ctx.textBaseline = 'middle';
  const unit = (aspect === '9:16' ? BODY_PORTRAIT : BODY_LANDSCAPE) * 1.5;
  const supportsFilter = 'filter' in ctx;
  for (const line of lines) {
    const dist = anchorBox ? Math.abs(line.y - anchorBox.y) : 0;
    // Depth of field: sharp on the anchor line, softer the further a line sits from it.
    const blur = Math.min(11, Math.max(0, (dist - unit * 0.55) / unit) * 2.2 * plan.theme.blur);
    const fade = Math.min(0.32, blur * 0.035);
    ctx.font = line.font;
    if (line.isAnchorLine && anchorBox) {
      drawMarker(ctx, plan.theme, anchorBox.x0 + dx, anchorBox.x1 + dx, anchorBox.y + dy, line.size);
    }
    if (supportsFilter) ctx.filter = blur > 0.15 ? `blur(${(blur * k).toFixed(2)}px)` : 'none';
    ctx.globalAlpha = 1 - fade;
    ctx.fillStyle = line.color;
    for (const w of line.words) {
      const x = w.x + dx;
      if (x > W + 40 || x + w.w < -40) continue;
      if (w.anchor) ctx.fillStyle = plan.theme.anchorInk;
      ctx.fillText(w.text, x, line.y + dy);
      if (w.anchor) ctx.fillStyle = line.color;
    }
  }
  ctx.restore();
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
}

function drawMarker(ctx: CanvasRenderingContext2D, theme: Theme, x0: number, x1: number, cy: number, size: number) {
  const pad = size * 0.14;
  const left = x0 - pad;
  const w = x1 - x0 + pad * 2;
  ctx.save();
  ctx.fillStyle = theme.highlight;
  ctx.beginPath();
  switch (theme.marker) {
    case 'slant': {
      // hand-drawn marker stroke, slightly skewed
      const top = cy - size * 0.5;
      const bot = cy + size * 0.56;
      const sk = size * 0.16;
      ctx.moveTo(left + sk, top);
      ctx.lineTo(left + w + sk * 0.4, top + size * 0.04);
      ctx.lineTo(left + w - sk * 0.2, bot);
      ctx.lineTo(left - sk * 0.4, bot - size * 0.03);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'glow':
      ctx.shadowColor = theme.highlight;
      ctx.shadowBlur = size * 0.7;
      ctx.roundRect(left - pad * 0.4, cy - size * 0.62, w + pad * 0.8, size * 1.24, size * 0.62);
      ctx.fill();
      break;
    case 'tag':
      ctx.roundRect(left - pad * 0.4, cy - size * 0.6, w + pad * 0.8, size * 1.2, size * 0.12);
      ctx.fill();
      break;
    case 'pill':
      ctx.roundRect(left - pad * 0.3, cy - size * 0.6, w + pad * 0.6, size * 1.2, size * 0.32);
      ctx.fill();
      break;
    case 'underline':
      ctx.globalAlpha = 0.85;
      ctx.roundRect(left, cy + size * 0.08, w, size * 0.42, size * 0.08);
      ctx.fill();
      break;
    default:
      ctx.fillRect(left, cy - size * 0.66, w, size * 1.32);
  }
  ctx.restore();
}

/** Draws `frame` into a canvas of pw×ph device pixels (letterboxed to the aspect). */
export function renderMatchCutFrame(ctx: CanvasRenderingContext2D, pw: number, ph: number, frame: number, plan: MatchCutPlan, aspect: Aspect) {
  const index = cutIndexAt(frame);
  const key = `${plan.key}|${aspect}|${pw}x${ph}|${index}`;
  let cut = cutCache.get(key);
  if (!cut) {
    cut = document.createElement('canvas');
    cut.width = pw;
    cut.height = ph;
    drawCut(cut.getContext('2d')!, pw, ph, plan, index, aspect);
    while (cutCache.size >= cacheLimit(pw, ph)) cutCache.delete(cutCache.keys().next().value!);
    cutCache.set(key, cut);
  }
  ctx.drawImage(cut, 0, 0);
}

export const cutCount = () => CUT_LENGTHS.length;
