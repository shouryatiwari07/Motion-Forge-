import type { AIConversation } from "./types";

type Props = {
  collapsed: boolean; setCollapsed: (value: boolean) => void; chats: AIConversation[]; activeId: string;
  search: string; setSearch: (value: string) => void; menuId: string | null; setMenuId: (value: string | null) => void;
  onNew: () => void; onSelect: (id: string) => void; onRefresh: (id: string) => void; onDelete: (id: string) => void;
  onRename: (id: string) => void; onDuplicate: (id: string) => void; historyMode: boolean;
  onNavigate: (path: string) => void; userName: string; userId: string;
};

export function ChatSidebar({ collapsed, setCollapsed, chats, activeId, search, setSearch, menuId, setMenuId, onNew, onSelect, onRefresh, onDelete, onRename, onDuplicate, historyMode, onNavigate, userName, userId }: Props) {
  const visible = chats.filter((chat) => chat.title.toLowerCase().includes(search.toLowerCase()));
  const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
  const groups = [
    { label: "Today", items: visible.filter((chat) => chat.updatedAt >= startToday.getTime()) },
    { label: "Yesterday", items: visible.filter((chat) => chat.updatedAt >= startToday.getTime() - 86_400_000 && chat.updatedAt < startToday.getTime()) },
    { label: "Previous 7 days", items: visible.filter((chat) => chat.updatedAt < startToday.getTime() - 86_400_000) },
  ].filter((group) => group.items.length);
  const copyId = async () => { await navigator.clipboard.writeText(userId); };
  return <aside className={`ai-sidebar ${collapsed ? "collapsed" : ""}`}>
    <header><button className="ai-brand" onClick={() => onNavigate("/")}><img src="/logos/motionforge-mark.png" alt="" /><span>MotionForge<small>AI MOTION DIRECTOR</small></span></button><button className="ai-collapse" onClick={() => setCollapsed(!collapsed)} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? ">" : "<"}</button></header>
    <button className="ai-new-motion" onClick={onNew}><b>+</b><span>New Motion</span></button>
    <div className="ai-search"><span>Q</span><input aria-label="Search projects" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" /></div>
    <div className="ai-projects">{!groups.length && <p className="ai-no-projects">No matching motions</p>}{groups.map((group) => <section key={group.label}><small>{group.label}</small>{group.items.map((chat) => <div className={`ai-project-row ${!historyMode && chat.id === activeId ? "active" : ""}`} key={chat.id}><button onClick={() => onSelect(chat.id)} title={chat.title}><span>{chat.title}</span></button><button aria-label={`Options for ${chat.title}`} className="ai-project-menu-button" onClick={(event) => { event.stopPropagation(); setMenuId(menuId === chat.id ? null : chat.id); }}>...</button>{menuId === chat.id && <div className="ai-project-menu" role="menu" onClick={(event) => event.stopPropagation()}><button onClick={() => onRename(chat.id)}>Rename</button><button onClick={() => onDuplicate(chat.id)}>Duplicate</button><button onClick={() => onRefresh(chat.id)}>Refresh chat</button><button onClick={() => onDelete(chat.id)}>Delete</button></div>}</div>)}</section>)}</div>
    <div className="ai-learn-links"><button className={historyMode ? "active" : ""} onClick={() => onNavigate("/motion-history")}><i>H</i><span>Motion History</span></button><button onClick={() => onNavigate("/templates")}><i>+</i><span>Create Motion With Templates</span></button><button onClick={() => onNavigate("/prompt-tips")}><i>Aa</i><span>Prompt tips</span></button></div>
    <footer><button className="ai-user-id" title="Copy MotionForge ID" onClick={copyId}><i>{userName.charAt(0).toUpperCase() || "C"}</i><span><strong>{userName || "Creator"}</strong><small>{userId}</small></span></button></footer>
  </aside>;
}
