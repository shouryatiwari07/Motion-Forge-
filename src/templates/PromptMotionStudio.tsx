import { useEffect, useMemo, useRef, useState } from 'react';
import type { Template } from './templates';
import { canvasRenderers } from './canvasTemplates';

type Aspect = '9:16' | '16:9';
type ReferenceAsset = { name: string; type: 'image' | 'video'; url: string };

const FPS = 30;
const DURATION = 7;

function motionDirection(prompt: string, template: Template) {
  const text = prompt.toLowerCase();
  const pace = /fast|rapid|energetic|punch|dynamic/.test(text) ? 'fast, punchy cuts' : /slow|soft|calm|gentle/.test(text) ? 'slow, floating movement' : 'balanced cinematic pacing';
  const movement = /zoom|push|close/.test(text) ? 'camera pushes and scale transitions' : /pan|slide|travel|route/.test(text) ? 'lateral camera pans' : 'layered drift and reframing';
  return `${template.name}: ${pace}, ${movement}, bold title staging, and a clean seven-second finish.`;
}

function cover(context: CanvasRenderingContext2D, source: CanvasImageSource, sourceWidth: number, sourceHeight: number, width: number, height: number, zoom: number, panX: number) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight) * zoom;
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  context.drawImage(source, (width - drawWidth) / 2 + panX, (height - drawHeight) / 2, drawWidth, drawHeight);
}

