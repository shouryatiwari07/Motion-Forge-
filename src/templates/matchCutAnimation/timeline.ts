import type { Beat } from './types';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

/**
 * Cut rhythm measured from the reference edit (720×1280, 30fps): a hard cut every 3–4 frames,
 * repeating every 32 frames. Four bars of that rhythm, then the final line holds — 5s total.
 */
export const CUT_PATTERN = [3, 3, 3, 3, 4, 3, 3, 3, 3, 4] as const;
export const LEAD_CUT_COUNT = CUT_PATTERN.length * 4; // 40 cuts = 128 frames
export const HERO_FRAMES = 22;

/** Length of every cut, in frames (40 fast cuts + the hero hold). */
export const CUT_LENGTHS: number[] = [
  ...Array.from({ length: LEAD_CUT_COUNT }, (_, i) => CUT_PATTERN[i % CUT_PATTERN.length]),
  HERO_FRAMES,
];
/** First frame of every cut. */
export const CUT_STARTS: number[] = CUT_LENGTHS.map((_, i) => CUT_LENGTHS.slice(0, i).reduce((a, b) => a + b, 0));
export const DURATION_FRAMES = CUT_LENGTHS.reduce((a, b) => a + b, 0); // 150 frames = 5s
/** Frames where new text lands (every cut after the first). */
export const CUT_FRAMES = CUT_STARTS.slice(1);

/** Index of the cut showing at `frame`. */
export function cutIndexAt(frame: number) {
  const f = Math.max(0, Math.min(DURATION_FRAMES - 1, Math.floor(frame)));
  let lo = 0;
  let hi = CUT_STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (CUT_STARTS[mid] <= f) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Source lines are used as-is; the renderer spreads them across the cuts. */
export function paceBeats(beats: Beat[]): Beat[] {
  return beats;
}

export const normalizeFrame = (frame: number, maxFrames = DURATION_FRAMES) =>
  Math.max(0, Math.min(maxFrames - 1, Math.round(frame)));

export const frameToSeconds = (frame: number) => normalizeFrame(frame) / FPS;

/**
 * Frame shown by a playing <audio> of the soundtrack (the WAV is exactly DURATION_FRAMES long),
 * so previews can follow the audio clock instead of a separate timer. Null when the audio is
 * not actually producing sound yet (paused, loading or seeking).
 */
export function audioClockFrame(audio: HTMLAudioElement | null): number | null {
  if (!audio || audio.paused || audio.seeking || audio.readyState < 3) return null;
  return Math.min(DURATION_FRAMES - 1, Math.floor(audio.currentTime * FPS));
}
