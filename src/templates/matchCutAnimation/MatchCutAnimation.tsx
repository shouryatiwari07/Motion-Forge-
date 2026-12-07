import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MatchCutAnimationProps } from './types';
import { getDynamicBeats } from './topics';
import { buildPlan, renderMatchCutFrame, resetRendererCache } from './renderer';

const PRESET_TOPICS = ['cinema', 'cosmos', 'brain', 'history', 'vox'];

/** Single source of truth for the anchor + source lines (preview, export and soundtrack). */
export function resolveMatchCutBeats(phrase = '', topic = 'cinema', anchorWord = '') {
  const isTopicPreset = PRESET_TOPICS.includes(phrase.toLowerCase());
  let anchor = anchorWord.trim();
  if (!anchor) {
    if (!phrase || isTopicPreset) {
      anchor = topic === 'cosmos' ? 'event horizon' : topic === 'brain' ? 'rewires itself' : topic === 'history' ? 'true north' : 'match cut';
    } else {
      const words = phrase.trim().split(/\s+/);
      anchor = words.length <= 2 ? phrase.trim() : words.slice(-2).join(' ');
    }
  }
  const beats = getDynamicBeats(isTopicPreset ? phrase.toLowerCase() : topic, anchor, isTopicPreset ? '' : phrase);
  return { anchor, beats };
}

export function resolveMatchCutPlan(phrase = '', topic = 'cinema', anchorWord = '', look = 'auto') {
  const { anchor, beats } = resolveMatchCutBeats(phrase, topic, anchorWord);
  return buildPlan(beats, anchor, look && look !== 'auto' ? look : topic);
}

/**
 * Rapid-fire typographic match cut (see renderer.ts): the paper and the highlighted anchor stay
 * locked while the snippet and typeface around it change on every cut.
 */
export function MatchCutAnimation({
  frame,
  phrase = '',
  topic = 'cinema',
  anchorWord = '',
  look = 'auto',
  aspect = '9:16',
  className = '',
  renderSize,
}: MatchCutAnimationProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landscape = aspect === '16:9';
  const [size, setSize] = useState(renderSize ?? { width: landscape ? 640 : 360, height: landscape ? 360 : 640 });
  const [fontsVersion, setFontsVersion] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || renderSize) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ width: r.width, height: r.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [renderSize]);

  // Redraw once web fonts arrive so no cut is cached in a fallback face.
  useEffect(() => {
    if (!('fonts' in document)) return;
    const bump = () => {
      resetRendererCache();
      setFontsVersion((v) => v + 1);
    };
    document.fonts.addEventListener('loadingdone', bump);
    void document.fonts.ready.then(bump);
    return () => document.fonts.removeEventListener('loadingdone', bump);
  }, []);

  const plan = useMemo(() => resolveMatchCutPlan(phrase, topic, anchorWord, look), [phrase, topic, anchorWord, look]);

  const dpr = renderSize ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.max(1, Math.round(size.width * dpr));
  const ph = Math.max(1, Math.round(size.height * dpr));

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    renderMatchCutFrame(ctx, pw, ph, frame, plan, aspect);
  }, [frame, plan, pw, ph, aspect, fontsVersion]);

  return (
    <div
      ref={containerRef}
      className={`match-cut-animation ${landscape ? 'is-landscape' : 'is-portrait'} ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: landscape ? '280px' : '480px',
        overflow: 'hidden',
        background: '#E7E6E2',
      }}
      data-frame={Math.floor(frame)}
      data-aspect={aspect}
    >
      <canvas ref={canvasRef} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
    </div>
  );
}
