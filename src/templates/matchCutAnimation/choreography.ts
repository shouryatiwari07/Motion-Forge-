import { easeInOutCubic, easeOutExpo, interpolate } from './easing';
import { normalizeFrame } from './timeline';
import type { CompositionState, PhraseStyle } from './types';

const hidden: PhraseStyle = { opacity: 0, transform: 'translate3d(0,40px,0) scale(.9)' };

export function getChoreography(inputFrame: number): CompositionState {
  const frame = normalizeFrame(inputFrame);
  const state: CompositionState = {
    background: '#0a0b0d', cameraX: 0, cameraY: 0, cameraScale: 1, rotation: 0,
    phraseA: hidden, phraseB: hidden, phraseC: hidden, wipe: 0, scene: 0,
  };

  if (frame < 45) {
    const scale = interpolate(frame, 1.45, 1, 0, 25, easeOutExpo);
    state.phraseA = { opacity: interpolate(frame, 0, 1, 0, 8), transform: `translate3d(${interpolate(frame, -44, -8, 0, 28, easeOutExpo)}%, 0, 0) scale(${scale})` };
    state.wipe = interpolate(frame, 0, 1, 8, 25, easeOutExpo);
  } else if (frame < 75) {
    state.scene = 1;
    state.cameraScale = interpolate(frame, 1, 3.8, 45, 58, easeInOutCubic);
    state.cameraX = interpolate(frame, 0, -54, 45, 61, easeInOutCubic);
    state.phraseA = { opacity: interpolate(frame, 1, 0, 55, 66), transform: 'translate3d(-8%,0,0) scale(1)' };
    state.phraseB = { opacity: interpolate(frame, 0, 1, 58, 68), transform: `translate3d(${interpolate(frame, 36, -4, 55, 73, easeOutExpo)}%,0,0) scale(${interpolate(frame, .82, 1, 58, 73, easeOutExpo)})` };
    state.wipe = interpolate(frame, 1, 0, 58, 72);
  } else if (frame < 120) {
    state.scene = 2;
    state.cameraScale = interpolate(frame, 1.2, 1, 75, 92, easeOutExpo);
    state.cameraX = interpolate(frame, 28, -32, 75, 116, easeInOutCubic);
    state.cameraY = interpolate(frame, 14, -10, 75, 116, easeInOutCubic);
    state.rotation = interpolate(frame, -2.5, 1.5, 75, 116, easeInOutCubic);
    state.phraseB = { opacity: 1, transform: `translate3d(${interpolate(frame, 18, -18, 75, 116)}%,0,0) scale(1.12)` };
    state.wipe = interpolate(frame, 0, 1, 88, 103, easeOutExpo);
  } else if (frame < 150) {
    state.scene = 3;
    state.cameraScale = interpolate(frame, 1, 4.4, 120, 132, easeInOutCubic);
    state.cameraY = interpolate(frame, 0, 44, 120, 136, easeInOutCubic);
    state.phraseB = { opacity: interpolate(frame, 1, 0, 127, 139), transform: 'translate3d(-18%,0,0) scale(1.12)' };
    state.phraseC = { opacity: interpolate(frame, 0, 1, 134, 145), transform: `translate3d(0,${interpolate(frame, 40, 0, 130, 147, easeOutExpo)}%) scale(${interpolate(frame, .72, 1, 132, 147, easeOutExpo)})` };
    state.wipe = interpolate(frame, 1, 0, 132, 146);
  } else {
    state.scene = 4;
    state.background = frame > 181 ? '#f4cf28' : '#0a0b0d';
    state.cameraScale = interpolate(frame, 1.7, 1, 150, 171, easeOutExpo);
    state.rotation = interpolate(frame, 2, 0, 150, 171, easeOutExpo);
    state.phraseC = { opacity: 1, transform: `translate3d(${interpolate(frame, 22, -3, 150, 177, easeOutExpo)}%,0,0) scale(1)` };
    state.wipe = interpolate(frame, 0, 1, 159, 181, easeInOutCubic);
  }
  return state;
}
