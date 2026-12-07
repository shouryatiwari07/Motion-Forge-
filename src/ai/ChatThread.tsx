import { useEffect, useRef } from "react";
import type { AIConversation, GenerationStage, MotionVersion } from "./types";
import { GenerationProgress } from "./GenerationProgress";
import { MotionResult } from "./MotionResult";
import { VersionSwitcher } from "./VersionSwitcher";

const suggestions = [
  ["Map Zoom", "Zoom from India into Bangalore and reveal a founder"],
  ["Product Reveal", "Create a cinematic product reveal"],
  ["Data Story", "Animate this data into a growth graph"],
  ["Match Cut", "Create a match cut using these two images"],
];

type Props = { chat: AIConversation; selectedVersion?: MotionVersion; generating: boolean; stage: GenerationStage; error: string; onCancel: () => void; onRetry: () => void; onSuggestion: (prompt: string) => void; onSelectVersion: (id: string) => void; onOpenStudio: (project: MotionVersion["project"]) => void; onRegenerate: () => void; onAdjust: () => void };

export function ChatThread({ chat, selectedVersion, generating, stage, error, onCancel, onRetry, onSuggestion, onSelectVersion, onOpenStudio, onRegenerate, onAdjust }: Props) {
  const threadRef = useRef<HTMLDivElement>(null);
  const empty = chat.messages.length === 0 && chat.versions.length === 0;
  useEffect(() => { if (!empty) threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" }); }, [chat.messages.length, chat.versions.length, generating, stage, error, empty]);
  return <div ref={threadRef} className={`ai-thread ${empty ? "empty" : ""}`}>
    {empty ? <div className="ai-empty-state"><img src="/logos/motionforge-mark.png" alt="" /><h1>What do you want to animate?</h1><p>Describe an idea and MotionForge will turn it into a motion sequence.</p><div className="ai-suggestions">{suggestions.map(([label, prompt]) => <button key={label} onClick={() => onSuggestion(prompt)}><small>{label}</small><span>{prompt}</span><b>↗</b></button>)}</div></div> : <div className="ai-thread-inner">
      {chat.messages.map((message) => <article className={`ai-message ${message.role}`} key={message.id}>{message.role === "assistant" && <div className="ai-assistant-mark">M</div>}<div><small>{message.role === "assistant" ? "MOTIONFORGE" : "YOU"}</small><p>{message.text}</p></div></article>)}
      {generating && <GenerationProgress stage={stage} onCancel={onCancel} />}
      {!generating && error && <div className="ai-failure-card"><small>GENERATION FAILED</small><strong>MotionForge could not complete this request.</strong><p>{error}</p><div><button onClick={onRetry}>Try again</button><button onClick={() => window.location.reload()}>Reload workspace</button></div></div>}
      {!generating && selectedVersion && <><VersionSwitcher versions={chat.versions} selectedId={selectedVersion.id} onSelect={onSelectVersion} /><MotionResult project={selectedVersion.project} version={selectedVersion.number} onOpenStudio={() => onOpenStudio(selectedVersion.project)} onRegenerate={onRegenerate} onAdjust={onAdjust} /></>}
    </div>}
  </div>;
}
