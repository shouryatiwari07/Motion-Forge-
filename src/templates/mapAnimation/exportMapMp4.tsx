import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { preloadMapAssets, renderMapFrame } from './MapAnimation';
import { MAP_DURATION_FRAMES, MAP_FPS, MapStoryProps } from './types';

export async function exportMapAnimationMp4({
  personName = 'Your Name',
  personRole = 'Your role',
  personImage = '/asset/map-default-person.png',
  badgeColors,
  stateId = 'all-india',
  theme = 'blue',
  enableClouds = true,
  enableCameraZoom = true,
  enableTilt = true,
  aspect = '16:9',
  onProgress,
}: MapStoryProps & {
  onProgress?: (progress: number) => void;
}) {
  if (!('VideoEncoder' in window))
    throw new Error('MP4 export requires Chrome, Edge, or another browser with WebCodecs support.');

  const isLandscape = aspect === '16:9';
  const width = isLandscape ? 1920 : 1080;
  const height = isLandscape ? 1080 : 1920;

  await preloadMapAssets(personImage);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height },
    fastStart: 'in-memory',
  });

  const config: VideoEncoderConfig = {
    codec: 'avc1.4d0028',
    width,
    height,
    bitrate: 12_000_000,
    framerate: MAP_FPS,
    avc: { format: 'avc' },
  };

  const support = await VideoEncoder.isConfigSupported(config);
  if (!support.supported)
    throw new Error('H.264 MP4 encoding is unavailable at this resolution.');

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata),
    error: (error) => {
      encoderError = error;
    },
  });
  encoder.configure(config);

  try {
    for (let frame = 0; frame < MAP_DURATION_FRAMES; frame += 1) {
      renderMapFrame(ctx, width, height, frame, { personName, personRole, personImage, badgeColors, theme, enableCameraZoom, enableClouds });

      const videoFrame = new VideoFrame(canvas, {
        timestamp: Math.round((frame / MAP_FPS) * 1_000_000),
        duration: Math.round(1_000_000 / MAP_FPS),
      });

      encoder.encode(videoFrame, { keyFrame: frame % MAP_FPS === 0 });
      videoFrame.close();
      onProgress?.(Math.round(((frame + 1) / MAP_DURATION_FRAMES) * 100));

      if (frame % 10 === 0)
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }

    await encoder.flush();
    if (encoderError) throw encoderError;
    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    encoder.close();
  }
}
