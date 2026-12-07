import type { ReactNode } from 'react';

export function TypographyCamera({ x, y, scale, rotation, children }: { x: number; y: number; scale: number; rotation: number; children: ReactNode }) {
  return <div className="mca-camera" style={{ transform: `translate3d(${x}%, ${y}%, 0) scale(${scale}) rotate(${rotation}deg)` }}>{children}</div>;
}
