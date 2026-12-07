import React, { memo } from 'react';
import { interpolate } from '../math';

type MapAtmosphereProps = {
  width: number;
  height: number;
  glowColor: string;
  enableClouds?: boolean;
  frame: number;
};

export const MapAtmosphere = memo(function MapAtmosphere({
  width,
  height,
  glowColor,
  enableClouds = true,
  frame,
}: MapAtmosphereProps) {
  // Subtle orbital camera drift
  const panY = interpolate(frame, [0, 150], [0, -18]);
  const scale = interpolate(frame, [0, 150], [1.05, 1.14]);

  // Floating atmospheric weather clouds
  const cloudPanX = interpolate(frame, [0, 150], [0, -40]);
  const cloudPanY = interpolate(frame, [0, 150], [0, -25]);
  const cloudOpacity = interpolate(frame, [0, 25, 150], [0.35, 0.48, 0.52]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        backgroundColor: '#030509',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      {/* ── 1. Realistic Satellite Relief Earth Texture ── */}
      <img
        src="/asset/satellite-relief.jpg"
        alt="Earth Satellite Background"
        style={{
          position: 'absolute',
          top: '-10%',
          left: '-10%',
          width: '120%',
          height: '120%',
          objectFit: 'cover',
          transform: `scale(${scale}) translateY(${panY}px)`,
          filter: 'brightness(0.68) contrast(1.3) saturate(0.2)',
          opacity: 0.88,
        }}
      />

      {/* ── 2. Drifting Atmospheric Cloudy Weather Layer ── */}
      {enableClouds && (
        <div
          style={{
            position: 'absolute',
            top: '-15%',
            left: '-15%',
            width: '130%',
            height: '130%',
            transform: `translate(${cloudPanX}px, ${cloudPanY}px) scale(1.08)`,
            mixBlendMode: 'screen',
            opacity: cloudOpacity,
            pointerEvents: 'none',
          }}
        >
          <img
            src="/asset/atmospheric-clouds.jpg"
            alt="Atmospheric Clouds"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'contrast(1.4) brightness(0.85)',
            }}
          />
        </div>
      )}

      {/* ── 3. Ambient Radial Neon Haze Centered on Country/State ── */}
      <div
        style={{
          position: 'absolute',
          top: '44%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: `${Math.min(width, height) * 0.95}px`,
          height: `${Math.min(width, height) * 0.95}px`,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${glowColor}30 0%, ${glowColor}08 45%, transparent 70%)`,
          filter: 'blur(50px)',
          opacity: 0.95,
        }}
      />

      {/* ── 4. Cinematic Dark Edge Vignette ── */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 45%, transparent 30%, rgba(2, 4, 8, 0.75) 75%, rgba(0, 0, 0, 0.96) 100%)',
        }}
      />
    </div>
  );
});
