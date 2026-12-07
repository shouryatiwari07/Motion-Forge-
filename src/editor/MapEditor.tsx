import { useEffect, useState } from 'react';
import { MapAnimation } from '../templates/mapAnimation/MapAnimation';
import { DEFAULT_CUTOUT, prepareCutout, releaseCutout } from '../templates/mapAnimation/cutout';
import { exportMapAnimationMp4 } from '../templates/mapAnimation/exportMapMp4';
import {
  INDIAN_STATE_OPTIONS,
  MAP_DURATION_FRAMES,
  MAP_FPS,
  MAP_REVEAL_FRAME,
  MAP_THEMES,
  MapColorTheme,
} from '../templates/mapAnimation/types';
import type { BadgeColors } from '../templates/mapAnimation/components/PersonBadge';
import { Aspect, EditorShell } from './EditorShell';
import { ChoiceField, InspectorSection, MediaField, SelectField, TextField, ToggleField } from './fields';

type SavedMap = {
  personName?: string;
  personRole?: string;
  personImage?: string;
  stateId?: string;
  theme?: MapColorTheme;
  aspect?: Aspect;
  enableClouds?: boolean;
  enableCameraZoom?: boolean;
  enableTilt?: boolean;
  badgeColors?: BadgeColors;
};


function readSaved(): SavedMap {
  try {
    return JSON.parse(sessionStorage.getItem('motionforge-map-render') || '{}') as SavedMap;
  } catch {
    return {};
  }
}

export function MapEditor({ onBack }: { onBack: () => void }) {
  const [saved] = useState(readSaved);
  const [personName, setPersonName] = useState(saved.personName && saved.personName !== 'Alex Rivera' ? saved.personName : 'Your Name');
  const [personRole, setPersonRole] = useState(saved.personRole !== undefined && saved.personRole !== 'Regional Director' ? saved.personRole : 'Your role');
  // Blob URLs do not survive a reload; fall back to the default cutout.
  const [personImage, setPersonImage] = useState(
    saved.personImage && !saved.personImage.startsWith('blob:') && !saved.personImage.includes('bust-leader') ? saved.personImage : DEFAULT_CUTOUT,
  );
  const [cutoutNote, setCutoutNote] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [stateId] = useState('all-india');
  const [theme, setTheme] = useState<MapColorTheme>(saved.theme || 'red');
  const [aspect, setAspect] = useState<Aspect>(saved.aspect === '9:16' ? '9:16' : '16:9');
  const [clouds, setClouds] = useState(saved.enableClouds ?? true);
  const [zoom, setZoom] = useState(saved.enableCameraZoom ?? true);
  const [tilt, setTilt] = useState(saved.enableTilt ?? true);
  const [badgeColors, setBadgeColors] = useState<BadgeColors>(saved.badgeColors || {});
  const isAllIndia = stateId === 'all-india';

  useEffect(() => () => releaseCutout(personImage), [personImage]);

  // Keep the session copy in sync so a refresh restores everything but uploaded files.
  useEffect(() => {
    sessionStorage.setItem(
      'motionforge-map-render',
      JSON.stringify({ personName, personRole, personImage, stateId, theme, aspect, enableClouds: clouds, enableCameraZoom: zoom, enableTilt: tilt, badgeColors }),
    );
  }, [personName, personRole, personImage, stateId, theme, aspect, clouds, zoom, tilt, badgeColors]);

  const chooseCutout = async (file: File) => {
    setPreparing(true);
    setCutoutNote('');
    try {
      const { url, masked } = await prepareCutout(file);
      setPersonImage(url);
      setCutoutNote(masked ? 'No transparent background found, so we softened the edges. A transparent PNG gives a cleaner cutout.' : '');
    } catch (failure) {
      setCutoutNote(failure instanceof Error ? failure.message : 'That image could not be used.');
    } finally {
      setPreparing(false);
    }
  };


  return (
    <EditorShell
      templateName="Map Reveal"
      category="Maps · All India"
      aspect={aspect}
      onAspectChange={setAspect}
      durationFrames={MAP_DURATION_FRAMES}
      fps={MAP_FPS}
      fileName={`motionforge-map-${stateId}-${aspect.replace(':', 'x')}.mp4`}
      onBack={onBack}
      stageBackground="#030509"
      markers={[{ frame: MAP_REVEAL_FRAME, label: 'Person' }]}
      onExport={(onProgress) =>
        exportMapAnimationMp4({
          personName,
          personRole,
          personImage,
          badgeColors,
          stateId,
          theme,
          enableClouds: clouds,
          enableCameraZoom: zoom,
          enableTilt: tilt,
          aspect,
          onProgress,
        })
      }
      renderStage={(frame) => (
        <MapAnimation
          frame={frame}
          personName={personName}
          personRole={personRole}
          personImage={personImage}
          badgeColors={badgeColors}
          stateId={stateId}
          theme={theme}
          enableClouds={clouds}
          enableCameraZoom={zoom}
          enableTilt={tilt}
          aspect={aspect}
          style={{ position: 'absolute', inset: 0 }}
        />
      )}
      inspector={
        <>

          <InspectorSection title="Person">
            <MediaField
              label="Cutout photo"
              hint={cutoutNote || 'Transparent PNG works best. Photos get a soft edge automatically.'}
              accept="image/png,image/webp,image/jpeg"
              previewUrl={personImage}
              busy={preparing}
              round
              onFile={chooseCutout}
              onClear={personImage !== DEFAULT_CUTOUT ? () => {
                setPersonImage(DEFAULT_CUTOUT);
                setCutoutNote('');
              } : undefined}
            />
            <TextField label="Name" value={personName} maxLength={45} onChange={setPersonName} placeholder="Full name" />
            <TextField label="Role" hint="Leave empty to hide the role tag." value={personRole} maxLength={50} onChange={setPersonRole} placeholder="Title or role" />
          </InspectorSection>

          <InspectorSection title="Name tag">
            <TagColors theme={MAP_THEMES[theme]} value={badgeColors} onChange={setBadgeColors} hasRole={Boolean(personRole.trim())} />
          </InspectorSection>

          <InspectorSection title="Style">
            <ChoiceField
              label="Color theme"
              value={theme}
              options={(['red', 'blue', 'green'] as const).map((t) => ({ value: t, label: ({ red: 'Red', blue: 'Blue', green: 'Green' } as const)[t], swatch: MAP_THEMES[t].glowColor }))}
              onChange={setTheme}
            />
            <ToggleField label="Camera" toggles={[{ label: 'Slow push-in', on: zoom, onChange: setZoom }]} />
            <ToggleField label="Cloud Effect" toggles={[{ label: 'Clouds part to reveal India', on: clouds, onChange: setClouds }]} />
          </InspectorSection>
        </>
      }
    />
  );
}

