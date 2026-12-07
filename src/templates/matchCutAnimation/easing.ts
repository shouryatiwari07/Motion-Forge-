export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

export const easeOutExpo = (value: number) => {
  const t = clamp(value);
  return t === 1 ? 1 : 1 - 2 ** (-10 * t);
};

export const easeInOutCubic = (value: number) => {
  const t = clamp(value);
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
};

export const interpolate = (frame: number, from: number, to: number, start: number, end: number, easing = smooth) => {
  const progress = easing((frame - start) / Math.max(1, end - start));
  return from + (to - from) * progress;
};
