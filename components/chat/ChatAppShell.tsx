"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { ChatContainer } from "@/components/chat/ChatContainer";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { SearchChatsModal } from "@/components/sidebar/SearchChatsModal";
import { ConversationItemData } from "@/components/sidebar/ConversationItem";
import { MessageItem } from "@/components/chat/MessageList";

const PINNED_STORAGE_KEY = "vengpt_pinned_chats";
const LOCAL_CONVS_STORAGE_KEY = "vengpt_local_conversations";

function readPinnedSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (raw) return new Set(JSON.parse(raw));
  } catch {}
  return new Set();
}

function readLocalConversations(): ConversationItemData[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_CONVS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

function persistLocalConversations(list: ConversationItemData[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_CONVS_STORAGE_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {}
}

interface ChatAppShellProps {
  conversationId?: string;
  initialTitle?: string;
  initialMessages?: MessageItem[];
}

export function ChatAppShell({
  conversationId,
  initialTitle,
  initialMessages = [],
}: ChatAppShellProps) {
  const router = useRouter();
  const [conversations, setConversations] = React.useState<ConversationItemData[]>([]);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = React.useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [selectedModel, setSelectedModel] = React.useState("gpt-4o-mini");
  const [temperature, setTemperature] = React.useState(0.7);

  // Load user settings from localStorage on client
  React.useEffect(() => {
    try {
      const savedModel = localStorage.getItem("ai_assistant_model");
      if (savedModel) setSelectedModel(savedModel);
      const savedTemp = localStorage.getItem("ai_assistant_temp");
      if (savedTemp) setTemperature(parseFloat(savedTemp));
      const savedSidebar = localStorage.getItem("vengpt_sidebar_open");
      if (savedSidebar !== null) {
        setIsDesktopSidebarOpen(savedSidebar === "true");
      }
    } catch {
      // storage unavailable
    }
  }, []);

  const handleToggleDesktopSidebar = () => {
    setIsDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("vengpt_sidebar_open", next ? "true" : "false");
      } catch {}
      return next;
    });
  };

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setIsMobileSidebarOpen((prev) => !prev);
    } else {
      handleToggleDesktopSidebar();
    }
  };

  const handleModelChange = (model: string) => {
    setSelectedModel(model);
    try {
      localStorage.setItem("ai_assistant_model", model);
    } catch {}
  };

  const handleTemperatureChange = (temp: number) => {
    setTemperature(temp);
    try {
      localStorage.setItem("ai_assistant_temp", temp.toString());
    } catch {}
  };

  // Fetch conversations list & merge resiliently with localStorage cache
  const fetchConversations = React.useCallback(async () => {
    const pinnedSet = readPinnedSet();
    const cachedLocal = readLocalConversations();

    if (cachedLocal.length > 0) {
      setConversations(
        cachedLocal.map((c) => ({ ...c, isPinned: pinnedSet.has(c.id) }))
      );
    }

    try {
      const res = await fetch("/api/conversations");
      if (res.ok) {
        const data = await res.json();
        const remoteList: ConversationItemData[] = Array.isArray(data?.conversations)
          ? data.conversations
          : [];
        const mergedMap = new Map<string, ConversationItemData>();

        for (const c of cachedLocal) {
          mergedMap.set(c.id, { ...c, isPinned: pinnedSet.has(c.id) });
        }
        for (const c of remoteList) {
          mergedMap.set(c.id, { ...c, isPinned: pinnedSet.has(c.id) });
        }

        const merged = Array.from(mergedMap.values()).sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime()
        );
        setConversations(merged);
        persistLocalConversations(merged);
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
    }
  }, []);

  React.useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const handleNewChat = React.useCallback(() => {
    router.push("/chat");
  }, [router]);

  // Global ChatGPT-style keyboard shortcuts:
  // Ctrl/Cmd + Shift + O -> New Chat | Ctrl/Cmd + B -> Toggle Sidebar | Ctrl/Cmd + K -> Search Chats
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        handleNewChat();
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        handleToggleDesktopSidebar();
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleNewChat]);

  const handleTogglePin = (id: string) => {
    const pinnedSet = readPinnedSet();
    const nextPinned = !pinnedSet.has(id);
    if (nextPinned) {
      pinnedSet.add(id);
    } else {
      pinnedSet.delete(id);
    }
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(Array.from(pinnedSet)));
    } catch {}
    setConversations((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, isPinned: nextPinned } : c));
      persistLocalConversations(next);
      return next;
    });
  };

  const handleRename = async (id: string, newTitle: string) => {
    try {
      const res = await fetch(`/api/conversations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle }),
      });
      if (res.ok) {
        setConversations((prev) => {
          const next = prev.map((c) => (c.id === id ? { ...c, title: newTitle } : c));
          persistLocalConversations(next);
          return next;
        });
      }
    } catch (err) {
      console.error("Rename error:", err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch(`/api/conversations/${id}`, {
        method: "DELETE",
      });
    } catch (err) {
      console.error("Delete error:", err);
    }
    try {
      localStorage.removeItem(`vengpt_local_messages_${id}`);
      const pinned = readPinnedSet();
      pinned.delete(id);
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(Array.from(pinned)));
    } catch {}
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      persistLocalConversations(next);
      return next;
    });
    if (conversationId === id) {
      router.push("/chat");
    }
  };

  const handleClearAll = async () => {
    try {
      await fetch("/api/conversations", {
        method: "DELETE",
      });
    } catch (err) {
      console.error("Clear all error:", err);
    }
    try {
      for (const c of conversations) {
        localStorage.removeItem(`vengpt_local_messages_${c.id}`);
      }
      localStorage.removeItem(LOCAL_CONVS_STORAGE_KEY);
      localStorage.removeItem(PINNED_STORAGE_KEY);
    } catch {}
    setConversations([]);
    router.push("/chat");
  };

  const handleConversationCreated = (newId: string, newTitle: string) => {
    const pinnedSet = readPinnedSet();
    setConversations((prev) => {
      const next = [
        {
          id: newId,
          title: newTitle,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          isPinned: pinnedSet.has(newId),
        },
        ...prev.filter((c) => c.id !== newId),
      ];
      persistLocalConversations(next);
      return next;
    });
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      {/* Sidebar (Collapsible Desktop and Mobile drawer) */}
      <Sidebar
        conversations={conversations}
        activeId={conversationId}
        isDesktopOpen={isDesktopSidebarOpen}
        onToggleDesktop={handleToggleDesktopSidebar}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onNewChat={handleNewChat}
        onRename={handleRename}
        onDelete={handleDelete}
        onTogglePin={handleTogglePin}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      {/* Main Chat View */}
      <ChatContainer
        conversationId={conversationId}
        initialTitle={initialTitle}
        initialMessages={initialMessages}
        selectedModel={selectedModel}
        onModelChange={handleModelChange}
        temperature={temperature}
        isSidebarOpen={isDesktopSidebarOpen}
        onToggleSidebar={handleToggleSidebar}
        onNewChat={handleNewChat}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onConversationCreated={handleConversationCreated}
      />

      {/* Settings Dialog */}
      <SettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        selectedModel={selectedModel}
        onModelChange={handleModelChange}
        temperature={temperature}
        onTemperatureChange={handleTemperatureChange}
        onClearAllConversations={handleClearAll}
      />
      {/* Quick Chat Search Modal (Ctrl/Cmd+K) */}
      <SearchChatsModal
        open={isSearchOpen}
        onOpenChange={setIsSearchOpen}
        conversations={conversations}
        onNewChat={handleNewChat}
      />
    </div>
  );
}
