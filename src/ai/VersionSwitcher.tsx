import type { MotionVersion } from "./types";

export function VersionSwitcher({ versions, selectedId, onSelect }: { versions: MotionVersion[]; selectedId: string; onSelect: (id: string) => void }) {
  if (versions.length < 2) return null;
  return <div className="ai-version-switcher" aria-label="Motion versions">{versions.map((version) => <button className={version.id === selectedId ? "active" : ""} onClick={() => onSelect(version.id)} key={version.id}>V{version.number}</button>)}</div>;
}
