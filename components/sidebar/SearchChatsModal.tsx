"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Search, MessageSquare, SquarePen } from "lucide-react";
import { ConversationItemData } from "@/components/sidebar/ConversationItem";
import { formatDate } from "@/lib/utils";

interface SearchChatsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversations: ConversationItemData[];
  onNewChat: () => void;
}

export function SearchChatsModal({
  open,
  onOpenChange,
  conversations,
  onNewChat,
}: SearchChatsModalProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations.slice(0, 20);
    return conversations.filter((c) => c.title.toLowerCase().includes(q)).slice(0, 20);
  }, [conversations, query]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [filtered.length]);

  const handleSelect = (id: string) => {
    onOpenChange(false);
    router.push(`/chat/${id}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[selectedIndex]) {
      e.preventDefault();
      handleSelect(filtered[selectedIndex].id);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px] p-0 overflow-hidden gap-0">
        <DialogTitle className="sr-only">Search chats</DialogTitle>

        {/* Search input header */}
        <div className="flex items-center px-4 py-3 border-b border-border gap-3">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search chats..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-muted text-muted-foreground border border-border">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[340px] overflow-y-auto p-2 space-y-1">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onNewChat();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <SquarePen className="h-4 w-4 text-primary" />
            <span>New chat</span>
          </button>

          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              {query ? "No conversations match your search." : "No saved conversations yet."}
            </div>
          ) : (
            <div className="pt-1">
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {query ? "Matching chats" : "Recent chats"}
              </div>
              {filtered.map((conv, idx) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleSelect(conv.id)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                    idx === selectedIndex ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MessageSquare className="h-4 w-4 shrink-0 opacity-70" />
                    <span className="text-xs font-medium text-foreground truncate">
                      {conv.title}
                    </span>
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {formatDate(conv.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
