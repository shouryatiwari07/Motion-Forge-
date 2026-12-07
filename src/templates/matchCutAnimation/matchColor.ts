import type { CSSProperties } from 'react';
import type { Beat, BeatBackground } from './types';

export const BLEND_WINDOW = 3;

export function isLightBackground(bg: BeatBackground): boolean {
  if (bg.type === 'solid' || bg.type === 'paper') {
    const hex = bg.value.replace('#', '');
    if (hex.length === 6) {
      const r = parseInt(hex.substring(0, 2), 16);
      const g = parseInt(hex.substring(2, 4), 16);
      const b = parseInt(hex.substring(4, 6), 16);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return lum > 0.45;
    }
  }
  return true;
}

export function backgroundToCSS(bg: BeatBackground): string {
  switch (bg.type) {
    case 'paper':
    case 'solid':
      return bg.value;
    case 'gradient':
      return bg.value;
    case 'image':
      return `url(${bg.value}) center/cover no-repeat`;
    default:
      return '#F4F0E8';
  }
}

export function computeSeamStyle(
  frame: number,
  beatOffsets: number[],
  beats: Beat[],
  cameraScale: number,
  cameraTranslateX: number
): CSSProperties {
  let activeBeatIndex = Math.max(0, beats.length - 1);
  for (let i = 0; i < beatOffsets.length; i++) {
    if (frame < beatOffsets[i] + beats[i].durationInFrames) {
      activeBeatIndex = i;
      break;
    }
  }

  const currentCutFrame = beatOffsets[activeBeatIndex];
  const framesSinceCut = frame - currentCutFrame;

  let blurPx = 0;
  let brightness = 1.0;
  let contrast = 1.0;

  if (framesSinceCut >= 0 && framesSinceCut <= BLEND_WINDOW && activeBeatIndex > 0) {
    const p = framesSinceCut / BLEND_WINDOW;
    blurPx = (1 - p) * 1.5;
    brightness = 1 + (1 - p) * 0.08;
    contrast = 1 + (1 - p) * 0.05;
  }

  const nextCutFrame = activeBeatIndex < beats.length - 1 ? beatOffsets[activeBeatIndex + 1] : 999999;
  const framesUntilNextCut = nextCutFrame - frame;
  if (framesUntilNextCut > 0 && framesUntilNextCut <= BLEND_WINDOW) {
    const p = 1 - framesUntilNextCut / BLEND_WINDOW;
    blurPx = Math.max(blurPx, p * 1.2);
    brightness = Math.max(brightness, 1 + p * 0.06);
  }

  return {
    filter: blurPx > 0.1 ? `blur(${blurPx.toFixed(2)}px) brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)})` : undefined,
  };
}
