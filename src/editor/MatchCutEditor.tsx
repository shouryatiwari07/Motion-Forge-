import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MatchCutAnimation, resolveMatchCutBeats } from '../templates/matchCutAnimation/MatchCutAnimation';
import { renderMatchCutSoundtrack } from '../templates/matchCutAnimation/soundtrack';
import { AppIcon } from '../ui/AppIcon';
import { exportMatchCutAnimationMp4 } from '../templates/matchCutAnimation/exportMp4';
import { MATCH_CUT_LOOKS, themeFor } from '../templates/matchCutAnimation/renderer';

/** Looks as paper swatches: each dot shows the paper with its marker colour. */
function LookSwatches({ value, topic, onChange }: { value: string; topic: string; onChange: (v: string) => void }) {
  const current = MATCH_CUT_LOOKS.find((l) => l.value === value) ?? MATCH_CUT_LOOKS[0];
  return (
    <div className="ed-looks">
      <div className="ed-looks-head">
        <span>Look</span>
        <strong>{current.label}</strong>
      </div>
      <div className="ed-looks-row" role="radiogroup" aria-label="Look">
        {MATCH_CUT_LOOKS.map((look) => {
          const t = themeFor(look.value === 'auto' ? topic : look.value);
          return (
            <button
              key={look.value}
              type="button"
              role="radio"
              aria-checked={look.value === value}
              aria-label={look.label}
              title={look.label}
              className={`ed-look ${look.value === value ? 'active' : ''} ${look.value === 'auto' ? 'auto' : ''}`}
              style={{ '--paper': t.paper, '--mark': t.highlight } as React.CSSProperties}
              onClick={() => onChange(look.value)}
            >
              <i />
            </button>
          );
        })}
      </div>
    </div>
  );
}
import { DURATION_FRAMES, FPS } from '../templates/matchCutAnimation/timeline';
import { Aspect, EditorShell, TransportEvent } from './EditorShell';
import { ChoiceField, InspectorSection, TextField, ToggleField } from './fields';

type Topic = 'cinema' | 'vox' | 'cosmos' | 'brain' | 'history';

const TOPICS: Array<{ value: Topic; label: string; anchor: string }> = [
  { value: 'cinema', label: 'Editorial', anchor: 'match cut' },
  { value: 'vox', label: 'Kinetic news', anchor: 'match cut' },
  { value: 'cosmos', label: 'Cosmos', anchor: 'event horizon' },
  { value: 'brain', label: 'Science', anchor: 'rewires itself' },
  { value: 'history', label: 'History', anchor: 'true north' },
];

type SavedMatchCut = { look?: string; phrase?: string; aspect?: Aspect; topic?: string; anchorWord?: string; isVoiced?: boolean; sfx?: boolean };

function readSaved(): SavedMatchCut {
  try {
    return JSON.parse(sessionStorage.getItem('motionforge-match-cut-render') || '{}') as SavedMatchCut;
  } catch {
    return {};
  }
}

