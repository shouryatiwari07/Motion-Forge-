import React, { useEffect, useRef, useState } from 'react';
import { MapAnimation } from './MapAnimation';
import {
  INDIAN_STATE_OPTIONS,
  MAP_DURATION_FRAMES,
  MAP_FPS,
  MAP_THEMES,
  MapColorTheme,
  PRESET_PEOPLE,
} from './types';

export function MapAnimationStudio({
  initialProps,
}: {
  initialProps?: {
    personName?: string;
    personRole?: string;
    personImage?: string;
    stateId?: string;
    theme?: MapColorTheme;
    aspect?: '9:16' | '16:9';
    enableClouds?: boolean;
    enableCameraZoom?: boolean;
    enableTilt?: boolean;
  };
}) {
  const [frame, setFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [format, setFormat] = useState<'9:16' | '16:9'>(initialProps?.aspect || '16:9');
  const [personName, setPersonName] = useState(initialProps?.personName || 'Your Name');
  const [personRole, setPersonRole] = useState(initialProps?.personRole || 'Your role');
  const [personImage, setPersonImage] = useState(initialProps?.personImage || '/asset/map-default-person.png');
  const [stateId, setStateId] = useState(initialProps?.stateId || 'madhya-pradesh');
  const [theme, setTheme] = useState<MapColorTheme>(initialProps?.theme || 'blue');
  const [enableClouds, setEnableClouds] = useState(initialProps?.enableClouds ?? true);
  const [enableCameraZoom, setEnableCameraZoom] = useState(initialProps?.enableCameraZoom ?? true);
  const [enableTilt, setEnableTilt] = useState(initialProps?.enableTilt ?? true);

  const [selectedRegion, setSelectedRegion] = useState<string>('All');
  const [stateSearch, setStateSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const renderNavigationRef = useRef(false);

  const isAllIndia = stateId === 'all-india';

  // Animation playback loop
  useEffect(() => {
    if (!isPlaying) return;
    const startedAt = performance.now() - (frame / MAP_FPS) * 1000;
    let requestId = 0;
    const tick = (now: number) => {
      const nextFrame = Math.floor(((now - startedAt) / 1000) * MAP_FPS);
      if (nextFrame >= MAP_DURATION_FRAMES) {
        setFrame(0); // Loop
        return;
      }
      setFrame(nextFrame);
      requestId = window.requestAnimationFrame(tick);
    };
    requestId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(requestId);
  }, [isPlaying, frame]);

  const togglePlayback = () => {
    if (!isPlaying && frame >= MAP_DURATION_FRAMES - 1) setFrame(0);
    setIsPlaying((playing) => !playing);
  };

  const handleApplyPreset = (preset: (typeof PRESET_PEOPLE)[number]) => {
    setPersonName(preset.name);
    setPersonRole(preset.role);
    setPersonImage(preset.image);
    setStateId(preset.stateId);
    setTheme(preset.theme);
  };

  const handleCustomImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPersonImage(url);
  };

  const openRenderPage = () => {
    if (renderNavigationRef.current) return;
    renderNavigationRef.current = true;
    window.sessionStorage.removeItem('motionforge-prompt-render');
    window.sessionStorage.removeItem('motionforge-match-cut-render');
    window.sessionStorage.setItem(
      'motionforge-map-render',
      JSON.stringify({
        personName,
        personRole,
        personImage,
        stateId,
        theme,
        aspect: format,
        enableClouds,
        enableCameraZoom,
        enableTilt,
      })
    );
    window.history.pushState({}, '', '/render/map-reveal-animation');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.setTimeout(() => {
      renderNavigationRef.current = false;
    }, 800);
  };

  const regions = ['All', 'Central', 'North', 'South', 'West', 'East', 'North-East', 'Islands'];

  const filteredStates = INDIAN_STATE_OPTIONS.filter((item) => {
    if (item.id === 'all-india') return false;
    const matchesRegion = selectedRegion === 'All' || item.region === selectedRegion;
    const matchesSearch =
      item.name.toLowerCase().includes(stateSearch.toLowerCase()) ||
      item.region.toLowerCase().includes(stateSearch.toLowerCase());
    return matchesRegion && matchesSearch;
  });

  const popularStates = [
    { id: 'madhya-pradesh', name: 'Madhya Pradesh' },
    { id: 'maharashtra', name: 'Maharashtra' },
    { id: 'karnataka', name: 'Karnataka' },
    { id: 'delhi', name: 'Delhi NCR' },
    { id: 'gujarat', name: 'Gujarat' },
    { id: 'uttar-pradesh', name: 'Uttar Pradesh' },
    { id: 'tamil-nadu', name: 'Tamil Nadu' },
    { id: 'west-bengal', name: 'West Bengal' },
  ];

  return (
    <section className="match-cut-tool page-width map-studio">
      <div className="match-cut-header">
        <div>
          <p className="kicker">Template / Cinematic 2.5D Map Engine</p>
          <h1>Authentic Geo & Character Reveal.</h1>
          <p>
            Cinematic 2.5D satellite zooms, glowing neon territory outlines, and pop-out
            character silhouettes with two-tier golden name badges.
          </p>
        </div>
        <div className="match-cut-badge">
          30 FPS · 2.5D
          <br />
          <span>{MAP_DURATION_FRAMES} frames · {(MAP_DURATION_FRAMES / MAP_FPS).toFixed(1)}s</span>
        </div>
      </div>

      <div className="typography-studio-layout">
        <aside className="match-cut-controls">
          {/* Format Selector */}
          <div className="format-control">
            <span>Frame format</span>
            <div className="segmented">
              <button
                className={format === '16:9' ? 'active' : ''}
                onClick={() => setFormat('16:9')}
              >
                16:9 Landscape
              </button>
              <button
                className={format === '9:16' ? 'active' : ''}
                onClick={() => setFormat('9:16')}
              >
                9:16 Vertical
              </button>
            </div>
            <small>
              {format === '16:9'
                ? '1920 × 1080 landscape (YouTube / Hero / Widescreen)'
                : '1080 × 1920 vertical (Reels / TikTok / Shorts)'}
            </small>
          </div>

          {/* 1. Map Scope Selector: All-India vs State Focus */}
          <div className="control-section">
            <label style={{ fontSize: '0.82rem', color: '#00e5ff', fontWeight: 800, display: 'block', marginBottom: '8px', letterSpacing: '0.02em' }}>
              🗺️ Map Focus & Territory
            </label>
            <div className="segmented" style={{ marginBottom: '10px' }}>
              <button
                type="button"
                className={isAllIndia ? 'active' : ''}
                onClick={() => setStateId('all-india')}
                style={{ fontWeight: 800 }}
              >
                🇮🇳 All-India National
              </button>
              <button
                type="button"
                className={!isAllIndia ? 'active' : ''}
                onClick={() => {
                  if (isAllIndia) setStateId('madhya-pradesh');
                }}
                style={{ fontWeight: 800 }}
              >
                📍 State / UT Focus
              </button>
            </div>

            {/* If Specific State Focus is Selected, render search and state picker */}
            {!isAllIndia && (
              <div style={{ background: 'rgba(10, 16, 26, 0.8)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(0, 229, 255, 0.15)', marginBottom: '8px' }}>
                {/* Region Chips */}
                <div style={{ display: 'flex', gap: '4px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '8px' }}>
                  {regions.map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => setSelectedRegion(reg)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        background: selectedRegion === reg ? 'rgba(0, 229, 255, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                        border: `1px solid ${selectedRegion === reg ? '#00e5ff' : 'rgba(255, 255, 255, 0.1)'}`,
                        color: selectedRegion === reg ? '#00e5ff' : '#94a3b8',
                        cursor: 'pointer',
                      }}
                    >
                      {reg}
                    </button>
                  ))}
                </div>

                {/* State Dropdown */}
                <select
                  value={stateId}
                  onChange={(e) => setStateId(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(14, 20, 30, 0.95)',
                    border: '1px solid rgba(0, 229, 255, 0.3)',
                    borderRadius: '6px',
                    color: '#ffffff',
                    padding: '8px 10px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    outline: 'none',
                    cursor: 'pointer',
                    marginBottom: '8px',
                  }}
                >
                  {filteredStates.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.region})
                    </option>
                  ))}
                </select>

                {/* Popular Quick State Badges */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {popularStates.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStateId(st.id)}
                      style={{
                        padding: '2px 7px',
                        borderRadius: '4px',
                        fontSize: '0.65rem',
                        fontWeight: stateId === st.id ? 800 : 600,
                        background: stateId === st.id ? 'linear-gradient(135deg, rgba(0, 229, 255, 0.3), rgba(2, 132, 199, 0.3))' : 'rgba(255, 255, 255, 0.04)',
                        border: `1px solid ${stateId === st.id ? '#00e5ff' : 'rgba(255, 255, 255, 0.08)'}`,
                        color: stateId === st.id ? '#00e5ff' : '#cbd5e1',
                        cursor: 'pointer',
                      }}
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Leader Photo & Asset Upload Card */}
          <div className="control-section" style={{ background: 'rgba(10, 16, 26, 0.85)', border: '1px solid rgba(0, 229, 255, 0.2)', borderRadius: '10px', padding: '12px' }}>
            <label style={{ fontSize: '0.82rem', color: '#00e5ff', fontWeight: 800, display: 'block', marginBottom: '8px' }}>
              👤 Leader Cutout & Photo Asset
            </label>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
              {/* Live Image Thumbnail Preview */}
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  background: 'radial-gradient(circle, rgba(0, 229, 255, 0.2) 0%, rgba(2, 6, 12, 0.9) 70%)',
                  border: '2px solid #00e5ff',
                  boxShadow: '0 0 12px rgba(0, 229, 255, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <img
                  src={personImage}
                  alt={personName}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/asset/map-default-person.png';
                  }}
                />
              </div>

              {/* Upload & Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  onChange={handleCustomImageUpload}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    background: 'linear-gradient(135deg, #00e5ff, #0284c7)',
                    color: '#040608',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  📸 Upload Leader Photo
                </button>
                {personImage !== '/asset/map-default-person.png' && (
                  <button
                    type="button"
                    onClick={() => setPersonImage('/asset/map-default-person.png')}
                    style={{
                      background: 'transparent',
                      color: '#94a3b8',
                      border: 'none',
                      fontSize: '0.68rem',
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    Reset to Default Cutout
                  </button>
                )}
              </div>
            </div>

            {/* Quick Preset Pickers */}
            <div>
              <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Preset Leaders:
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                {PRESET_PEOPLE.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '6px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      textAlign: 'left',
                      background: personName === preset.name ? 'rgba(0, 229, 255, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                      border: `1px solid ${personName === preset.name ? '#00e5ff' : 'rgba(255, 255, 255, 0.08)'}`,
                      color: personName === preset.name ? '#00e5ff' : '#cbd5e1',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Leader Name & Role Inputs */}
          <div className="control-section">
            <label className="tool-label" style={{ marginBottom: '8px' }}>
              Subject / Leader Name
              <input
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="Full name"
                maxLength={45}
              />
            </label>
            <label className="tool-label">
              Role / Designation Title
              <input
                value={personRole}
                onChange={(e) => setPersonRole(e.target.value)}
                placeholder="Title or role"
                maxLength={50}
              />
            </label>
          </div>

          {/* 4. Color Theme Selector */}
          <div className="control-section">
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
              Color Theme & Neon Palette
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {(['blue', 'red', 'green'] as const).map((themeKey) => {
                const cfg = MAP_THEMES[themeKey];
                const isSelected = theme === themeKey;
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => setTheme(themeKey)}
                    style={{
                      padding: '8px 6px',
                      borderRadius: '8px',
                      border: `2px solid ${isSelected ? cfg.glowColor : 'rgba(255,255,255,0.1)'}`,
                      background: isSelected ? 'rgba(10, 20, 30, 0.9)' : 'rgba(10, 16, 24, 0.6)',
                      color: '#ffffff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: cfg.glowColor,
                        boxShadow: `0 0 10px ${cfg.glowColor}`,
                      }}
                    />
                    <span style={{ fontSize: '0.7rem', fontWeight: 700 }}>{cfg.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Motion & Camera Controls */}
          <div className="control-section">
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
              Motion & Camera Effects
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setEnableClouds((c) => !c)}
                style={{
                  padding: '6px 4px',
                  borderRadius: '6px',
                  border: `1px solid ${enableClouds ? '#00e5ff' : 'rgba(255,255,255,0.1)'}`,
                  background: enableClouds ? 'rgba(0, 229, 255, 0.18)' : 'rgba(14,20,30,0.8)',
                  color: enableClouds ? '#00e5ff' : '#94a3b8',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ☁️ Clouds {enableClouds ? '✓' : ''}
              </button>
              <button
                type="button"
                onClick={() => setEnableCameraZoom((z) => !z)}
                style={{
                  padding: '6px 4px',
                  borderRadius: '6px',
                  border: `1px solid ${enableCameraZoom ? '#00e5ff' : 'rgba(255,255,255,0.1)'}`,
                  background: enableCameraZoom ? 'rgba(0, 229, 255, 0.18)' : 'rgba(14,20,30,0.8)',
                  color: enableCameraZoom ? '#00e5ff' : '#94a3b8',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🔍 Zoom {enableCameraZoom ? '✓' : ''}
              </button>
              <button
                type="button"
                onClick={() => setEnableTilt((t) => !t)}
                style={{
                  padding: '6px 4px',
                  borderRadius: '6px',
                  border: `1px solid ${enableTilt ? '#00e5ff' : 'rgba(255,255,255,0.1)'}`,
                  background: enableTilt ? 'rgba(0, 229, 255, 0.18)' : 'rgba(14,20,30,0.8)',
                  color: enableTilt ? '#00e5ff' : '#94a3b8',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                📐 3D Tilt {enableTilt ? '✓' : ''}
              </button>
            </div>
          </div>

          <button className="dark-button full" onClick={openRenderPage} style={{ marginTop: '14px' }}>
            Render & Export Video →
          </button>
        </aside>

        {/* Live Stage & Transport */}
        <div className="typography-preview-shell">
          <div className="match-cut-preview-top">
            <span>
              Map Reveal / frame {String(frame).padStart(3, '0')} of {MAP_DURATION_FRAMES}
            </span>
            <span>{format} · 30 FPS · {isAllIndia ? 'ALL-INDIA' : stateId.toUpperCase()}</span>
          </div>

          <div
            className={`typography-stage ${format === '16:9' ? 'is-landscape' : 'is-portrait'}`}
            style={{
              position: 'relative',
              borderRadius: '14px',
              overflow: 'hidden',
              border: '1px solid rgba(0, 229, 255, 0.25)',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.85)',
              width: '100%',
              maxWidth: format === '16:9' ? '720px' : '380px',
              margin: '0 auto',
            }}
          >
            <MapAnimation
              frame={frame}
              personName={personName}
              personRole={personRole}
              personImage={personImage}
              stateId={stateId}
              theme={theme}
              enableClouds={enableClouds}
              enableCameraZoom={enableCameraZoom}
              enableTilt={enableTilt}
              aspect={format}
            />
          </div>

          {/* Transport Controls */}
          <div
            className="mca-transport"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 18px',
              borderRadius: '12px',
              background: 'rgba(10, 16, 26, 0.85)',
              border: '1px solid rgba(0, 229, 255, 0.15)',
              marginTop: '14px',
            }}
          >
            <button
              className="preview-play"
              onClick={togglePlayback}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #00e5ff, #0284c7)',
                color: '#040608',
                fontWeight: 900,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isPlaying ? 'Ⅱ' : '▶'}
            </button>
            <input
              aria-label="Animation frame slider"
              type="range"
              min="0"
              max={MAP_DURATION_FRAMES - 1}
              value={frame}
              onChange={(event) => {
                setIsPlaying(false);
                setFrame(Number(event.target.value));
              }}
              style={{ flex: 1, accentColor: '#00e5ff', cursor: 'pointer' }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>Frame:</span>
              <input
                type="number"
                min="0"
                max={MAP_DURATION_FRAMES - 1}
                value={frame}
                onChange={(e) => {
                  setIsPlaying(false);
                  const parsed = parseInt(e.target.value, 10);
                  const val = isNaN(parsed) ? 0 : Math.max(0, Math.min(MAP_DURATION_FRAMES - 1, parsed));
                  setFrame(val);
                }}
                style={{
                  width: '56px',
                  background: 'rgba(10, 16, 26, 0.9)',
                  border: '1px solid rgba(0, 229, 255, 0.25)',
                  borderRadius: '6px',
                  color: '#00e5ff',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  padding: '4px 6px',
                  textAlign: 'center',
                }}
              />
            </div>
            <output style={{ fontSize: '0.85rem', fontWeight: 700, color: '#ffffff', minWidth: '48px', textAlign: 'right' }}>
              {(frame / MAP_FPS).toFixed(2)}s
            </output>
          </div>
          <div className="match-cut-note" style={{ marginTop: '8px' }}>
            Real-time authentic vector boundaries with GPU perspective tilt, neon highlights, and pop-out character reveal.
          </div>
        </div>
      </div>
    </section>
  );
}
