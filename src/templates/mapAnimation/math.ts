export type SpringConfig = {
  damping?: number;
  stiffness?: number;
  mass?: number;
  overshootClamping?: boolean;
};

export function spring({
  frame,
  fps = 30,
  config = {},
}: {
  frame: number;
  fps?: number;
  config?: SpringConfig;
}): number {
  if (frame <= 0) return 0;

  const damping = config.damping ?? 14;
  const stiffness = config.stiffness ?? 90;
  const mass = config.mass ?? 1;
  const overshootClamping = config.overshootClamping ?? false;

  const t = frame / fps;
  const c = damping;
  const k = stiffness;
  const m = mass;

  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));

  let val = 0;
  if (zeta < 1) {
    // Underdamped
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    val =
      1 -
      Math.exp(-zeta * w0 * t) *
        (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  } else if (zeta === 1) {
    // Critically damped
    val = 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  } else {
    // Overdamped
    const s1 = -w0 * (zeta - Math.sqrt(zeta * zeta - 1));
    const s2 = -w0 * (zeta + Math.sqrt(zeta * zeta - 1));
    val =
      1 -
      (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s2 - s1);
  }

  if (overshootClamping && val > 1) return 1;
  return Math.max(0, val);
}

export function interpolate(
  value: number,
  inputRange: [number, number] | [number, number, number],
  outputRange: [number, number] | [number, number, number],
  options?: { extrapolateLeft?: 'clamp' | 'extend'; extrapolateRight?: 'clamp' | 'extend' }
): number {
  const extLeft = options?.extrapolateLeft ?? 'clamp';
  const extRight = options?.extrapolateRight ?? 'clamp';

  if (inputRange.length === 2) {
    const [inMin, inMax] = inputRange;
    const [outMin, outMax] = outputRange;
    if (inMax === inMin) return outMin;

    let progress = (value - inMin) / (inMax - inMin);
    if (extLeft === 'clamp' && progress < 0) progress = 0;
    if (extRight === 'clamp' && progress > 1) progress = 1;

    return outMin + (outMax - outMin) * progress;
  }

  if (inputRange.length === 3 && outputRange.length === 3) {
    const [i0, i1, i2] = inputRange;
    const [o0, o1, o2] = outputRange;

    if (value <= i1) {
      const progress = i1 === i0 ? 0 : (value - i0) / (i1 - i0);
      const clamped = extLeft === 'clamp' ? Math.max(0, progress) : progress;
      return o0 + (o1 - o0) * clamped;
    } else {
      const progress = i2 === i1 ? 0 : (value - i1) / (i2 - i1);
      const clamped = extRight === 'clamp' ? Math.min(1, progress) : progress;
      return o1 + (o2 - o1) * clamped;
    }
  }

  return outputRange[0];
}
