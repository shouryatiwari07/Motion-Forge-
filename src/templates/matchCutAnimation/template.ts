import { DURATION_FRAMES, FPS, HEIGHT, WIDTH } from './timeline';

export const matchCutAnimationTemplate = {
  id: 'match-cut-animation',
  name: 'Match Cut Animation',
  width: WIDTH,
  height: HEIGHT,
  aspects: ['9:16', '16:9'],
  landscape: { width: 1920, height: 1080 },
  fps: FPS,
  durationInFrames: DURATION_FRAMES,
  duration: '5s',
  export: { format: 'mp4', codec: 'h264', frameBased: true },
} as const;
