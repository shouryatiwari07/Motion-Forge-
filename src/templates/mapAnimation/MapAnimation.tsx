import React, { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { AUTHENTIC_INDIA_FULL_PATH } from './authenticGeoData';
import { MapColorTheme, MapStoryProps, MAP_THEMES } from './types';

/*
 * All-India reveal, rebuilt from the reference reel:
 *  - wide shot of grey satellite land with dark seas, India in red (terrain shows through)
 *  - camera pushes in hard on India
 *  - the person rises from the southern tip, masked by India's coastline,
 *    until only their head breaks out above the north
 *  - a yellow name tag types itself out at neck height
 * Drawn on one <canvas> so preview and MP4 export are pixel-identical.
 */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (f: number, a: number, len: number, ease = easeOut) => ease((f - a) / len);

// World units = India SVG path units. Mainland India ≈ x 84-930, y 64-990.
// The source outline is vertically squashed; stretch it to India's true, taller-than-wide proportions.
const SY = 1.28;
const sy = (y: number) => 40 + (y - 40) * SY;
const IND = { x: 60, y: -10, w: 1180, h: Math.round(1030 * SY) };

/** Full Jammu & Kashmir + Ladakh as on India's official map (lon/lat), merged into the outline. */
const KASHMIR_LONLAT: [number, number][] = [
  [73.65, 32.55], [73.75, 32.9], [73.55, 33.15], [73.65, 33.45], [73.45, 33.75], [73.55, 34.05], [73.3, 34.3],
  [73.05, 34.45], [72.75, 34.7], [72.6, 34.95], [72.85, 35.15], [72.95, 35.4], [72.6, 35.6], [72.3, 35.85],
  [71.95, 36.05], [72.15, 36.3], [72.55, 36.45], [72.95, 36.7], [73.45, 36.85], [73.9, 36.9], [74.4, 37.0],
  [74.85, 37.1], [75.15, 37.0], [75.45, 36.95], [75.85, 36.75], [76.05, 36.5], [76.4, 36.4], [76.75, 36.2],
  [77.05, 36.05], [77.45, 35.95], [77.8, 35.85], [78.15, 35.95], [78.5, 35.95], [78.9, 35.8], [79.35, 35.75],
  [79.75, 35.55], [80.2, 35.45], [80.35, 35.2], [80.25, 34.95], [79.95, 34.75], [80.0, 34.45], [79.65, 34.3],
  [79.35, 34.1], [78.95, 33.85], [78.85, 33.55], [79.1, 33.25], [79.15, 33.0], [78.95, 32.75], [78.75, 32.55],
  [78.4, 32.55], [77.9, 32.65], [77.3, 32.6], [76.6, 32.7], [76.0, 32.65], [75.4, 32.4], [74.7, 32.45], [74.2, 32.5],
];

/** Natural, coastline-like edge: deterministic midpoint displacement between the vertices. */
function roughen(pts: [number, number][], levels = 5, amp = 5): [number, number][] {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let cur = pts;
  let a = amp;
  for (let l = 0; l < levels; l++) {
    const next: [number, number][] = [];
    for (let i = 0; i < cur.length; i++) {
      const [x1, y1] = cur[i];
      const [x2, y2] = cur[(i + 1) % cur.length];
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const off = rnd() * a * Math.min(1, len / 12);
      next.push(cur[i], [(x1 + x2) / 2 - (dy / len) * off, (y1 + y2) / 2 + (dx / len) * off]);
    }
    cur = next;
    a *= 0.55;
  }
  return cur;
}
const lonX = (lon: number) => 84 + (lon - 68.15) * 38.43;
const latY = (lat: number) => 259 - (lat - 29.47) * 32.26;
const MASK_SCALE = 1.5;
const HEAD_ROOM_Y = sy(470); // above this world line the person is not masked (head breaks out)

const LAND: Record<MapColorTheme, { fill: string; deep: string; glow: string }> = {
  red: { fill: '#C4121C', deep: '#5A0609', glow: 'rgba(255,40,40,' },
  blue: { fill: '#1E63E0', deep: '#061A45', glow: 'rgba(60,140,255,' },
  green: { fill: '#12A15E', deep: '#03311B', glow: 'rgba(40,230,140,' },
};

// ── asset cache (images must be ready before an export frame is drawn) ──
const images = new Map<string, HTMLImageElement>();
function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = images.get(src);
  if (hit?.complete && hit.naturalWidth) return Promise.resolve(hit);
  return new Promise((resolve, reject) => {
    const img = hit ?? new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    if (!hit) {
      img.src = src;
      images.set(src, img);
    }
  });
}
const ready = (src: string) => {
  const img = images.get(src);
  return img && img.complete && img.naturalWidth ? img : null;
};
const TERRAIN = '/asset/terrain-grey.jpg';

