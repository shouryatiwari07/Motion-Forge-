import type { CSSProperties } from 'react';

export type VideoFormat = 'vertical' | 'landscape' | 'square';

export interface FormatDimensions {
  width: number;
  height: number;
  fontSizeScale: number;
}

export const FORMAT_DIMS: Record<VideoFormat, FormatDimensions> = {
  vertical: { width: 1080, height: 1920, fontSizeScale: 1.0 },
  landscape: { width: 1920, height: 1080, fontSizeScale: 1.15 },
  square: { width: 1080, height: 1080, fontSizeScale: 0.9 },
};

export interface BeatBackground {
  type: 'paper' | 'gradient' | 'image' | 'solid';
  value: string;
}

export interface Beat {
  id: string;
  contextBefore?: string;
  text: string;
  anchorWord: string;
  contextAfter?: string;
  background: BeatBackground;
  durationInFrames: number;
  highlightColor?: string;
  highlightStyle?: 'marker' | 'box' | 'underline';
  fontStyle?: 'serif' | 'sans' | 'mono' | 'display';
  fontSize?: number;
}

export interface MatchCutAnimationProps {
  frame: number;
  phrase?: string;
  topic?: string;
  /** Visual look (see MATCH_CUT_LOOKS); defaults to the topic's own look. */
  look?: string;
  anchorWord?: string;
  aspect?: '9:16' | '16:9';
  className?: string;
  /** Fixed output size (export). Skips ResizeObserver so frame 0 is already at the final scale. */
  renderSize?: { width: number; height: number };
}

export type PhraseStyle = CSSProperties & {
  opacity: number;
};

export type CompositionState = {
  background: string;
  cameraX: number;
  cameraY: number;
  cameraScale: number;
  rotation: number;
  phraseA: PhraseStyle;
  phraseB: PhraseStyle;
  phraseC: PhraseStyle;
  wipe: number;
  scene: number;
};
