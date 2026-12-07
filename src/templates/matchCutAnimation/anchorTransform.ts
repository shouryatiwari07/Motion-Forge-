import type { Beat } from './types';

export interface CameraState {
  scale: number;
  translateX: number;
  translateY: number;
  rotation: number;
}

export interface AnchorLayout {
  anchorLocalX: number;
  anchorLocalY: number;
  anchorWidth: number;
  totalHeight: number;
}

export function computeBeatOffsets(beats: Beat[]): number[] {
  const offsets: number[] = [];
  let acc = 0;
  for (const b of beats) {
    offsets.push(acc);
    acc += b.durationInFrames;
  }
  return offsets;
}

export function computeTotalFrames(beats: Beat[]): number {
  return beats.reduce((s, b) => s + b.durationInFrames, 0);
}

function cubicEaseInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function globalCameraTransform(
  frame: number,
  totalFrames: number,
  canvasWidth: number,
  canvasHeight: number
): CameraState {
  if (totalFrames <= 0) {
    return { scale: 1, translateX: 0, translateY: 0, rotation: 0 };
  }

  const gp = Math.max(0, Math.min(1, frame / totalFrames));
  const easedGp = cubicEaseInOut(gp);

  // One continuous push-in across every cut (the camera never resets at a seam).
  const scale = lerp(1.0, 1.18, easedGp);
  const translateX = lerp(-canvasWidth * 0.008, canvasWidth * 0.008, easedGp);
  const translateY = lerp(canvasHeight * 0.006, -canvasHeight * 0.006, easedGp);
  void frame;
  return { scale, translateX, translateY, rotation: 0 };
}

export interface PlacedWord {
  text: string;
  x: number;
  line: number;
  width: number;
  isAnchor: boolean;
}

export interface MeasuredLayout extends AnchorLayout {
  words: PlacedWord[];
  lineHeight: number;
}

// Real glyph metrics (cached). Falls back to a width estimate where canvas is unavailable.
const widthCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null | undefined;
if (typeof document !== 'undefined' && 'fonts' in document) {
  document.fonts.addEventListener?.('loadingdone', () => widthCache.clear());
}

function measureWord(word: string, font: string, fontSize: number): number {
  const key = `${font}|${word}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit * fontSize;
  if (measureCtx === undefined) {
    measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  }
  let perPx = word.length * 0.5;
  if (measureCtx) {
    measureCtx.font = `700 100px ${font}`;
    perPx = measureCtx.measureText(word).width / 100;
  }
  widthCache.set(key, perPx);
  return perPx * fontSize;
}

const cleanToken = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Lays out every word explicitly (no browser wrapping), so the anchor's on-screen
 * position is exact and identical between preview and export.
 */
export function computeAnchorLayout(
  text: string,
  anchorWord: string,
  containerWidth: number,
  fontSize: number,
  lineHeightRatio = 1.25,
  font = 'Georgia, serif',
): MeasuredLayout {
  const lineHeight = fontSize * lineHeightRatio;
  const spaceW = fontSize * 0.26;
  const rawWords = text.split(/\s+/).filter(Boolean);
  const anchorTokens = (anchorWord || rawWords[0] || '').split(/\s+/).map(cleanToken).filter(Boolean);

  const words: PlacedWord[] = [];
  let x = 0;
  let line = 0;
  for (const raw of rawWords) {
    const width = measureWord(raw, font, fontSize);
    if (x > 0 && x + width > containerWidth) {
      line += 1;
      x = 0;
    }
    words.push({ text: raw, x, line, width, isAnchor: anchorTokens.includes(cleanToken(raw)) });
    x += width + spaceW;
  }

  // Anchor = the first run of consecutive anchor words on one line.
  const first = words.findIndex((w) => w.isAnchor);
  let anchorLocalX: number;
  let anchorLocalY: number;
  let anchorWidth: number;
  if (first >= 0) {
    let last = first;
    while (words[last + 1]?.isAnchor && words[last + 1].line === words[first].line) last += 1;
    for (let i = 0; i < words.length; i += 1) if (i < first || i > last) words[i].isAnchor = false;
    anchorWidth = words[last].x + words[last].width - words[first].x;
    anchorLocalX = words[first].x + anchorWidth / 2;
    anchorLocalY = (words[first].line + 0.5) * lineHeight;
  } else {
    anchorWidth = containerWidth * 0.2;
    anchorLocalX = containerWidth * 0.3;
    anchorLocalY = 0.5 * lineHeight;
  }

  return { words, lineHeight, anchorLocalX, anchorLocalY, anchorWidth, totalHeight: (line + 1) * lineHeight };
}

export function beatTextTransform(
  layout: AnchorLayout,
  targetCx: number,
  targetCy: number,
  canvasWidth: number,
  canvasHeight: number,
  containerWidth: number
): { left: number; top: number } {
  const targetX = targetCx * canvasWidth;
  const targetY = targetCy * canvasHeight;

  const left = targetX - layout.anchorLocalX;
  const top = targetY - layout.anchorLocalY;

  // Match cut rule: the anchor never moves between beats. Surrounding text may
  // bleed past the frame edge (that's the look), so no clamping here.
  void containerWidth;

  return { left, top };
}

export function springApprox(
  localFrame: number,
  fps = 30,
  damping = 130,
  mass = 0.5,
  stiffness = 240
): number {
  const t = Math.max(0, localFrame / fps);
  const omega = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));

  if (zeta >= 1) {
    const r = -omega * zeta;
    const val = 1 - Math.exp(r * t) * (1 + (-r) * t);
    return Math.min(1, Math.max(0, val));
  }

  const omegaD = omega * Math.sqrt(1 - zeta * zeta);
  const val =
    1 -
    Math.exp(-zeta * omega * t) *
      (Math.cos(omegaD * t) + (zeta * omega * Math.sin(omegaD * t)) / omegaD);
  return Math.min(1, Math.max(0, val));
}
