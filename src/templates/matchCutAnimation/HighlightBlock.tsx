export function HighlightBlock({ progress }: { progress: number }) {
  return <span className="mca-highlight" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />;
}