const TAG_PRESETS: Array<{ label: string } & Required<BadgeColors>> = [
  { label: 'Yellow', nameBg: '#FFE500', nameText: '#0B0B0B', roleBg: '#2D391B', roleText: '#FFFFFF' },
  { label: 'White', nameBg: '#FFFFFF', nameText: '#111111', roleBg: '#111111', roleText: '#FFFFFF' },
  { label: 'Saffron', nameBg: '#FF8A1F', nameText: '#FFFFFF', roleBg: '#0F5132', roleText: '#FFFFFF' },
  { label: 'Red', nameBg: '#E5484D', nameText: '#FFFFFF', roleBg: '#1C1C1C', roleText: '#FFFFFF' },
  { label: 'Navy', nameBg: '#12305E', nameText: '#FFFFFF', roleBg: '#7FE7FF', roleText: '#08213F' },
];

function TagColors({
  theme,
  value,
  onChange,
  hasRole,
}: {
  theme: (typeof MAP_THEMES)[MapColorTheme];
  value: BadgeColors;
  onChange: (v: BadgeColors) => void;
  hasRole: boolean;
}) {
  const cur = {
    nameBg: value.nameBg || theme.nameBadgeBg,
    nameText: value.nameText || theme.nameTextColor,
    roleBg: value.roleBg || theme.roleBadgeBg,
    roleText: value.roleText || theme.roleTextColor,
  };
  const pick = (key: keyof BadgeColors, label: string) => (
    <label className="ed-tagcolor" title={label}>
      <input type="color" value={cur[key]} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
      <span>{label}</span>
    </label>
  );
  return (
    <div className="ed-tags">
      <div className="ed-tags-row">
        {TAG_PRESETS.map((p) => {
          const active = p.nameBg.toLowerCase() === cur.nameBg.toLowerCase() && p.roleBg.toLowerCase() === cur.roleBg.toLowerCase();
          return (
            <button
              key={p.label}
              type="button"
              className={`ed-tagpreset${active ? ' active' : ''}`}
              title={p.label}
              onClick={() => onChange({ nameBg: p.nameBg, nameText: p.nameText, roleBg: p.roleBg, roleText: p.roleText })}
            >
              <i style={{ background: p.nameBg }} />
              <i style={{ background: p.roleBg }} />
            </button>
          );
        })}
      </div>
      <div className="ed-tags-row">
        {pick('nameBg', 'Name')}
        {pick('nameText', 'Name text')}
        {hasRole && pick('roleBg', 'Role')}
        {hasRole && pick('roleText', 'Role text')}
      </div>
    </div>
  );
}
