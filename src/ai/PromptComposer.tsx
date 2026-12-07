import { useEffect, useRef } from "react";
import type { ComposerSettings, WorkspaceReference } from "./types";

export function PromptComposer({ prompt, setPrompt, settings, setSettings, references, onFiles, onRemoveFile, onGenerate, generating }: { prompt: string; setPrompt: (value: string) => void; settings: ComposerSettings; setSettings: (value: ComposerSettings) => void; references: WorkspaceReference[]; onFiles: (event: React.ChangeEvent<HTMLInputElement>) => void; onRemoveFile: (id: string) => void; onGenerate: () => void; generating: boolean }) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const textarea = textareaRef.current; if (!textarea) return; textarea.style.height = "0px"; textarea.style.height = `${Math.min(180, Math.max(52, textarea.scrollHeight))}px`; }, [prompt]);
  return <div className="ai-composer-shell">
    {references.length > 0 && <div className="ai-attachments">{references.map((item) => <span key={item.id}>{item.name}<button aria-label={`Remove ${item.name}`} onClick={() => onRemoveFile(item.id)}>x</button></span>)}</div>}
    <div className="ai-composer">
      <textarea ref={textareaRef} maxLength={4000} value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); onGenerate(); } }} placeholder="Describe the motion you want to create..." rows={1} />
      <div className="ai-composer-tools">
        <label className="ai-icon-button" title="Attach an image, video, or data file" aria-label="Attach file">+<input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov,.csv" onChange={onFiles} /></label>
        <label className="ai-reference-button" title="Use a motion reference">Reference <b>PRO</b><input type="file" accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov" onChange={onFiles} /></label>
        <select aria-label="Aspect ratio" value={settings.aspectRatio} onChange={(event) => setSettings({ ...settings, aspectRatio: event.target.value as ComposerSettings["aspectRatio"] })}><option>9:16</option><option>16:9</option><option>1:1</option><option>4:5</option></select>
        <select aria-label="Duration" value={settings.duration} onChange={(event) => setSettings({ ...settings, duration: Number(event.target.value) })}><option value={5}>5 sec</option><option value={8}>8 sec</option><option value={10}>10 sec</option><option value={15}>15 sec</option><option value={30}>30 sec</option></select>
        <button className="ai-generate-button" title="Generate motion" aria-label="Generate motion" onClick={onGenerate} disabled={!prompt.trim() || generating}>{generating ? "Stop" : "↑"}</button>
      </div>
    </div>
    <small>MotionForge can make mistakes. Review timing and details before export.</small>
  </div>;
}