export async function preloadMapAssets(personImage: string) {
  await Promise.all([loadImage(TERRAIN), loadImage(personImage).catch(() => null)]);
}

let indiaPath: Path2D | null = null;
let indiaMask: HTMLCanvasElement | null = null;
function getIndiaMask() {
  if (indiaMask) return indiaMask;
  indiaPath ??= new Path2D(AUTHENTIC_INDIA_FULL_PATH);
  const c = document.createElement('canvas');
  c.width = IND.w * MASK_SCALE;
  c.height = IND.h * MASK_SCALE;
  const ctx = c.getContext('2d')!;
  ctx.scale(MASK_SCALE, MASK_SCALE);
  ctx.translate(-IND.x, -IND.y);
  ctx.translate(0, 40);
  ctx.scale(1, SY);
  ctx.translate(0, -40);
  ctx.fillStyle = '#fff';
  ctx.fill(indiaPath);
  ctx.beginPath();
  roughen(KASHMIR_LONLAT.map(([lon, lat]) => [lonX(lon), latY(lat)] as [number, number])).forEach(([x, y], i) =>
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y),
  );
  ctx.closePath();
  ctx.fill();
  indiaMask = c;
  return c;
}

const SKY_PAD = 400;
let maskSky: HTMLCanvasElement | null = null;
/** India mask with a soft-edged open band above the northern border (head room). */
function getMaskWithSky() {
  if (maskSky) return maskSky;
  const m = getIndiaMask();
  const c = document.createElement('canvas');
  c.width = m.width;
  c.height = m.height + SKY_PAD * MASK_SCALE;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(m, 0, SKY_PAD * MASK_SCALE);
  const top = (SKY_PAD + HEAD_ROOM_Y - IND.y) * MASK_SCALE;
  const g = ctx.createLinearGradient(0, top - 60 * MASK_SCALE, 0, top);
  g.addColorStop(0, '#fff');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, top);
  maskSky = c;
  return c;
}

// Terrain is mapped onto the world with this fixed rectangle so India and the ground line up.
const TERRAIN_RECT = { x: -3400, y: -2800, w: 7600, h: 7600 };

const layerCache = new Map<string, HTMLCanvasElement>();