export function drawMotionFrame(context: CanvasRenderingContext2D, width: number, height: number, frame: number, prompt: string, template: Template, reference: HTMLImageElement | HTMLVideoElement | null) {
  const progress = frame / (FPS * DURATION - 1);
  const custom = canvasRenderers[template.id];
  if (custom) {
    context.save();
    context.clearRect(0, 0, width, height);
    custom(context, width, height, Math.min(1, Math.max(0, progress)), frame, (prompt.trim() || template.sampleText || template.name).slice(0, template.fields ? 400 : 140), template, reference);
    context.restore();
    return;
  }
  const pulse = Math.sin(progress * Math.PI * 2);
  const fast = /fast|rapid|energetic|punch|dynamic/i.test(prompt);
  const movement = fast ? 1.45 : .82;
  context.clearRect(0, 0, width, height);
  const gradient = context.createRadialGradient(width * (.4 + pulse * .06), height * .35, 0, width / 2, height / 2, Math.max(width, height));
  gradient.addColorStop(0, template.accent);
  gradient.addColorStop(.55, '#17232b');
  gradient.addColorStop(1, '#070a0e');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  if (reference) {
    const sourceWidth = reference instanceof HTMLVideoElement ? reference.videoWidth : reference.naturalWidth;
    const sourceHeight = reference instanceof HTMLVideoElement ? reference.videoHeight : reference.naturalHeight;
    if (sourceWidth && sourceHeight) {
      context.save();
      context.globalAlpha = .58;
      cover(context, reference, sourceWidth, sourceHeight, width, height, 1 + progress * .12 * movement, Math.sin(progress * Math.PI * 2) * width * .025 * movement);
      context.restore();
      context.fillStyle = 'rgba(4,8,12,.38)';
      context.fillRect(0, 0, width, height);
    }
  }

  context.save();
  context.strokeStyle = template.accent;
  context.fillStyle = template.accent;
  context.lineWidth = Math.max(2, width * .006);
  context.globalAlpha = .82;
  const cx = width * .5;
  const cy = height * .42;
  if (template.id === 'map-reveal-animation' || template.id === 'map-zoom' || template.id === 'travel-route' || template.id === 'map-person') {
    const zoom = 1 + progress * 0.95;
    context.translate(cx, cy);
    context.scale(zoom, zoom);
    context.translate(-cx, -cy);

    // Glowing 2.5D Geo Landmass Contour
    context.strokeStyle = template.accent;
    context.fillStyle = 'rgba(0, 229, 255, 0.12)';
    context.lineWidth = Math.max(3, width * .008);
    context.shadowColor = template.accent;
    context.shadowBlur = 15;

    // Stylized Central Map Polygon
    context.beginPath();
    context.moveTo(cx - width * 0.22, cy - height * 0.18);
    context.lineTo(cx + width * 0.18, cy - height * 0.22);
    context.lineTo(cx + width * 0.28, cy + height * 0.05);
    context.lineTo(cx + width * 0.08, cy + height * 0.26);
    context.lineTo(cx - width * 0.16, cy + height * 0.22);
    context.lineTo(cx - width * 0.26, cy + height * 0.02);
    context.closePath();
    context.fill();
    context.stroke();

    // Elevated Glowing State Core
    context.fillStyle = 'rgba(0, 229, 255, 0.85)';
    context.shadowBlur = 25;
    context.beginPath();
    context.arc(cx, cy, width * 0.055, 0, Math.PI * 2);
    context.fill();

    // Character Reveal Pop-Out
    if (progress > 0.28) {
      const popProgress = Math.min(1, (progress - 0.28) / 0.25);
      const popScale = 1 - (1 - popProgress) ** 3;
      context.save();
      context.translate(cx, cy - height * 0.08);
      context.scale(popScale, popScale);

      // Character Silhouette Badge
      context.fillStyle = '#FFFFFF';
      context.shadowColor = '#FFFFFF';
      context.shadowBlur = 20;
      context.beginPath();
      context.arc(0, -height * 0.04, width * 0.05, 0, Math.PI * 2);
      context.fill();

      // Two-Tier Golden Name Pill
      context.fillStyle = '#FFD700';
      context.shadowColor = 'rgba(0,0,0,0.8)';
      context.shadowBlur = 10;
      const pillW = width * 0.32;
      const pillH = height * 0.048;
      context.fillRect(-pillW / 2, height * 0.02, pillW, pillH);
      context.fillStyle = '#000000';
      context.font = `900 ${Math.round(width * 0.024)}px Arial`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('ALEX RIVERA', 0, height * 0.044);

      // Designation Pill
      context.fillStyle = '#064E3B';
      context.fillRect(-pillW * 0.42, height * 0.074, pillW * 0.84, pillH * 0.75);
      context.fillStyle = '#FFFFFF';
      context.font = `700 ${Math.round(width * 0.017)}px Arial`;
      context.fillText('REGIONAL DIRECTOR', 0, height * 0.093);

      context.restore();
    }
  } else if (template.id === 'product-reveal' || template.id === 'product-spin') {
    context.translate(cx, cy); context.rotate(progress * Math.PI * 2);
    const size = width * .2; context.fillStyle = 'rgba(255,255,255,.12)'; context.fillRect(-size / 2, -size / 2, size, size);
    context.strokeRect(-size / 2, -size / 2, size, size); context.beginPath(); context.moveTo(-size / 2, -size / 2); context.lineTo(0, -size * .78); context.lineTo(size / 2, -size / 2); context.stroke();
  } else if (template.id === 'graph-morph') {
    const bars = [0.34, .62, .48, .82, .7];
    bars.forEach((value, index) => { const h = height * value * (.35 + progress * .65) * .34; context.fillRect(width * (.15 + index * .15), height * .64 - h, width * .09, h); });
    context.beginPath(); bars.forEach((value, index) => { const x = width * (.195 + index * .15); const y = height * (.57 - value * .24); index ? context.lineTo(x, y) : context.moveTo(x, y); }); context.stroke();
  } else if (template.id === 'logo-reveal') {
    context.translate(cx, cy); context.rotate(pulse * .12); context.scale(.7 + progress * .5, .7 + progress * .5);
    context.beginPath(); context.moveTo(-width * .14, -width * .1); context.lineTo(0, width * .08); context.lineTo(width * .14, -width * .1); context.lineTo(width * .14, width * .13); context.lineTo(0, width * .25); context.lineTo(-width * .14, width * .13); context.closePath(); context.stroke();
  } else if (template.id === 'image-transition') {
    const split = width * (.2 + progress * .6); context.fillStyle = 'rgba(255,255,255,.12)'; context.fillRect(0, 0, split, height); context.fillStyle = template.accent; context.globalAlpha = .25; context.fillRect(split, 0, width - split, height);
    context.globalAlpha = .8; context.fillStyle = '#fff'; context.fillRect(split - width * .012, 0, width * .024, height);
  } else if (template.id === 'kinetic-typography') {
    context.font = `900 ${Math.round(width * .19)}px Arial`; context.textAlign = 'center'; context.globalAlpha = .2; context.fillText('TYPE', cx + pulse * width * .12, cy); context.fillText('MOVE', cx - pulse * width * .14, cy + height * .17);
  }
  context.restore();

  const phrase = (prompt.trim() || template.name).slice(0, 54).toUpperCase();
  const phase = progress < .34 ? 0 : progress < .68 ? 1 : 2;
  const local = (progress * 3) % 1;
  const eased = 1 - (1 - Math.min(1, local * 1.4)) ** 3;
  context.save();
  context.translate(width / 2 + (phase === 1 ? -width * .1 : phase === 2 ? width * .07 : 0), height * (phase === 0 ? .46 : phase === 1 ? .54 : .48));
  context.scale(.72 + eased * .28, .72 + eased * .28);
  context.rotate((1 - eased) * (phase % 2 ? -.08 : .08));
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `900 ${Math.round(width * (phrase.length > 30 ? .07 : .1))}px Arial`;
  const measured = Math.min(width * .86, context.measureText(phrase).width + width * .07);
  context.fillStyle = template.accent;
  context.fillRect(-measured / 2, -width * .07, measured * Math.min(1, local * 2.6), width * .14);
  context.fillStyle = '#f7f5ee';
  context.fillText(phrase, 0, 0, width * .84);
  context.restore();
  context.fillStyle = 'rgba(255,255,255,.68)';
  context.font = `600 ${Math.round(width * .022)}px Arial`;
  context.fillText(`${template.category.toUpperCase()} / MOTIONFORGE`, width * .05, height * .94);
}

