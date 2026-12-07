import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { resolveMatchCutBeats } from './MatchCutAnimation';
import { buildPlan, renderMatchCutFrame, RENDER_FONTS, resetRendererCache } from './renderer';
import { renderMatchCutSoundtrack, SOUND_RATE } from './soundtrack';
import { DURATION_FRAMES, FPS } from './timeline';

const TEMPLATE_FONTS = RENDER_FONTS;

// Main/High/Baseline profiles at level 4.0–5.1: first one the browser accepts wins.
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.640033', 'avc1.42e033'];

/** Yield to the event loop without setTimeout's 1s clamp in background tabs. */
const yieldToBrowser = () =>
  new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });

/** Fonts must be decoded before frame 0 or the first cuts render in a fallback face. */
async function ensureFonts() {
  if (!('fonts' in document)) return;
  await Promise.all(TEMPLATE_FONTS.map((font) => document.fonts.load(font).catch(() => [])));
  await document.fonts.ready;
}

async function pickEncoderConfig(width: number, height: number): Promise<VideoEncoderConfig> {
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: 10_000_000,
      framerate: FPS,
      latencyMode: 'quality',
      avc: { format: 'avc' },
    };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config;
    } catch {
      /* try next codec */
    }
  }
  throw new Error('This browser cannot encode H.264 at this resolution. Try Chrome or Edge on desktop.');
}

async function pickAudioConfig(): Promise<{ config: AudioEncoderConfig; muxCodec: 'aac' | 'opus' } | null> {
  if (!('AudioEncoder' in window)) return null;
  const options: Array<[string, 'aac' | 'opus']> = [['mp4a.40.2', 'aac'], ['opus', 'opus']];
  for (const [codec, muxCodec] of options) {
    const config: AudioEncoderConfig = { codec, sampleRate: SOUND_RATE, numberOfChannels: 2, bitrate: 160_000 };
    try {
      if ((await AudioEncoder.isConfigSupported(config)).supported) return { config, muxCodec };
    } catch {
      /* try next */
    }
  }
  return null;
}

/** Feed the rendered soundtrack to the encoder in 1024-sample planar chunks. */
async function encodeSoundtrack(buffer: AudioBuffer, encoder: AudioEncoder) {
  const CHUNK = 1024;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  for (let offset = 0; offset < buffer.length; offset += CHUNK) {
    const frames = Math.min(CHUNK, buffer.length - offset);
    const planar = new Float32Array(frames * 2);
    planar.set(left.subarray(offset, offset + frames), 0);
    planar.set(right.subarray(offset, offset + frames), frames);
    const data = new AudioData({
      format: 'f32-planar',
      sampleRate: buffer.sampleRate,
      numberOfFrames: frames,
      numberOfChannels: 2,
      timestamp: Math.round((offset / buffer.sampleRate) * 1_000_000),
      data: planar,
    });
    encoder.encode(data);
    data.close();
  }
  await encoder.flush();
}

export async function exportMatchCutAnimationMp4({
  phrase,
  topic = 'cinema',
  look = 'auto',
  anchorWord = '',
  aspect,
  withSound = true,
  onProgress,
}: {
  phrase: string;
  topic?: string;
  look?: string;
  anchorWord?: string;
  aspect: '9:16' | '16:9';
  withSound?: boolean;
  onProgress?: (progress: number) => void;
}) {
  if (!window.isSecureContext)
    throw new Error('MP4 export needs a secure page. Open the app over HTTPS (or localhost).');
  if (!('VideoEncoder' in window))
    throw new Error('MP4 export requires Chrome, Edge, or another browser with WebCodecs support.');

  const width = aspect === '16:9' ? 1920 : 1080;
  const height = aspect === '16:9' ? 1080 : 1920;

  await ensureFonts();
  const config = await pickEncoderConfig(width, height);
  const audio = withSound ? await pickAudioConfig() : null;
  const { anchor, beats } = resolveMatchCutBeats(phrase, topic, anchorWord);
  const plan = buildPlan(beats, anchor, look !== 'auto' ? look : topic);
  const soundtrack = audio ? await renderMatchCutSoundtrack(beats) : null;
  resetRendererCache();

  // Frames are drawn by the same canvas renderer as the preview — no DOM screenshotting.
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height, frameRate: FPS },
    ...(audio ? { audio: { codec: audio.muxCodec, sampleRate: SOUND_RATE, numberOfChannels: 2 } } : {}),
    fastStart: 'in-memory',
  });

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
    error: (error) => {
      encoderError = error;
    },
  });
  encoder.configure(config);

  const audioEncoder = audio
    ? new AudioEncoder({
        output: (chunk, metadata) => muxer.addAudioChunk(chunk, metadata),
        error: (error) => {
          encoderError = error;
        },
      })
    : null;
  audioEncoder?.configure(audio!.config);

  try {
    for (let frame = 0; frame < DURATION_FRAMES; frame += 1) {
      if (encoderError) throw encoderError;
      renderMatchCutFrame(ctx, width, height, frame, plan, aspect);

      const videoFrame = new VideoFrame(canvas, {
        timestamp: Math.round((frame * 1_000_000) / FPS),
        duration: Math.round(1_000_000 / FPS),
      });
      encoder.encode(videoFrame, { keyFrame: frame % FPS === 0 });
      videoFrame.close();
      onProgress?.(Math.round(((frame + 1) / DURATION_FRAMES) * 100));

      // Back-pressure: don't let encode work pile up on slower (hosted, low-power) machines.
      while (encoder.encodeQueueSize > 4) await yieldToBrowser();
      if (frame % 6 === 0) await yieldToBrowser();
    }

    await encoder.flush();
    if (audioEncoder && soundtrack) await encodeSoundtrack(soundtrack, audioEncoder);
    if (encoderError) throw encoderError;
    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (encoder.state !== 'closed') encoder.close();
    if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    resetRendererCache();
  }
}