/** India filled with colour, the terrain multiplied through it. */
function getIndiaLayer(theme: MapColorTheme, terrain: HTMLImageElement) {
  const key = `india-${theme}`;
  const hit = layerCache.get(key);
  if (hit) return hit;
  const mask = getIndiaMask();
  const c = document.createElement('canvas');
  c.width = mask.width;
  c.height = mask.height;
  const ctx = c.getContext('2d')!;
  ctx.save();
  ctx.scale(MASK_SCALE, MASK_SCALE);
  ctx.translate(-IND.x, -IND.y);
  ctx.drawImage(terrain, TERRAIN_RECT.x, TERRAIN_RECT.y, TERRAIN_RECT.w, TERRAIN_RECT.h);
  ctx.restore();
  const pal = LAND[theme];
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = pal.fill;
  ctx.fillRect(0, 0, c.width, c.height);
  // darker toward the south, like the reference
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(120,120,120,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  layerCache.set(key, c);
  return c;
}

/** India filled with one flat colour (used for the extruded side and the rim light). */
function getTint(key: string, color: string) {
  const hit = layerCache.get(key);
  if (hit) return hit;
  const mask = getIndiaMask();
  const c = document.createElement('canvas');
  c.width = mask.width;
  c.height = mask.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  layerCache.set(key, c);
  return c;
}

/** Soft coloured glow hugging India's coastline. */
function getGlowLayer(theme: MapColorTheme) {
  const key = `glow-${theme}`;
  const hit = layerCache.get(key);
  if (hit) return hit;
  const mask = getIndiaMask();
  const pad = 60 * MASK_SCALE;
  const c = document.createElement('canvas');
  c.width = mask.width + pad * 2;
  c.height = mask.height + pad * 2;
  const ctx = c.getContext('2d')!;
  ctx.filter = `blur(${14 * MASK_SCALE}px)`;
  ctx.drawImage(mask, pad, pad);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = `${LAND[theme].glow}0.75)`;
  ctx.fillRect(0, 0, c.width, c.height);
  layerCache.set(key, c);
  return c;
}

/** Dark sea shaped around the peninsula; Pakistan/Iran and Myanmar/SE Asia stay land. */
function getSeaLayer() {
  const hit = layerCache.get('sea');
  if (hit) return hit;
  const S = 0.5;
  const area = { x: -3400, y: 200, w: 7600, h: 4600 };
  const c = document.createElement('canvas');
  c.width = area.w * S;
  c.height = area.h * S;
  const ctx = c.getContext('2d')!;
  ctx.scale(S, S);
  ctx.translate(-area.x, -area.y);
  ctx.fillStyle = 'rgba(9,6,7,0.94)';
  ctx.fillRect(area.x, sy(470), area.w, area.y + area.h - sy(470));
  const g = ctx.createLinearGradient(0, sy(400), 0, sy(520));
  g.addColorStop(0, 'rgba(9,6,7,0)');
  g.addColorStop(1, 'rgba(9,6,7,0.94)');
  ctx.fillStyle = g;
  ctx.fillRect(area.x, sy(400), area.w, sy(520) - sy(400));
  ctx.globalCompositeOperation = 'destination-out';
  ctx.filter = 'blur(16px)';
  const land = (pts: number[][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, sy(y)) : ctx.moveTo(x, sy(y))));
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = '#000';
  // Pakistan / Iran / Arabia coast
  land([[-3400, 300], [-3400, 640], [-1100, 700], [-700, 560], [-300, 540], [0, 520], [110, 470], [170, 400], [170, 300]]);
  land([[-3400, 640], [-3400, 1300], [-1350, 1100], [-1150, 820], [-1100, 700]]);
  // Bangladesh / Myanmar / SE Asia
  land([[760, 300], [780, 560], [850, 590], [880, 700], [930, 820], [990, 960], [1060, 1120], [1180, 1260], [1400, 1500], [1800, 3000], [4200, 3000], [4200, 300]]);
  // Sri Lanka
  ctx.beginPath();
  ctx.ellipse(560, sy(1005), 26, 44 * SY, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(getIndiaMask(), IND.x, IND.y, IND.w, IND.h);
  ctx.filter = 'none';
  (c as HTMLCanvasElement & { area?: typeof area }).area = area;
  layerCache.set('sea', c);
  return c;
}

let grainTile: HTMLCanvasElement | null = null;
/** Realistic cloud bank: fractal value noise, lit from the top-left, with soft wispy edges (cached per variant). */
const cloudCache = new Map<number, HTMLCanvasElement>();
function getClouds(variant: number) {
  const hit = cloudCache.get(variant);
  if (hit) return hit;
  const Wc = 640;
  const Hc = 400;
  // lattice of random values for value noise
  const N = 256;
  const perm = new Float32Array(N * N);
  let seed = 4099 + variant * 7919;
  for (let i = 0; i < perm.length; i++) perm[i] = (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
  const vnoise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const at = (i: number, j: number) => perm[((j & (N - 1)) * N) + (i & (N - 1))];
    return lerpN(lerpN(at(xi, yi), at(xi + 1, yi), u), lerpN(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
  };
  const fbm = (x: number, y: number) => {
    let sum = 0, amp = 0.5, fr = 1;
    for (let o = 0; o < 5; o++) {
      sum += amp * vnoise(x * fr, y * fr);
      fr *= 2.03;
      amp *= 0.5;
    }
    return sum;
  };
  const dens = new Float32Array(Wc * Hc);
  for (let y = 0; y < Hc; y++) {
    for (let x = 0; x < Wc; x++) {
      const nx = x / 140, ny = y / 110;
      // domain warp gives billowy, natural shapes
      const wx = fbm(nx + 5.2, ny + 1.3) * 1.6;
      const wy = fbm(nx + 1.7, ny + 9.2) * 1.6;
      const n = fbm(nx + wx, ny + wy);
      const ex = (x - Wc / 2) / (Wc / 2), ey = (y - Hc / 2) / (Hc / 2);
      const fall = Math.max(0, 1 - Math.pow(ex * ex + ey * ey * 1.1, 1.3));
      const d = (n - 0.42 + fall * 0.32 - 0.22) * 3.2;
      dens[y * Wc + x] = Math.max(0, Math.min(1, d)) * Math.min(1, fall * 2.2);
    }
  }
  const c = document.createElement('canvas');
  c.width = Wc;
  c.height = Hc;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(Wc, Hc);
  for (let y = 0; y < Hc; y++) {
    for (let x = 0; x < Wc; x++) {
      const i = y * Wc + x;
      const d = dens[i];
      // light from the top-left: compare with the density toward the light
      const toward = dens[Math.max(0, y - 4) * Wc + Math.max(0, x - 4)];
      const lit = Math.max(0, Math.min(1, 0.8 + (d - toward) * -1.1 + (1 - d) * 0.15));
      const r = 150 + lit * 105, g = 152 + lit * 103, b = 160 + lit * 95;
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = Math.pow(d, 0.85) * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cloudCache.set(variant, c);
  return c;
}

/** Clouds cover the frame, then part left/right as the camera pushes through; faint wisps linger at the edges. */
function drawClouds(ctx: CanvasRenderingContext2D, W: number, H: number, f: number) {
  const part = span(f, 2, 52, easeInOut);
  const D = Math.max(W, H);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const bank = (variant: number, cx: number, cy: number, scale: number, alpha: number) => {
    if (alpha <= 0.003) return;
    const img = getClouds(variant);
    const w = D * 1.35 * scale;
    const h = (w * img.height) / img.width;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  };
  const grow = 1 + part * 0.7;
  const cover = 1 - part;
  // one consistent bank fills the opening frame, then splits and slides away
  bank(0, W * 0.5, H * 0.5, 1.5 * grow, cover * cover * 1.2);
  bank(1, W * (0.22 - part * 0.9), H * 0.36, grow, cover * 1.6);
  bank(2, W * (0.8 + part * 0.9), H * 0.64, grow, cover * 1.6);
  bank(2, W * (0.55 + part * 0.5), H * (0.16 - part * 0.5), grow * 0.9, cover * 1.3);
  bank(1, W * (0.42 - part * 0.5), H * (0.86 + part * 0.5), grow * 0.9, cover * 1.3);
  // lingering wisps drifting slowly at the edges
  const drift = f / MAP_DURATION_FRAMES_FOR_CLOUDS;
  const linger = 0.2 * span(f, 40, 40, easeInOut);
  bank(2, W * (-0.1 + drift * 0.08), H * 0.86, 0.7, linger);
  bank(1, W * (1.1 - drift * 0.08), H * 0.1, 0.65, linger * 0.8);
  ctx.restore();
}
const MAP_DURATION_FRAMES_FOR_CLOUDS = 150;

function getGrain() {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

let sweepScratch: HTMLCanvasElement | null = null;
/** A soft diagonal band of light that travels across India, clipped to its shape. */
function getSweep(t: number) {
  const mask = getIndiaMask();
  sweepScratch ??= document.createElement('canvas');
  const c = sweepScratch;
  if (c.width !== mask.width) {
    c.width = mask.width;
    c.height = mask.height;
  }
  const ctx = c.getContext('2d')!;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, c.width, c.height);
  const x = lerp(-0.4, 1.4, t) * c.width;
  const g = ctx.createLinearGradient(x - c.width * 0.25, 0, x + c.width * 0.25, c.height * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,235,225,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  return c;
}

let personScratch: HTMLCanvasElement | null = null;

type Badge = { nameBg: string; nameText: string; roleBg: string; roleText: string };

function drawFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  f: number,
  opts: { theme: MapColorTheme; personImage: string; personName: string; personRole: string; badge: Badge; zoom: boolean; clouds: boolean },
) {
  const portrait = H > W;
  const terrain = ready(TERRAIN);
  const person = ready(opts.personImage);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#121213';
  ctx.fillRect(0, 0, W, H);

  // ── camera: wide establishing shot → tight on India ──
  const push = opts.zoom ? span(f, 6, 72, easeInOut) : 1;
  const drift = opts.zoom ? span(f, 78, 72, (t) => t) : 0;
  // whole India incl. the north-east: x 84-1208, y 64-992
  const fitW = 1124;
  const fitH = 979 * SY; // y 13-992 incl. full Kashmir
  const fitAll = Math.min((W * 0.96) / fitW, (H * (portrait ? 0.95 : 0.8)) / fitH); // edge-to-edge, whole country
  const startScale = fitAll * 0.5;
  const endScale = fitAll;
  const scale = lerp(startScale, endScale, push) * (1 + 0.025 * drift);
  const cx = lerp(600, 646, push);
  const cy = lerp(sy(490), sy(502), push);
  const camX = W / 2 - cx * scale;
  const camY = H * (portrait ? 0.48 : 0.5) - cy * scale;
  ctx.setTransform(scale, 0, 0, scale, camX, camY);

  // grey land
  if (terrain) ctx.drawImage(terrain, TERRAIN_RECT.x, TERRAIN_RECT.y, TERRAIN_RECT.w, TERRAIN_RECT.h);
  ctx.fillStyle = 'rgba(18,18,20,0.38)';
  ctx.fillRect(TERRAIN_RECT.x, TERRAIN_RECT.y, TERRAIN_RECT.w, TERRAIN_RECT.h);

  // dark seas
  const sea = getSeaLayer() as HTMLCanvasElement & { area?: { x: number; y: number; w: number; h: number } };
  if (sea.area) ctx.drawImage(sea, sea.area.x, sea.area.y, sea.area.w, sea.area.h);

  // India
  const landIn = 0.35 + 0.65 * span(f, 0, 14);
  const pad = 60;
  ctx.globalAlpha = landIn * (0.75 + 0.25 * Math.sin(f * 0.11) ** 2);
  ctx.drawImage(getGlowLayer(opts.theme), IND.x - pad, IND.y - pad, IND.w + pad * 2, IND.h + pad * 2);
  ctx.globalAlpha = landIn;
  // raised slab: deep shadow, extruded side wall, light rim, then the textured top
  const depth = 16;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 40 * scale;
  ctx.shadowOffsetY = 26 * scale;
  ctx.drawImage(getTint(`side-${opts.theme}`, LAND[opts.theme].deep), IND.x, IND.y + depth, IND.w, IND.h);
  ctx.restore();
  const side = getTint(`side-${opts.theme}`, LAND[opts.theme].deep);
  for (let d = depth; d > 0; d -= 2) ctx.drawImage(side, IND.x, IND.y + d, IND.w, IND.h);
  ctx.drawImage(getTint('rim', 'rgba(255,225,220,0.55)'), IND.x - 1.5, IND.y - 2, IND.w, IND.h);
  if (terrain) ctx.drawImage(getIndiaLayer(opts.theme, terrain), IND.x, IND.y, IND.w, IND.h);
  const sweepT = (f - 58) / 40;
  if (sweepT > 0 && sweepT < 1) {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.55 * Math.sin(Math.PI * sweepT);
    ctx.drawImage(getSweep(easeInOut(sweepT)), IND.x, IND.y, IND.w, IND.h);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;

  // ── person rises inside India; the portrait runs past the southern tip so India is filled ──
  const rise = span(f, 14, 46, (t) => 1 - Math.pow(1 - clamp01(t), 3.4));
  const size = Math.round(1010 * SY); // world units: head near the northern border, suit past Kanyakumari
  const endTop = sy(30);
  const left = 500 - size / 2;
  const topY = endTop + (1 - rise) * 900 * SY;

  if (person && rise > 0) {
    const R = Math.min(1.4, Math.max(0.5, scale));
    const sw = Math.ceil(size * R);
    personScratch ??= document.createElement('canvas');
    const pc = personScratch;
    if (pc.width !== sw || pc.height !== sw) {
      pc.width = sw;
      pc.height = sw;
    }
    const p = pc.getContext('2d')!;
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.globalCompositeOperation = 'source-over';
    p.clearRect(0, 0, sw, sw);
    const ir = person.naturalWidth / person.naturalHeight;
    const dw = ir >= 1 ? sw : sw * ir;
    const dh = ir >= 1 ? sw / ir : sw;
    p.drawImage(person, (sw - dw) / 2, sw - dh, dw, dh);
    // keep only what is inside India (plus the sky above the northern border for the head)
    p.globalCompositeOperation = 'destination-in';
    p.setTransform(R, 0, 0, R, -left * R, -topY * R);
    p.drawImage(getMaskWithSky(), IND.x, IND.y - SKY_PAD, IND.w, IND.h + SKY_PAD);

    ctx.save();
    ctx.shadowColor = `${LAND[opts.theme].glow}0.7)`;
    ctx.shadowBlur = 20 * scale;
    ctx.drawImage(pc, left, topY, size, size);
    ctx.restore();
  }

  if (opts.clouds) drawClouds(ctx, W, H, f);

  // ── name tag types out at neck height ──
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const name = opts.personName.trim();
  // type by grapheme so Indic syllables (e.g. शि) never appear split
  const glyphs = typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name), (g) => g.segment)
    : Array.from(name);
  const typeStart = 52;
  const shown = Math.floor(clamp01((f - typeStart) / Math.max(10, glyphs.length * 1.6)) * glyphs.length + 0.0001);
  const tagIn = span(f, typeStart - 4, 8);
  if (tagIn > 0 && name) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const neckY = sy(735) * scale + camY; // over the southern peninsula
    const centerX = 470 * scale + camX;
    const fs = Math.round(portrait ? W * 0.044 : H * 0.04);
    ctx.font = `800 ${fs}px Inter, "Helvetica Neue", Arial, sans-serif`;
    ctx.textBaseline = 'middle';
    const text = glyphs.slice(0, Math.max(1, shown)).join('');
    const tw = ctx.measureText(text).width;
    const padX = fs * 0.42;
    const h = fs * 1.34;
    const w = tw + padX * 2;
    const x = centerX - w / 2;
    const y = neckY - h / 2 + (1 - tagIn) * fs * 0.5;
    ctx.globalAlpha = tagIn;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = fs * 0.5;
    ctx.shadowOffsetY = fs * 0.15;
    ctx.fillStyle = opts.badge.nameBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, fs * 0.12);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    // thin top highlight for a printed-card finish
    const sheen = ctx.createLinearGradient(0, y, 0, y + h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, fs * 0.12);
    ctx.fill();
    ctx.fillStyle = opts.badge.nameText;
    ctx.fillText(text, x + padX, y + h / 2 + fs * 0.03);
    if (shown < glyphs.length && Math.floor(f / 4) % 2 === 0) {
      ctx.fillRect(x + padX + tw + fs * 0.06, y + h * 0.22, fs * 0.08, h * 0.56);
    }

    const role = opts.personRole.trim();
    const roleIn = span(f, typeStart + glyphs.length * 1.6 + 4, 12);
    if (role && roleIn > 0) {
      const rfs = fs * 0.62;
      ctx.font = `700 ${rfs}px Inter, "Helvetica Neue", Arial, sans-serif`;
      const rw = ctx.measureText(role).width + rfs * 0.9;
      const rh = rfs * 1.5;
      const ry = y + h + fs * 0.18 + (1 - roleIn) * -rfs * 0.4;
      ctx.globalAlpha = roleIn;
      ctx.fillStyle = opts.badge.roleBg;
      ctx.beginPath();
      ctx.roundRect(centerX - rw / 2, ry, rw, rh, rfs * 0.15);
      ctx.fill();
      ctx.fillStyle = opts.badge.roleText;
      ctx.fillText(role, centerX - rw / 2 + rfs * 0.45, ry + rh / 2 + rfs * 0.03);
    }
    ctx.globalAlpha = 1;
  }

  // vignette
  const v = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.45, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);

  // fine film grain, re-seeded every frame
  const grain = ctx.createPattern(getGrain(), 'repeat');
  if (grain) {
    grain.setTransform(new DOMMatrix().translate((f * 73) % 256, (f * 151) % 256));
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

/** Draw one frame of the reveal onto any 2D context (used by the MP4 export). */
export function renderMapFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  frame: number,
  props: Pick<MapStoryProps, 'personName' | 'personRole' | 'personImage' | 'badgeColors' | 'theme' | 'enableCameraZoom' | 'enableClouds'>,
) {
  const themeId: MapColorTheme = (props.theme && MAP_THEMES[props.theme] ? props.theme : 'red') as MapColorTheme;
  const pal = MAP_THEMES[themeId];
  drawFrame(ctx, W, H, frame, {
    theme: themeId,
    personImage: props.personImage || '/asset/map-default-person.png',
    personName: props.personName || '',
    personRole: props.personRole || '',
    zoom: props.enableCameraZoom ?? true,
    clouds: props.enableClouds ?? true,
    badge: {
      nameBg: props.badgeColors?.nameBg || pal.nameBadgeBg,
      nameText: props.badgeColors?.nameText || pal.nameTextColor,
      roleBg: props.badgeColors?.roleBg || pal.roleBadgeBg,
      roleText: props.badgeColors?.roleText || pal.roleTextColor,
    },
  });
}

export const MapAnimation: React.FC<MapStoryProps> = memo(function MapAnimation({
  personName = 'Your Name',
  personRole = '',
  personImage = '/asset/map-default-person.png',
  badgeColors,
  theme = 'red',
  enableCameraZoom = true,
  enableClouds = true,
  aspect = '16:9',
  frame = 0,
  className = '',
  style,
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [, force] = React.useReducer((n: number) => n + 1, 0);
  const portrait = aspect === '9:16';
  const W = portrait ? 1080 : 1920;
  const H = portrait ? 1920 : 1080;
  const themeId: MapColorTheme = (MAP_THEMES[theme] ? theme : 'red') as MapColorTheme;
  const pal = MAP_THEMES[themeId];
  const badge: Badge = {
    nameBg: badgeColors?.nameBg || pal.nameBadgeBg,
    nameText: badgeColors?.nameText || pal.nameTextColor,
    roleBg: badgeColors?.roleBg || pal.roleBadgeBg,
    roleText: badgeColors?.roleText || pal.roleTextColor,
  };

  // redraw once assets arrive
  useEffect(() => {
    let live = true;
    preloadMapAssets(personImage).then(() => live && force());
    return () => {
      live = false;
    };
  }, [personImage]);

  useLayoutEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    drawFrame(ctx, W, H, frame, {
      theme: themeId,
      personImage,
      personName,
      personRole: personRole || '',
      badge,
      zoom: enableCameraZoom,
      clouds: enableClouds,
    });
  });

  return (
    <div
      className={`map-animation-root ${className}`}
      style={{ position: 'relative', width: '100%', height: '100%', background: '#121213', overflow: 'hidden', ...style }}
    >
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
      />
    </div>
  );
});
