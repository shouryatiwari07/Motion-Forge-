import type { AIConversation } from "./types";

export function MotionHistory({ chats, onOpen }: { chats: AIConversation[]; onOpen: (id: string) => void }) {
  const populated = [...chats].filter((chat) => chat.messages.length || chat.versions.length).sort((a, b) => b.updatedAt - a.updatedAt);
  return <section className="motion-history-page">
    <header><small>YOUR WORKSPACE</small><h1>Motion History</h1><p>Every conversation and generated version, ready to continue.</p></header>
    {!populated.length ? <div className="motion-history-empty"><strong>No motions yet</strong><p>Your first MotionForge AI conversation will appear here.</p></div> : <div className="motion-history-list">{populated.map((chat) => {
      const lastPrompt = [...chat.messages].reverse().find((message) => message.role === "user")?.text || "Draft motion";
      return <button key={chat.id} onClick={() => onOpen(chat.id)}><div><strong>{chat.title}</strong><p>{lastPrompt}</p></div><span><b>{chat.versions.length}</b> version{chat.versions.length === 1 ? "" : "s"}<time>{new Date(chat.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</time></span></button>;
    })}</div>}
  </section>;
}
