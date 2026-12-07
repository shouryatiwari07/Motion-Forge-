/**
 * Turns an uploaded photo into something that reads as a "person cutout" on the map.
 *
 * - Transparent PNG/WebP cutouts are kept as-is (only downscaled).
 * - Opaque photos (JPEG, PNG without alpha) get a soft, feathered bust-shaped mask so
 *   they rise out of the map as a figure instead of a hard rectangle.
 *
 * Returns a blob: URL the caller owns (revoke it when replaced).
 */
export const DEFAULT_CUTOUT = '/asset/map-default-person.png';
const MAX_BYTES = 12 * 1024 * 1024;
const MAX_SIDE = 1024;
const ACCEPTED = ['image/png', 'image/webp', 'image/jpeg'];

export type PreparedCutout = { url: string; masked: boolean };

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That image could not be read.'));
    img.src = src;
  });
}

/** Share of edge pixels that are (mostly) transparent. Cutouts have transparent borders. */
function transparentEdgeShare(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const { data } = ctx.getImageData(0, 0, w, h);
  let clear = 0;
  let total = 0;
  const sample = (x: number, y: number) => {
    total += 1;
    if (data[(y * w + x) * 4 + 3] < 40) clear += 1;
  };
  const step = Math.max(1, Math.floor(Math.min(w, h) / 64));
  for (let x = 0; x < w; x += step) {
    sample(x, 0);
    sample(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    sample(0, y);
    sample(w - 1, y);
  }
  return total ? clear / total : 0;
}

export async function prepareCutout(file: File): Promise<PreparedCutout> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Use a PNG, WebP, or JPEG image.');
  if (file.size > MAX_BYTES) throw new Error('Image is larger than 12 MB.');

  const source = URL.createObjectURL(file);
  try {
    const img = await loadImage(source);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.drawImage(img, 0, 0, w, h);

    const isCutout = transparentEdgeShare(ctx, w, h) > 0.35;
    if (!isCutout) {
      // Feathered head-and-shoulders mask: an ellipse for the head/torso fading to the edges,
      // kept solid toward the bottom so the figure "stands" on the map.
      ctx.globalCompositeOperation = 'destination-in';
      const cx = w / 2;
      const cy = h * 0.46;
      const rx = w * 0.5;
      const ry = h * 0.56;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx * 2, rx * 2, rx * 4);
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not process that image.');
    return { url: URL.createObjectURL(blob), masked: !isCutout };
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function releaseCutout(url: string) {
  if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}
