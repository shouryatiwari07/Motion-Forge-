import React, { memo } from 'react';
import { ThemeConfig } from '../types';

export type BadgeColors = {
  nameBg?: string;
  nameText?: string;
  roleBg?: string;
  roleText?: string;
};

type PersonBadgeProps = {
  personName: string;
  personRole?: string;
  personImage: string;
  theme: ThemeConfig;
  colors?: BadgeColors;
  revealFrame?: number;
  position?: { x: number; y: number };
  scaleFactor?: number;
  isAllIndia?: boolean;
  frame: number;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutQuint = (t: number) => 1 - Math.pow(1 - clamp01(t), 5);
/** Progress of a smooth, overshoot-free ease between two frames. */
const phase = (frame: number, start: number, length: number, ease = easeOutCubic) => ease((frame - start) / length);

/**
 * The person rises straight up out of the map surface: the bust sits inside a
 * box whose bottom edge is the "ground", so it is hidden until it emerges.
 * A ring ripples outward on the map where they come up, then the name tag
 * wipes open and the role tag follows.
 */
export const PersonBadge = memo(function PersonBadge({
  personName,
  personRole,
  personImage,
  theme,
  colors,
  revealFrame = 45,
  position,
  scaleFactor = 1,
  isAllIndia = false,
  frame,
}: PersonBadgeProps) {
  if (frame < revealFrame - 6) return null;

  const f = frame;
  const ring = phase(f, revealFrame - 6, 30, easeOutQuint);
  const rise = phase(f, revealFrame, 26);
  const settle = phase(f, revealFrame + 8, 30);
  const nameWipe = phase(f, revealFrame + 16, 14, easeOutQuint);
  const roleIn = phase(f, revealFrame + 24, 14);

  const size = isAllIndia ? 380 : 300;
  const riseY = (1 - rise) * size; // starts fully below the ground line
  const lift = (1 - settle) * 10; // tiny float that settles to rest
  const glow = 0.35 + 0.65 * rise;

  const nameBg = colors?.nameBg || theme.nameBadgeBg;
  const nameText = colors?.nameText || theme.nameTextColor;
  const roleBg = colors?.roleBg || theme.roleBadgeBg;
  const roleText = colors?.roleText || theme.roleTextColor;
  const hasRole = Boolean(personRole && personRole.trim());

  const anchor: React.CSSProperties = position
    ? { left: `${position.x}px`, top: `${position.y}px` }
    : { left: '50%', top: '44%' };

  return (
    <div
      style={{
        position: 'absolute',
        ...anchor,
        width: 0,
        height: 0,
        transform: `scale(${scaleFactor})`,
        zIndex: 60,
        pointerEvents: 'none',
      }}
    >
      {/* Ripple ring on the map where the person surfaces */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: `${size * (0.4 + 0.75 * ring)}px`,
          height: `${size * (0.12 + 0.22 * ring)}px`,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          border: `3px solid ${theme.glowColor}`,
          opacity: (1 - ring) * 0.9,
          boxShadow: `0 0 24px ${theme.glowColor}`,
        }}
      />
      {/* Soft pool of light on the ground */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: `${size * 0.9}px`,
          height: `${size * 0.26}px`,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          background: `radial-gradient(ellipse, ${theme.glowColor}aa 0%, ${theme.glowColor}33 45%, transparent 72%)`,
          opacity: glow * Math.min(1, ring * 2),
        }}
      />

      {/* Ground-clipped bust: the box's bottom edge is the map surface */}
      <div
        style={{
          position: 'absolute',
          left: `${-size / 2}px`,
          top: `${-size - 4}px`,
          width: `${size}px`,
          height: `${size + 4}px`,
          overflow: 'hidden',
        }}
      >
        <img
          src={personImage}
          alt={personName}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: `${size}px`,
            height: `${size}px`,
            objectFit: 'contain',
            objectPosition: 'center bottom',
            transform: `translateY(${riseY + lift}px)`,
            filter: `drop-shadow(0 0 3px rgba(255,255,255,${0.8 * glow})) drop-shadow(0 0 14px ${theme.glowColor})`,
          }}
        />
      </div>

      {/* Name + role tags */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: '10px',
          transform: 'translateX(-50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '6px',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            overflow: 'hidden',
            borderRadius: '8px',
            transform: `scaleX(${0.001 + 0.999 * nameWipe})`,
            opacity: Math.min(1, nameWipe * 3),
            boxShadow: '0 10px 26px rgba(0,0,0,0.55)',
          }}
        >
          <div
            style={{
              backgroundColor: nameBg,
              color: nameText,
              padding: isAllIndia ? '8px 26px' : '6px 22px',
              fontSize: isAllIndia ? '24px' : '19px',
              fontWeight: 800,
              letterSpacing: '0.01em',
              whiteSpace: 'nowrap',
              transform: `translateY(${(1 - nameWipe) * 8}px)`,
            }}
          >
            {personName}
          </div>
        </div>
        {hasRole && (
          <div
            style={{
              backgroundColor: roleBg,
              color: roleText,
              padding: isAllIndia ? '4px 18px' : '3px 15px',
              borderRadius: '7px',
              fontSize: isAllIndia ? '15px' : '13px',
              fontWeight: 700,
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              opacity: roleIn,
              transform: `translateY(${(1 - roleIn) * -10}px)`,
              boxShadow: '0 6px 16px rgba(0,0,0,0.5)',
            }}
          >
            {personRole}
          </div>
        )}
      </div>
    </div>
  );
});