export function MatchCutEditor({ onBack }: { onBack: () => void }) {
  const [saved] = useState(readSaved);
  const initialTopic = (TOPICS.find((t) => t.value === saved.topic)?.value ?? 'cinema') as Topic;
  const [topic, setTopic] = useState<Topic>(initialTopic);
  const [anchorWord, setAnchorWord] = useState(saved.anchorWord || TOPICS.find((t) => t.value === initialTopic)!.anchor);
  const [aspect, setAspect] = useState<Aspect>(saved.aspect === '9:16' ? '9:16' : '16:9');
  const [look, setLook] = useState<string>(saved.look || 'auto');
  const [voice, setVoice] = useState(saved.isVoiced === true);
  const [sfx, setSfx] = useState(saved.sfx !== false);
  const [soundLocked, setSoundLocked] = useState(true);
  const audioRef = useRef<HTMLAudioElement>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  // Where playback is: frame at a known wall-clock time, so audio can join mid-play.
  const clockRef = useRef<{ playing: boolean; frame: number; at: number }>({ playing: false, frame: 0, at: performance.now() });
  const sfxRef = useRef(sfx);
  sfxRef.current = sfx;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const phrase = topic;
  const beats = useMemo(() => resolveMatchCutBeats(phrase, topic, anchorWord).beats, [phrase, topic, anchorWord]);

  useEffect(() => {
    sessionStorage.setItem('motionforge-match-cut-render', JSON.stringify({ phrase, topic, anchorWord, aspect, isVoiced: voice, sfx, look }));
  }, [phrase, topic, anchorWord, aspect, voice, sfx, look]);

  const currentFrame = () => {
    const c = clockRef.current;
    if (!c.playing) return c.frame;
    return (c.frame + ((performance.now() - c.at) / 1000) * FPS) % DURATION_FRAMES;
  };

  const stopSound = () => {
    try {
      sourceRef.current?.stop();
    } catch {
      /* already stopped */
    }
    sourceRef.current = null;
    audioRef.current?.pause();
  };

  const startSound = () => {
    stopSound();
    if (!clockRef.current.playing) return;
    const frame = currentFrame();
    const ctx = ctxRef.current;
    if (sfxRef.current && ctx && ctx.state === 'running' && bufferRef.current) {
      const src = ctx.createBufferSource();
      src.buffer = bufferRef.current;
      src.connect(ctx.destination);
      // Start slightly ahead by the device's output latency so hits are heard on the cut frame.
      const latency = (ctx.outputLatency || 0) + ctx.baseLatency;
      src.start(0, Math.min(bufferRef.current.duration - 0.001, frame / FPS + latency));
      sourceRef.current = src;
    }
    const voiceEl = audioRef.current;
    if (voiceRef.current && voiceEl && frame / FPS < (voiceEl.duration || 0)) {
      voiceEl.currentTime = frame / FPS;
      voiceEl.play().catch(() => undefined);
    }
  };

  // Render the soundtrack from the current beat timings (same audio the MP4 gets).
  useEffect(() => {
    let cancelled = false;
    renderMatchCutSoundtrack(beats)
      .then((buffer) => {
        if (cancelled) return;
        bufferRef.current = buffer;
        startSound();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beats]);

  // Browsers only allow sound after a user gesture: unlock on the first click/key anywhere.
  useEffect(() => {
    const unlock = () => {
      if (!ctxRef.current) ctxRef.current = new AudioContext();
      ctxRef.current
        .resume()
        .then(() => {
          setSoundLocked(false);
          startSound();
        })
        .catch(() => undefined);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopSound();
      void ctxRef.current?.close();
      ctxRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    startSound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sfx, voice]);

  const onTransport = ({ type, frame }: TransportEvent) => {
    const playing = type === 'pause' ? false : type === 'seek' ? clockRef.current.playing : true;
    clockRef.current = { playing, frame, at: performance.now() };
    if (type === 'pause') stopSound();
    else startSound();
  };

  const chooseTopic = (next: Topic) => {
    const previousDefault = TOPICS.find((t) => t.value === topic)!.anchor;
    setTopic(next);
    // Only replace the highlight word if the user has not customised it.
    if (!anchorWord.trim() || anchorWord === previousDefault) setAnchorWord(TOPICS.find((t) => t.value === next)!.anchor);
  };

  return (
    <>
      <audio ref={audioRef} src="/sfx/extracted_tutorial_audio.wav" preload="auto" />
      <EditorShell
        templateName="Match Cut Typography"
        category="Typography · Editorial"
        aspect={aspect}
        onAspectChange={setAspect}
        durationFrames={DURATION_FRAMES}
        fps={FPS}
        fileName={`motionforge-match-cut-${aspect.replace(':', 'x')}.mp4`}
        onBack={onBack}
        stageBackground="#f4efe6"
        onTransport={onTransport}
        onExport={(onProgress) => exportMatchCutAnimationMp4({ phrase, topic, anchorWord, look, aspect, withSound: sfx, onProgress })}
        renderStage={(frame) => <MatchCutAnimation frame={frame} phrase={phrase} topic={topic} anchorWord={anchorWord} look={look} aspect={aspect} />}
        inspector={
          <>
            <InspectorSection title="Story">
              <ChoiceField label="Writing style" variant="chips" value={topic} options={TOPICS} onChange={chooseTopic} />
              <LookSwatches value={look} topic={topic} onChange={setLook} />
              <TextField
                label="Highlighted word"
                hint="The marker wipe lands on this word in every scene."
                value={anchorWord}
                maxLength={32}
                onChange={setAnchorWord}
                placeholder="match cut"
              />
            </InspectorSection>
            <InspectorSection title="Sound">
              {soundLocked && (sfx || voice) && (
                <p className="ed-sound-hint">
                  <AppIcon name="sound" size={18} /> Click anywhere to turn sound on
                </p>
              )}
              <ToggleField
                label="Audio"
                toggles={[
                  { label: 'Match-cut soundtrack', on: sfx, onChange: setSfx },
                  { label: 'Voice track', on: voice, onChange: setVoice },
                ]}
              />
              <p className="ed-sound-note">Each sound hit lands on a cut, as in the example edit. The sound is included in the MP4.</p>
            </InspectorSection>
          </>
        }
      />
    </>
  );
}
