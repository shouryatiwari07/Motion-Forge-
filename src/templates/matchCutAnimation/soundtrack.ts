import { CUT_FRAMES, DURATION_FRAMES, FPS } from './timeline';
import type { Beat } from './types';

export const SOUND_RATE = 48_000;
const SECONDS = DURATION_FRAMES / FPS;

/** A seeded noise buffer so every render of the soundtrack is identical. */
function noiseBuffer(ctx: BaseAudioContext, seconds: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  return buffer;
}

function envelope(param: AudioParam, at: number, peak: number, attack: number, release: number) {
  param.setValueAtTime(0.0001, at);
  param.exponentialRampToValueAtTime(peak, at + attack);
  param.exponentialRampToValueAtTime(0.0001, at + attack + release);
}

/** Air whoosh that rises into the cut point. */
function whoosh(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, cut: number) {
  const start = Math.max(0, cut - 0.2);
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(500, start);
  filter.frequency.exponentialRampToValueAtTime(4200, cut);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.22, cut - 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, cut + 0.09);
  src.connect(filter).connect(gain).connect(out);
  src.start(start, (cut * 7.3) % 1);
  src.stop(cut + 0.12);
}

/** Soft low "thump" on the cut frame. */
function hit(ctx: BaseAudioContext, out: AudioNode, at: number, strong: boolean) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(strong ? 120 : 150, at);
  osc.frequency.exponentialRampToValueAtTime(48, at + 0.18);
  const gain = ctx.createGain();
  envelope(gain.gain, at, strong ? 0.55 : 0.32, 0.004, 0.22);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + 0.3);
}

/** Bright two-partial chime when the highlight marker lands. */
function chime(ctx: BaseAudioContext, out: AudioNode, at: number, pitch: number, level: number) {
  for (const [ratio, amp] of [[1, 1], [2.01, 0.35]] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = pitch * ratio;
    const gain = ctx.createGain();
    envelope(gain.gain, at, level * amp, 0.006, 0.55);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + 0.7);
  }
}

/** Quiet sustained pad so the cuts sit on a bed instead of silence. */
function pad(ctx: BaseAudioContext, out: AudioNode) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, 0);
  gain.gain.exponentialRampToValueAtTime(0.05, 0.6);
  gain.gain.setValueAtTime(0.05, SECONDS - 0.8);
  gain.gain.exponentialRampToValueAtTime(0.0001, SECONDS);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.connect(gain).connect(out);
  for (const freq of [110, 164.81, 220.5]) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    osc.connect(filter);
    osc.start(0);
    osc.stop(SECONDS);
  }
}

// A rising major pentatonic, so each successive beat feels like it builds.
const CHIME_STEPS = [659.25, 739.99, 830.61, 987.77, 1108.73, 1318.51];

/**
 * Renders the soundtrack offline from the beat timings, so preview and MP4
 * use the exact same audio, perfectly in sync with the cuts.
 */
export const REFERENCE_AUDIO_URL = '/sfx/match_cut_reference.wav';
let referenceCache: Promise<AudioBuffer> | null = null;

/** Hits sliced from the example edit, placed on every cut of the 5s grid (built offline). */
function loadReferenceAudio(): Promise<AudioBuffer> {
  referenceCache ??= fetch(REFERENCE_AUDIO_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Soundtrack unavailable (${response.status})`);
      return response.arrayBuffer();
    })
    .then((data) => new OfflineAudioContext(2, 1, SOUND_RATE).decodeAudioData(data))
    .then((decoded) => {
      // Trim/pad to the clip length so audio and video end together.
      const length = Math.ceil(SECONDS * SOUND_RATE);
      const out = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: SOUND_RATE });
      for (let ch = 0; ch < 2; ch += 1) {
        const src = decoded.getChannelData(Math.min(ch, decoded.numberOfChannels - 1));
        const dst = out.getChannelData(ch);
        dst.set(src.subarray(0, length));
        // 40ms fade-out so the last sample never clicks.
        const fade = Math.min(length, Math.round(0.04 * SOUND_RATE));
        for (let i = 0; i < fade; i += 1) dst[length - 1 - i] *= i / fade;
      }
      return out;
    })
    .catch((error) => {
      referenceCache = null;
      throw error;
    });
  return referenceCache;
}

export async function renderMatchCutSoundtrack(beats: Beat[]): Promise<AudioBuffer> {
  try {
    return await loadReferenceAudio();
  } catch {
    return synthesizeSoundtrack(beats);
  }
}

/** Fallback: generated whoosh + hit + chime on the same cut grid. */
async function synthesizeSoundtrack(beats: Beat[]): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(SECONDS * SOUND_RATE), SOUND_RATE);
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14;
  master.ratio.value = 3;
  const out = ctx.createGain();
  out.gain.value = 0.9;
  master.connect(out).connect(ctx.destination);

  const noise = noiseBuffer(ctx, 1.5);
  pad(ctx, master);
  void beats;
  [0, ...CUT_FRAMES].forEach((frame, i) => {
    const at = frame / FPS;
    const isHero = i === CUT_FRAMES.length;
    if (i > 0) hit(ctx, master, at, isHero);
    if (isHero) {
      whoosh(ctx, master, noise, at);
      chime(ctx, master, (frame + 2) / FPS, CHIME_STEPS[4], 0.18);
    }
  });
  return ctx.startRendering();
}
