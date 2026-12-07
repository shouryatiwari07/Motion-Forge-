import { memo, useId } from 'react';
import { AUTHENTIC_INDIA_FULL_PATH, AUTHENTIC_INDIA_STATES } from '../authenticGeoData';
import { ThemeConfig } from '../types';

type MapVectorLayersProps = {
  theme: ThemeConfig;
  selectedStateId?: string;
  zoom: number;
  frame: number;
};

export const MapVectorLayers = memo(function MapVectorLayers({
  theme,
  selectedStateId = 'madhya-pradesh',
  zoom,
  frame,
}: MapVectorLayersProps) {
  const uid = useId().replace(/:/g, '');

  // Subtle breathing neon pulse
  const neonPulse = (Math.sin(frame * 0.09) + 1) / 2;

  // Dynamic stroke thickness compensation for ultra-crisp edges
  const strokeScale = Math.max(0.6, 1 / Math.sqrt(zoom));

  const isAllIndia = !selectedStateId || selectedStateId === 'all-india';

  const targetState = isAllIndia
    ? null
    : AUTHENTIC_INDIA_STATES.find(
        (s) => s.id === selectedStateId || s.name.toLowerCase().includes(selectedStateId.toLowerCase())
      );

  const elevationShadowId = `map-shadow-${uid}`;
  const neonGlowId = `neon-glow-${uid}`;
  const stateGlowId = `state-glow-${uid}`;
  const countryGradientId = `country-grad-${uid}`;
  const stateGradientId = `state-grad-${uid}`;

  return (
    <svg
      viewBox="0 0 1000 1000"
      style={{
        width: '1000px',
        height: '1000px',
        overflow: 'visible',
        willChange: 'transform',
      }}
    >
      <defs>
        {/* ── Country Base Fill Gradient ── */}
        <linearGradient id={countryGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={theme.countryFillStart} />
          <stop offset="100%" stopColor={theme.countryFillEnd} />
        </linearGradient>

        {/* ── Active Target State Radiant Fill Gradient ── */}
        <linearGradient id={stateGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={theme.stateFillStart} />
          <stop offset="100%" stopColor={theme.stateFillEnd} />
        </linearGradient>
      </defs>

      {/* ── Layer 1: Elevated Base India Landmass with Hardware-Accelerated 3D Shadow ── */}
      <path
        d={AUTHENTIC_INDIA_FULL_PATH}
        fill={`url(#${countryGradientId})`}
        stroke={theme.outlineColor}
        strokeWidth={3.0 * strokeScale}
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{
          filter: 'drop-shadow(0 16px 28px rgba(0, 0, 0, 0.95))',
        }}
      />

      {/* ── Layer 2: State Subdivisions (Lightweight Internal Boundaries) ── */}
      <g opacity={0.65}>
        {AUTHENTIC_INDIA_STATES.map((state) => {
          const isTarget = targetState && state.id === targetState.id;
          if (isTarget) return null;

          return (
            <path
              key={state.id}
              d={state.path}
              fill="rgba(255, 255, 255, 0.02)"
              stroke="rgba(255, 255, 255, 0.22)"
              strokeWidth={1.2 * strokeScale}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}
      </g>

      {/* ── Layer 3: Glowing National Boundary Outline (GPU Drop Shadow) ── */}
      <path
        d={AUTHENTIC_INDIA_FULL_PATH}
        fill="none"
        stroke={theme.glowColor}
        strokeWidth={2.4 * strokeScale}
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{
          filter: `drop-shadow(0 0 6px ${theme.glowColor}) drop-shadow(0 0 14px ${theme.glowColor}80)`,
          opacity: 0.88 + neonPulse * 0.12,
        }}
      />

      {/* ── Layer 4: Highlighted State Layer (Elevated Neon Glow) ── */}
      {targetState && (
        <g
          style={{
            filter: `drop-shadow(0 0 10px ${theme.glowColor}) drop-shadow(0 0 20px ${theme.glowColor}90)`,
          }}
        >
          {/* State Radiant Glowing Fill */}
          <path
            d={targetState.path}
            fill={`url(#${stateGradientId})`}
            stroke={theme.glowColor}
            strokeWidth={4.2 * strokeScale}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Inner Highlight Contrast Stroke */}
          <path
            d={targetState.path}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1.8 * strokeScale}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={0.95}
          />
        </g>
      )}
    </svg>
  );
});
