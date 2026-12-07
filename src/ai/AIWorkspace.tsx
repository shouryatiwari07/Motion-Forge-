import { useEffect, useRef, useState } from "react";
import { ChatSidebar } from "./ChatSidebar";
import { ChatThread } from "./ChatThread";
import { MotionInspector } from "./MotionInspector";
import { MotionHistory } from "./MotionHistory";
import { PromptComposer } from "./PromptComposer";
import type {
  AIConversation,
  AIMessage,
  AnimationSpec,
  ComposerSettings,
  GenerationStage,
  MotionVersion,
  WorkspaceReference,
} from "./types";
import type { MotionProject } from "../motion-ai/types";
import { validateUpload } from "../utils/fileValidation";

const storageKey = (accountId: string) =>
  `motionforge-ai-workspace-v2:${accountId}`;
const activeKey = (accountId: string) =>
  `motionforge-ai-workspace-active-v2:${accountId}`;
const stages: GenerationStage[] = [
  "understanding",
  "recipe",
  "assets",
  "scenes",
  "rendering",
];
function makeChat(): AIConversation {
  return {
    id: crypto.randomUUID(),
    title: "Untitled motion",
    messages: [],
    versions: [],
    updatedAt: Date.now(),
  };
}
function loadChats(accountId: string): AIConversation[] {
  if (!accountId) return [makeChat()];
  try {
    const saved = JSON.parse(
      localStorage.getItem(storageKey(accountId)) || "[]",
    ) as AIConversation[];
    return saved.length ? saved : [makeChat()];
  } catch {
    return [makeChat()];
  }
}
function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function AIWorkspace({
  isLoggedIn,
  onRequireAuth,
  historyMode = false,
  accountId,
}: {
  isLoggedIn: boolean;
  onRequireAuth: () => void;
  historyMode?: boolean;
  accountId: string;
}) {
  const [chats, setChats] = useState<AIConversation[]>(() =>
      isLoggedIn && accountId ? loadChats(accountId) : [makeChat()],
    ),
    [activeId, setActiveId] = useState(() =>
      isLoggedIn && accountId
        ? localStorage.getItem(activeKey(accountId)) || ""
        : "",
    ),
    [prompt, setPrompt] = useState(""),
    [references, setReferences] = useState<WorkspaceReference[]>([]),
    [settings, setSettings] = useState<ComposerSettings>({
      aspectRatio: "9:16",
      duration: 8,
      style: "cinematic",
    }),
    [generating, setGenerating] = useState(false),
    [stage, setStage] = useState<GenerationStage>("understanding"),
    [selectedVersionId, setSelectedVersionId] = useState(""),
    [collapsed, setCollapsed] = useState(false),
    [mobileSidebarOpen, setMobileSidebarOpen] = useState(false),
    [search, setSearch] = useState(""),
    [menuId, setMenuId] = useState<string | null>(null),
    [inspectorOpen, setInspectorOpen] = useState(false),
    [error, setError] = useState("");
  const requestRef = useRef<AbortController | null>(null),
    createLockRef = useRef(false),
    storageReadyRef = useRef(false),
    referencesRef = useRef<WorkspaceReference[]>([]);
  const activeChat = chats.find((chat) => chat.id === activeId) ?? chats[0];
  const selectedVersion =
      activeChat?.versions.find(
        (version) => version.id === selectedVersionId,
      ) ?? activeChat?.versions[activeChat.versions.length - 1],
    latestProject =
      activeChat?.versions[activeChat.versions.length - 1]?.project;
  let userName = "Creator",
    userId = "MF-creator";
  try {
    const account = JSON.parse(
      localStorage.getItem("motionforge-account") || "{}",
    );
    userName = account.name || "Creator";
    userId = `MF-${
      String(account.email || "creator")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 10) || "creator"
    }`;
  } catch {
    /* keep fallback */
  }
  useEffect(() => {
    storageReadyRef.current = false;
    if (isLoggedIn && accountId) {
      const saved = loadChats(accountId);
      setChats(saved);
      setActiveId(localStorage.getItem(activeKey(accountId)) || saved[0].id);
      window.setTimeout(() => {
        storageReadyRef.current = true;
      }, 0);
    } else {
      const blank = makeChat();
      referencesRef.current.forEach((item) =>
        URL.revokeObjectURL(item.localUrl),
      );
      referencesRef.current = [];
      setChats([blank]);
      setActiveId(blank.id);
      setPrompt("");
      setReferences([]);
      setSelectedVersionId("");
      setError("");
    }
  }, [isLoggedIn, accountId]);
  useEffect(() => {
    if (!activeId && chats[0]) setActiveId(chats[0].id);
    if (!isLoggedIn || !storageReadyRef.current) return;
    if (!accountId) return;
    const timer = window.setTimeout(
      () => localStorage.setItem(storageKey(accountId), JSON.stringify(chats)),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [chats, activeId, isLoggedIn, accountId]);
  useEffect(() => {
    if (activeChat) {
      if (isLoggedIn && accountId && storageReadyRef.current)
        localStorage.setItem(activeKey(accountId), activeChat.id);
      setSelectedVersionId(
        activeChat.versions[activeChat.versions.length - 1]?.id || "",
      );
    }
  }, [activeChat?.id, isLoggedIn, accountId]);
  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuId]);
  useEffect(() => {
    referencesRef.current = references;
  }, [references]);
  useEffect(
    () => () => {
      referencesRef.current.forEach((item) =>
        URL.revokeObjectURL(item.localUrl),
      );
      requestRef.current?.abort("unmount");
    },
    [],
  );
  useEffect(() => {
    if (!generating) return;
    let index = 0;
    const timer = window.setInterval(() => {
      index = Math.min(index + 1, stages.length - 1);
      setStage(stages[index]);
    }, 6_000);
    return () => clearInterval(timer);
  }, [generating]);
  useEffect(() => {
    const handleKeys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCollapsed(false);
        document.querySelector<HTMLInputElement>(".ai-search input")?.focus();
      }
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        newMotion();
      }
    };
    window.addEventListener("keydown", handleKeys);
    return () => window.removeEventListener("keydown", handleKeys);
  });
  const updateChat = (
    id: string,
    updater: (chat: AIConversation) => AIConversation,
  ) =>
    setChats((current) =>
      current.map((chat) => (chat.id === id ? updater(chat) : chat)),
    );
  const newMotion = () => {
    if (createLockRef.current) return;
    createLockRef.current = true;
    setTimeout(() => {
      createLockRef.current = false;
    }, 600);
    if (!activeChat.messages.length && !activeChat.versions.length) {
      setPrompt("");
      return;
    }
    const chat = makeChat();
    setChats((current) => [chat, ...current]);
    setActiveId(chat.id);
    setPrompt("");
    clearReferences();
  };
  const refreshChat = (id: string) => {
    if (generating && id === activeId) return;
    updateChat(id, (chat) => ({
      ...chat,
      title: "Untitled motion",
      messages: [],
      versions: [],
      updatedAt: Date.now(),
    }));
    setActiveId(id);
    setPrompt("");
    clearReferences();
    setMenuId(null);
  };
  const deleteChat = (id: string) => {
    if (generating && id === activeId) return;
    setChats((current) => {
      const remaining = current.filter((chat) => chat.id !== id),
        next = remaining.length ? remaining : [makeChat()];
      if (id === activeId) setActiveId(next[0].id);
      return next;
    });
    setMenuId(null);
  };
  const confirmDeleteChat = (id: string) => {
    const chat = chats.find((item) => item.id === id);
    if (
      chat &&
      window.confirm(`Delete “${chat.title}”? This cannot be undone.`)
    )
      deleteChat(id);
  };
  const renameChat = (id: string) => {
    const chat = chats.find((item) => item.id === id);
    if (!chat) return;
    const title = window.prompt("Rename motion", chat.title)?.trim();
    if (title)
      updateChat(id, (item) => ({
        ...item,
        title: title.slice(0, 80),
        updatedAt: Date.now(),
      }));
    setMenuId(null);
  };
  const duplicateChat = (id: string) => {
    const chat = chats.find((item) => item.id === id);
    if (!chat) return;
    const copy = {
      ...chat,
      id: crypto.randomUUID(),
      title: `${chat.title} copy`.slice(0, 80),
      messages: chat.messages.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
      })),
      versions: chat.versions.map((item, index) => ({
        ...item,
        id: crypto.randomUUID(),
        number: index + 1,
      })),
      updatedAt: Date.now(),
    };
    setChats((current) => [copy, ...current]);
    setActiveId(copy.id);
    setMenuId(null);
    navigate("/create");
  };
  const navigate = (path: string) => {
    history.pushState({}, "", path);
    dispatchEvent(new PopStateEvent("popstate"));
  };
  const openHistoryChat = (id: string) => {
    if (accountId) localStorage.setItem(activeKey(accountId), id);
    setActiveId(id);
    navigate("/create");
  };
  const openStudio = (project: MotionProject) => {
    sessionStorage.setItem(
      "motionforge-ai-project",
      JSON.stringify({ project }),
    );
    navigate("/render/motionforge-ai");
  };
  const clearReferences = () => {
    referencesRef.current.forEach((item) => URL.revokeObjectURL(item.localUrl));
    referencesRef.current = [];
    setReferences([]);
  };
  const removeReference = (id: string) =>
    setReferences((current) => {
      const removed = current.find((item) => item.id === id);
      if (removed) URL.revokeObjectURL(removed.localUrl);
      return current.filter((item) => item.id !== id);
    });
  const addFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(
      0,
      Math.max(0, 5 - references.length),
    );
    event.target.value = "";
    if (!files.length) return;
    try {
      const next = await Promise.all(
        files.map(async (file) => {
          const validated = await validateUpload(file);
          return {
            id: crypto.randomUUID(),
            name: validated.safeName,
            kind: validated.kind as WorkspaceReference["kind"],
            localUrl: URL.createObjectURL(file),
            modelFrames:
              validated.kind === "image" ? [await readImage(file)] : [],
          };
        }),
      );
      setReferences((current) => [...current, ...next].slice(0, 5));
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Upload failed.");
    }
  };
  const generate = async (override?: string) => {
    const instruction = (override ?? prompt).trim();
    if (!instruction || generating || !activeChat) return;
    if (!isLoggedIn) {
      onRequireAuth();
      return;
    }
    const chatId = activeChat.id,
      controller = new AbortController(),
      timeout = window.setTimeout(() => controller.abort("timeout"), 600_000);
    requestRef.current = controller;
    setGenerating(true);
    setStage("understanding");
    setError("");
    setPrompt("");
    const user: AIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: instruction,
      createdAt: Date.now(),
    };
    updateChat(chatId, (chat) => ({
      ...chat,
      title: chat.messages.length ? chat.title : instruction.slice(0, 46),
      messages: [...chat.messages, user],
      updatedAt: Date.now(),
    }));
    try {
      const response = await fetch("/api/motion/generate", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: instruction,
          aspectRatio: settings.aspectRatio,
          duration: settings.duration,
          style: settings.style,
          creativeMode: "auto",
          currentProject: latestProject ?? null,
          conversation: activeChat.messages
            .slice(-8)
            .map(({ role, text }) => ({ role, text })),
          referenceImages: references.flatMap((item) => item.modelFrames),
          referenceNames: references.map((item) => item.name),
        }),
      });
      const raw = await response.text();
      let payload: {
        project?: MotionProject;
        animationSpec?: AnimationSpec;
        message?: string;
        error?: string;
      } = {};
      if (raw) {
        try {
          payload = JSON.parse(raw) as typeof payload;
        } catch {
          throw new Error(
            "MotionForge received an invalid server response. Please try again.",
          );
        }
      }
      if (response.status === 401) {
        onRequireAuth();
        throw new Error("Your session expired. Log in and try again.");
      }
      if (!response.ok || !payload.project)
        throw new Error(
          response.status === 429
            ? payload.error || "Generation limit reached. Try again shortly."
            : payload.error || "Motion generation failed.",
        );
      const assistant: AIMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          text:
            payload.message ||
            (latestProject
              ? "Updated the motion direction and created a new version."
              : `I'll build this as a ${settings.duration}-second ${settings.aspectRatio} motion sequence.`),
          createdAt: Date.now(),
        },
        version: MotionVersion = {
          id: crypto.randomUUID(),
          number: activeChat.versions.length + 1,
          project: payload.project,
          animationSpec: payload.animationSpec,
          createdAt: Date.now(),
        };
      updateChat(chatId, (chat) => ({
        ...chat,
        messages: [...chat.messages, assistant],
        versions: [...chat.versions, version],
        updatedAt: Date.now(),
      }));
      setSelectedVersionId(version.id);
      clearReferences();
    } catch (failure) {
      if (
        (failure as Error).name === "AbortError" &&
        controller.signal.reason !== "user"
      )
        setError(
          "Gemini video generation took more than 10 minutes. Your project is safe — try again.",
        );
      else if ((failure as Error).name !== "AbortError")
        setError(
          failure instanceof Error
            ? failure.message
            : "Motion generation failed.",
        );
    } finally {
      clearTimeout(timeout);
      requestRef.current = null;
      setGenerating(false);
    }
  };
  const userMessages = activeChat.messages.filter(
    (message) => message.role === "user",
  );
  const toggleNavigation = () => {
    if (window.matchMedia("(max-width: 720px)").matches)
      setMobileSidebarOpen(true);
    else setCollapsed(!collapsed);
  };
  return (
    <div
      className={`ai-workspace ${inspectorOpen && !historyMode ? "with-inspector" : ""} ${mobileSidebarOpen ? "mobile-sidebar-open" : ""}`}
    >
      <ChatSidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        chats={chats}
        activeId={activeChat?.id || ""}
        search={search}
        setSearch={setSearch}
        menuId={menuId}
        setMenuId={setMenuId}
        onNew={() => {
          newMotion();
          navigate("/create");
          setMobileSidebarOpen(false);
        }}
        onSelect={(id) => {
          setActiveId(id);
          setMenuId(null);
          setError("");
          navigate("/create");
          setMobileSidebarOpen(false);
        }}
        onRefresh={refreshChat}
        onDelete={confirmDeleteChat}
        onRename={renameChat}
        onDuplicate={duplicateChat}
        historyMode={historyMode}
        onNavigate={navigate}
        userName={userName}
        userId={userId}
      />
      <button
        className="ai-sidebar-scrim"
        aria-label="Close project menu"
        onClick={() => setMobileSidebarOpen(false)}
      />
      <main className="ai-main">
        <header>
          <button
            className="ai-mobile-menu"
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            title="Toggle navigation"
            onClick={toggleNavigation}
          >
            <i />
            <i />
            <i />
          </button>
          <div>
            <strong>
              {historyMode
                ? "Motion History"
                : activeChat?.title || "Untitled motion"}
            </strong>
          </div>
          {!historyMode && (
            <button onClick={() => setInspectorOpen(!inspectorOpen)}>
              Controls
            </button>
          )}
        </header>
        {historyMode ? (
          <MotionHistory chats={chats} onOpen={openHistoryChat} />
        ) : (
          <>
            <ChatThread
              chat={activeChat}
              selectedVersion={selectedVersion}
              generating={generating}
              stage={stage}
              error={error}
              onCancel={() => {
                requestRef.current?.abort("user");
                setGenerating(false);
              }}
              onRetry={() =>
                generate(userMessages[userMessages.length - 1]?.text)
              }
              onSuggestion={(value) => generate(value)}
              onSelectVersion={setSelectedVersionId}
              onOpenStudio={openStudio}
              onRegenerate={() =>
                generate(userMessages[userMessages.length - 1]?.text)
              }
              onAdjust={() =>
                document
                  .querySelector<HTMLTextAreaElement>(".ai-composer textarea")
                  ?.focus()
              }
            />
            <div className="ai-compose-area">
              <PromptComposer
                prompt={prompt}
                setPrompt={setPrompt}
                settings={settings}
                setSettings={setSettings}
                references={references}
                onFiles={addFiles}
                onRemoveFile={removeReference}
                onGenerate={() => generate()}
                generating={generating}
              />
            </div>
          </>
        )}
      </main>
      {inspectorOpen && !historyMode && (
        <MotionInspector
          settings={settings}
          setSettings={setSettings}
          onClose={() => setInspectorOpen(false)}
        />
      )}
    </div>
  );
}
