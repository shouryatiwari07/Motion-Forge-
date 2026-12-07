import type { ReactNode } from 'react';
import type { PhraseStyle } from './types';
import { HighlightBlock } from './HighlightBlock';

export function Phrase({ children, style, highlight = 0, tone = 'light', variant = 'hero' }: { children: ReactNode; style: PhraseStyle; highlight?: number; tone?: 'light' | 'dark'; variant?: 'hero' | 'stack' | 'final' }) {
  return <div className={`mca-phrase mca-${variant} mca-${tone}`} style={style}><HighlightBlock progress={highlight} /><span>{children}</span></div>;
}
