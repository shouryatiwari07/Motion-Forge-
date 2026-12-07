import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppIcon } from '../ui/AppIcon';

export type Aspect = '16:9' | '9:16';
export type TransportEvent = { type: 'play' | 'pause' | 'seek' | 'loop'; frame: number };
export type TimelineMarker = { frame: number; label: string };

type EditorShellProps = {
  templateName: string;
  category?: string;
  aspect: Aspect;
  onAspectChange: (aspect: Aspect) => void;
  durationFrames: number;
  fps?: number;
  /** Receives a fractional frame while playing for smooth high-refresh previews. */
  renderStage: (frame: number) => ReactNode;
  inspector: ReactNode;
  /** Resolve to the encoded MP4. Throw an Error with a user-facing message on failure. */
  onExport: (onProgress: (percent: number) => void) => Promise<Blob>;
  fileName: string;
  onBack: () => void;
  markers?: TimelineMarker[];
  onTransport?: (event: TransportEvent) => void;
  stageBackground?: string;
};

const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

const formatTime = (frame: number, fps: number) => {
  const seconds = frame / fps;
  const whole = Math.floor(seconds);
  const hundredths = Math.floor((seconds - whole) * 100);
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
};

export function EditorShell({
  templateName,
  category,
  aspect,
  onAspectChange,
  durationFrames,
  fps = 30,
  renderStage,
  inspector,
  onExport,
  fileName,
  onBack,
  markers = [],
  onTransport,
  stageBackground = '#0b0c0b',
}: EditorShellProps) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ url: string; name: string } | null>(null);
  const frameRef = useRef(0);
  const baseRef = useRef(0);
  const exportLockRef = useRef(false);
  const transportRef = useRef(onTransport);
  transportRef.current = onTransport;
  const lastFrame = durationFrames - 1;

  // Playback: one rAF loop per play session. Seeking moves the time base instead of
  // restarting the loop, so the preview never stutters.
  useEffect(() => {
    if (!playing || exporting) return;
    baseRef.current = performance.now() - (frameRef.current / fps) * 1000;
    // Every play session (incl. autoplay on mount and resume after export) announces itself,
    // so audio can lock to the exact starting frame.
    transportRef.current?.({ type: 'play', frame: frameRef.current });
    let id = 0;
    const tick = (now: number) => {
      let next = Math.max(0, ((now - baseRef.current) / 1000) * fps);
      if (next >= durationFrames) {
        next %= durationFrames;
        baseRef.current = now - (next / fps) * 1000;
        transportRef.current?.({ type: 'loop', frame: next });
      }
      frameRef.current = next;
      setFrame(next);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, exporting, durationFrames, fps]);

  const seek = useCallback(
    (value: number) => {
      const next = Math.max(0, Math.min(lastFrame, value));
      frameRef.current = next;
      baseRef.current = performance.now() - (next / fps) * 1000;
      setFrame(next);
      transportRef.current?.({ type: 'seek', frame: next });
    },
    [fps, lastFrame],
  );

  const togglePlay = useCallback(() => {
    setPlaying((was) => {
      const now = !was;
      if (!now) transportRef.current?.({ type: 'pause', frame: frameRef.current });
      return now;
    });
  }, []);

  const pause = useCallback(() => {
    setPlaying((was) => {
      if (was) transportRef.current?.({ type: 'pause', frame: frameRef.current });
      return false;
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      const step = event.shiftKey ? 10 : 1;
      if (event.code === 'Space') {
        if ((event.target as HTMLElement)?.tagName === 'BUTTON') return;
        event.preventDefault();
        togglePlay();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        pause();
        seek(Math.round(frameRef.current) - step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        pause();
        seek(Math.round(frameRef.current) + step);
      } else if (event.key === 'Home') {
        event.preventDefault();
        seek(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        pause();
        seek(lastFrame);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lastFrame, pause, seek, togglePlay]);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const runExport = async () => {
    if (exportLockRef.current) return;
    if (!('VideoEncoder' in window)) {
      setError("This browser can't encode MP4 yet. Use a recent Chrome or Edge to export.");
      return;
    }
    exportLockRef.current = true;
    setExporting(true);
    setProgress(0);
    setError('');
    transportRef.current?.({ type: 'pause', frame: frameRef.current });
    try {
      const blob = await onExport(setProgress);
      const url = URL.createObjectURL(blob);
      setResult({ url, name: fileName });
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'MP4 export failed.');
    } finally {
      exportLockRef.current = false;
      setExporting(false);
    }
  };

  const shownFrame = Math.min(lastFrame, Math.floor(frame));
  const seconds = Math.floor(durationFrames / fps);

  return (
    <section className="ed-shell" aria-label={`${templateName} editor`}>
      <header className="ed-topbar">
        <button type="button" className="ed-back" onClick={onBack} aria-label="Back to templates">
          <AppIcon name="back" size={30} />
        </button>
        <div className="ed-title">
          <small>{category ?? 'Template'}</small>
          <strong>{templateName}</strong>
        </div>
        <div className="ed-aspect" role="group" aria-label="Frame format">
          {(['16:9', '9:16'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={aspect === value ? 'active' : ''}
              aria-pressed={aspect === value}
              disabled={exporting}
              onClick={() => onAspectChange(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <button type="button" className="hf-btn ed-export" onClick={runExport} disabled={exporting}>
          <AppIcon name="download" size={20} />
          {exporting ? `Exporting ${progress}%` : 'Export MP4'}
        </button>
      </header>
      {exporting && (
        <div className="ed-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progress}%` }} />
        </div>
      )}

      <div className="ed-body">
        <aside className="ed-inspector">{inspector}</aside>

        <div className="ed-workspace">
          <div className="ed-canvas">
            <div
              className={`ed-stage ${aspect === '16:9' ? 'is-landscape' : 'is-portrait'}`}
              style={{ background: stageBackground }}
              onClick={togglePlay}
            >
              {renderStage(exporting ? frameRef.current : frame)}
              {!playing && !exporting && (
                <span className="ed-paused" aria-hidden>
                  <AppIcon name="play" size={64} />
                </span>
              )}
            </div>
          </div>

          <div className="ed-timeline">
            <button type="button" className="ed-play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
              <AppIcon name={playing ? 'pause' : 'play'} size={40} />
            </button>
            <span className="ed-time">
              {formatTime(frame, fps)} <em>/ {formatTime(durationFrames, fps)}</em>
            </span>
            <div className="ed-track">
              <div className="ed-ticks" aria-hidden>
                {Array.from({ length: seconds + 1 }, (_, s) => (
                  <i key={s} style={{ left: `${((s * fps) / lastFrame) * 100}%` }}>
                    <b>{s}s</b>
                  </i>
                ))}
                {markers.map((marker) => (
                  <span key={marker.label} className="ed-marker" style={{ left: `${(marker.frame / lastFrame) * 100}%` }}>
                    {marker.label}
                  </span>
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={lastFrame}
                step={1}
                value={shownFrame}
                aria-label="Timeline"
                onPointerDown={pause}
                onChange={(event) => seek(Number(event.target.value))}
                style={{ ['--p' as string]: `${(frame / lastFrame) * 100}%` }}
              />
            </div>
            <span className="ed-frame">
              F{String(shownFrame).padStart(3, '0')}
            </span>
          </div>
          <p className="ed-keys">
            <kbd>Space</kbd> play · <kbd>←</kbd>
            <kbd>→</kbd> frame · <kbd>Shift</kbd> ×10
          </p>

          {error && <p className="form-error ed-error">{error}</p>}
          {result && !exporting && (
            <div className="ed-result">
              <video src={result.url} controls playsInline />
              <div>
                <strong>
                  <AppIcon name="check" size={18} /> Export ready
                </strong>
                <span>{result.name}</span>
                <a className="hf-btn ghost" href={result.url} download={result.name}>
                  Download again
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
