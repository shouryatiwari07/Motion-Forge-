import { memo, useEffect, useRef, useState } from 'react';
import { MatchCutAnimation } from './matchCutAnimation/MatchCutAnimation';
import { DURATION_FRAMES, FPS, audioClockFrame } from './matchCutAnimation/timeline';
import { MapAnimation } from './mapAnimation/MapAnimation';
import { MAP_DURATION_FRAMES, MAP_FPS } from './mapAnimation/types';
import { findTemplate, Template } from './templates';
import { drawMotionFrame } from './PromptMotionStudio';

type TemplatePreviewProps = {
  templateId: string;
  phrase?: string;
  autoplay?: boolean;
  loop?: boolean;
};

// The whole 5s clip loops, matching the soundtrack loop exactly.
const PREVIEW_START_FRAME = 0;
const PREVIEW_END_FRAME = DURATION_FRAMES - 1;
const PREVIEW_DURATION = PREVIEW_END_FRAME - PREVIEW_START_FRAME + 1;
const REDUCED_MOTION_FRAME = DURATION_FRAMES - 30; // hero line, highlighted
const CANVAS_FRAMES = 210;

export const TemplatePreview = memo(function TemplatePreview({ templateId, phrase = '', autoplay = true, loop = true }: TemplatePreviewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const frameRef = useRef(PREVIEW_START_FRAME);
  const [frame, setFrame] = useState(PREVIEW_START_FRAME);
  const [mapFrame, setMapFrame] = useState(0);
  const [canvasFrame, setCanvasFrame] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isVoiced, setIsVoiced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => {
      setReduceMotion(media.matches);
      if (media.matches) {
        frameRef.current = REDUCED_MOTION_FRAME;
        setFrame(REDUCED_MOTION_FRAME);
        setMapFrame(60);
        setCanvasFrame(150);
      }
    };
    updatePreference();
    media.addEventListener('change', updatePreference);
    return () => media.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.15, rootMargin: '0px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!autoplay || !isVisible || reduceMotion) return;
    const initialFrame = frameRef.current;
    let startedAt = performance.now() - initialFrame / FPS * 1000;
    let requestId = 0;
    let lastFrame = initialFrame;
    const tick = (now: number) => {
      const heard = templateId === 'match-cut-animation' && isVoiced ? audioClockFrame(audioRef.current) : null;
      if (heard !== null) startedAt = now - heard / FPS * 1000;
      const elapsedFrame = heard ?? Math.floor((now - startedAt) / 1000 * FPS);
      const nextFrame = loop
        ? PREVIEW_START_FRAME + ((elapsedFrame - PREVIEW_START_FRAME) % PREVIEW_DURATION + PREVIEW_DURATION) % PREVIEW_DURATION
        : Math.min(elapsedFrame, PREVIEW_END_FRAME);
      if (templateId !== 'match-cut-animation') {
        const elapsed = (now - startedAt) / 1000;
        if (templateId === 'map-reveal-animation') setMapFrame(Math.floor(elapsed * MAP_FPS) % MAP_DURATION_FRAMES);
        else setCanvasFrame((elapsed * 30) % CANVAS_FRAMES); // sub-frame time = 60Hz-smooth motion
        requestId = window.requestAnimationFrame(tick);
        return;
      }
      if (nextFrame !== lastFrame) {
        lastFrame = nextFrame;
        frameRef.current = nextFrame;
        setFrame(nextFrame);
      }
      if (loop || nextFrame < DURATION_FRAMES - 1) requestId = window.requestAnimationFrame(tick);
    };
    requestId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(requestId);
  }, [autoplay, isVisible, loop, reduceMotion, isVoiced, templateId]);

  // Clean audio voice control (only on state / visibility changes, never per frame)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isVoiced && isVisible && !reduceMotion) {
      audio.currentTime = frameRef.current / FPS;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [isVoiced, isVisible, reduceMotion]);

  const template = findTemplate(templateId);
  if (!template) return null;

  const toggleVoice = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsVoiced((prev) => !prev);
  };

  return (
    <div ref={rootRef} className="template-live-preview" aria-label={`Animated ${template.name} preview`}>
      {templateId === 'match-cut-animation' && (
        <audio
          ref={audioRef}
          src="/sfx/match_cut_reference.wav"
          preload="auto"
          loop
        />
      )}

      {templateId === 'match-cut-animation' ? (
        <MatchCutAnimation frame={frame} phrase={phrase} aspect="16:9" className="template-live-composition" />
      ) : templateId === 'map-reveal-animation' ? (
        <MapAnimation
          frame={mapFrame}
          personName="Your Name"
          personRole="Your role"
          personImage="/asset/map-default-person.png"
          stateId="madhya-pradesh"
          theme="blue"
          aspect="16:9"
          className="template-live-composition"
          style={{ position: 'absolute', inset: 0 }}
        />
      ) : (
        <CanvasCardPreview frame={canvasFrame} phrase={template.sampleText ?? template.name} template={template} />
      )}

      {/* Visible Voice Effect Badge / Control on Template Card */}
      {templateId === 'match-cut-animation' && (
        <button
          type="button"
          onClick={toggleVoice}
          className={`template-voice-toggle ${isVoiced ? 'on' : ''}`}
          aria-pressed={isVoiced}
          aria-label={isVoiced ? 'Mute template voice effect' : 'Unmute template voice effect'}
        >
          {isVoiced ? 'Voice on' : 'Voice off'}
        </button>
      )}

      <span className="template-preview-label">{template.category}</span>
    </div>
  );
});

const CanvasCardPreview = memo(function CanvasCardPreview({ frame, phrase, template }: { frame: number; phrase: string; template: Template }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 640, height: 360 });
  // Match the canvas to its on-screen size (and pixel density) so cards stay crisp.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const update = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (r.width > 0) setSize({ width: Math.round(r.width * dpr), height: Math.round((r.width * dpr * 9) / 16) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas && context) drawMotionFrame(context, canvas.width, canvas.height, frame, phrase, template, null);
  }, [frame, phrase, template, size]);
  return <canvas ref={canvasRef} className="template-canvas-preview" width={size.width} height={size.height} aria-hidden="true" />;
});

