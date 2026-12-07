import { useEffect, useRef, useState } from 'react';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { dimensions, drawMotionProject } from './renderer';
import type { MotionProject } from './types';

export function MotionAIRenderPage({ project, onBack }: { project: MotionProject; onBack: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const exportLockRef = useRef(false);
  const preview = dimensions(project.aspectRatio, 540);

  useEffect(() => {
    const canvas = canvasRef.current; const context = canvas?.getContext('2d'); if (!canvas || !context) return;
    const started = performance.now(); let requestId = 0;
    const tick = (now: number) => { drawMotionProject(context, project, Math.floor((now - started) / 1000 * project.fps) % Math.round(project.duration * project.fps)); requestId = requestAnimationFrame(tick); };
    requestId = requestAnimationFrame(tick); return () => cancelAnimationFrame(requestId);
  }, [project]);
  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);

  const download = async () => {
    if (isExporting || exportLockRef.current) return;
    if (!('VideoEncoder' in window)) { setError('MP4 export needs a current Chromium-based browser with WebCodecs enabled.'); return; }
    exportLockRef.current = true; setIsExporting(true); setProgress(0); setError('');
    try {
      const output = dimensions(project.aspectRatio, 1080); const canvas = document.createElement('canvas'); canvas.width = output.width; canvas.height = output.height;
      const context = canvas.getContext('2d'); if (!context) throw new Error('Canvas rendering is unavailable.');
      const target = new ArrayBufferTarget(); const muxer = new Muxer({ target, video: { codec: 'avc', width: output.width, height: output.height }, fastStart: 'in-memory' });
      let encoderError: Error | null = null;
      const encoder = new VideoEncoder({ output: (chunk, metadata) => muxer.addVideoChunk(chunk, metadata), error: (failure) => { encoderError = failure; } });
      encoder.configure({ codec: 'avc1.4d0028', width: output.width, height: output.height, bitrate: 10_000_000, framerate: project.fps, avc: { format: 'avc' } });
      const totalFrames = Math.round(project.duration * project.fps);
      for (let frame = 0; frame < totalFrames; frame += 1) {
        drawMotionProject(context, project, frame);
        const encoded = new VideoFrame(canvas, { timestamp: Math.round(frame / project.fps * 1_000_000), duration: Math.round(1_000_000 / project.fps) });
        encoder.encode(encoded, { keyFrame: frame % project.fps === 0 }); encoded.close(); setProgress(Math.round((frame + 1) / totalFrames * 100));
        if (frame % 8 === 0) await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
      await encoder.flush(); encoder.close(); if (encoderError) throw encoderError; muxer.finalize();
      const url = URL.createObjectURL(new Blob([target.buffer], { type: 'video/mp4' })); setVideoUrl((old) => { if (old) URL.revokeObjectURL(old); return url; });
      const link = document.createElement('a'); link.href = url; link.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'motionforge-ai'}.mp4`; link.click();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'MP4 rendering failed.'); }
    finally { exportLockRef.current = false; setIsExporting(false); }
  };

  return <section className="page-width render-result-page"><div className="render-result-header"><div><p className="kicker">MotionForge AI / final render</p><h1>{project.title}</h1><p>{project.aspectRatio} · {project.fps} FPS · {project.duration} seconds · {project.scenes.length} scenes</p></div><div className="render-result-actions"><button className="light-button" onClick={onBack}>Back to MotionForge AI</button><button className="dark-button" disabled={isExporting} onClick={download}>{isExporting ? `Rendering MP4 ${progress}%` : 'Download MP4 ↓'}</button></div></div><div className="render-result-stage"><canvas ref={canvasRef} width={preview.width} height={preview.height} /></div>{isExporting && <div className="mp4-progress"><i style={{ width: `${progress}%` }} /><span>Encoding {progress}%</span></div>}{error && <p className="form-error">{error}</p>}{videoUrl && <div className="rendered-video-card"><span>Rendered MP4 preview</span><video src={videoUrl} controls playsInline /></div>}</section>;
}
