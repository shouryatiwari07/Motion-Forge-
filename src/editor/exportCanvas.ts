import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

/**
 * Encodes `frames` frames drawn by `draw` into an H.264 MP4 (WebCodecs + mp4-muxer).
 * `beforeFrame` lets callers sync media (e.g. seek a reference video) before each draw.
 */
export async function exportCanvasMp4({
  width,
  height,
  frames,
  fps = 30,
  draw,
  beforeFrame,
  onProgress,
}: {
  width: number;
  height: number;
  frames: number;
  fps?: number;
  draw: (context: CanvasRenderingContext2D, frame: number) => void;
  beforeFrame?: (frame: number) => Promise<void>;
  onProgress?: (percent: number) => void;
}): Promise<Blob> {
  if (!('VideoEncoder' in window)) throw new Error("This browser can't encode MP4 yet. Use a recent Chrome or Edge.");
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas rendering is unavailable.');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width, height }, fastStart: 'in-memory' });
  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
    error: (failure) => {
      encoderError = failure;
    },
  });
  encoder.configure({ codec: 'avc1.4d0028', width, height, bitrate: 10_000_000, framerate: fps, avc: { format: 'avc' } });

  try {
    for (let frame = 0; frame < frames; frame += 1) {
      if (encoderError) throw encoderError;
      await beforeFrame?.(frame);
      draw(context, frame);
      const videoFrame = new VideoFrame(canvas, {
        timestamp: Math.round((frame / fps) * 1_000_000),
        duration: Math.round(1_000_000 / fps),
      });
      encoder.encode(videoFrame, { keyFrame: frame % fps === 0 });
      videoFrame.close();
      onProgress?.(Math.round(((frame + 1) / frames) * 100));
      if (frame % 8 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    await encoder.flush();
    if (encoderError) throw encoderError;
    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

/** Seek a video and wait (bounded) until the frame is decoded. */
export function seekVideo(video: HTMLVideoElement, seconds: number) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener('seeked', done);
      resolve();
    };
    const timer = setTimeout(done, 500);
    video.addEventListener('seeked', done);
    video.currentTime = seconds;
  });
}