export function PromptMotionStudio({ template, prompt, setPrompt }: { template: Template; prompt: string; setPrompt: (value: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const renderNavigationRef = useRef(false);
  const uploadSignatureRef = useRef('');
  const [aspect, setAspect] = useState<Aspect>('16:9');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [reference, setReference] = useState<ReferenceAsset | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const direction = useMemo(() => motionDirection(prompt, template), [prompt, template]);

  useEffect(() => {
    if (!reference) { mediaRef.current = null; return; }
    const media = reference.type === 'video' ? document.createElement('video') : new Image();
    media.src = reference.url;
    if (media instanceof HTMLVideoElement) { media.muted = true; media.loop = true; media.playsInline = true; media.play().catch(() => undefined); }
    mediaRef.current = media;
    return () => { if (media instanceof HTMLVideoElement) media.pause(); };
  }, [reference]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    let requestId = 0;
    const startedAt = performance.now();
    const draw = (now: number) => {
      const frame = isPlaying ? Math.floor((now - startedAt) / 1000 * FPS) % (FPS * DURATION) : 0;
      drawMotionFrame(context, canvas.width, canvas.height, frame, prompt, template, mediaRef.current);
      requestId = window.requestAnimationFrame(draw);
    };
    requestId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(requestId);
  }, [aspect, isPlaying, prompt, template, reference]);

  const chooseReference = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const signature = `${file.name}:${file.size}:${file.lastModified}`;
    if (uploadSignatureRef.current === signature) return;
    uploadSignatureRef.current = signature;
    window.setTimeout(() => { if (uploadSignatureRef.current === signature) uploadSignatureRef.current = ''; }, 1200);
    if (reference) URL.revokeObjectURL(reference.url);
    setReference({ name: file.name, type: file.type.startsWith('video/') ? 'video' : 'image', url: URL.createObjectURL(file) });
  };

  const openRenderPage = () => {
    if (renderNavigationRef.current) return;
    renderNavigationRef.current = true;
    window.sessionStorage.removeItem('motionforge-match-cut-render');
    window.sessionStorage.setItem('motionforge-prompt-render', JSON.stringify({ templateId: template.id, prompt, aspect, reference }));
    window.history.pushState({}, '', `/render/${template.id}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.setTimeout(() => { renderNavigationRef.current = false; }, 800);
  };
  const width = aspect === '16:9' ? 960 : 540;
  const height = aspect === '16:9' ? 540 : 960;
  return <section className="page-width prompt-motion-studio">
    <div className="studio-mode-bar"><div><p className="kicker">Studio / {template.name}</p><h1>Direct motion with a prompt.</h1></div><div className="segmented mode-switch"><button className={mode === 'edit' ? 'active' : ''} onClick={() => setMode('edit')}>Edit</button><button className={mode === 'preview' ? 'active' : ''} onClick={() => setMode('preview')}>Preview</button></div></div>
    <div className={`prompt-studio-layout ${mode === 'preview' ? 'is-preview' : ''}`}>
      {mode === 'edit' && <aside className="prompt-studio-controls">{template.sampleText ? <label>On-screen text<textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={4} placeholder={template.sampleText} />{template.textHint && <small className="studio-text-hint">{template.textHint}</small>}</label> : <><label>Describe the motion<textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={6} placeholder="Fast product reveal with a camera push and bold title" /></label><div className="studio-response"><span>MotionForge direction</span><p>{direction}</p></div></>}<label className="reference-upload">Reference image or video<input type="file" accept="image/*,video/*" onChange={chooseReference} /><strong>{reference ? reference.name : 'Choose reference media'}</strong><small>PNG, JPG, WebP, MP4, or WebM</small></label><div className="format-control"><span>Frame format</span><div className="segmented"><button className={aspect === '16:9' ? 'active' : ''} onClick={() => setAspect('16:9')}>16:9</button><button className={aspect === '9:16' ? 'active' : ''} onClick={() => setAspect('9:16')}>9:16</button></div></div><button className="dark-button full" onClick={openRenderPage}>Render →</button></aside>}
      <div className="prompt-preview-panel"><div className="preview-top"><span>Live preview / {aspect}</span><button onClick={() => setIsPlaying((playing) => !playing)}>{isPlaying ? 'Pause' : 'Play'}</button></div><div className="prompt-canvas-wrap"><canvas ref={canvasRef} width={width} height={height} /></div></div>
    </div>
  </section>;
}
