"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Settings, X, Sparkles, PanelLeft, SquarePen, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConversationList } from "@/components/sidebar/ConversationList";
import { ConversationItemData } from "@/components/sidebar/ConversationItem";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { UserButton, SignedIn, SignedOut, SignInButton } from "@/components/auth/AuthControls";

interface SidebarProps {
  conversations: ConversationItemData[];
  activeId?: string;
  isDesktopOpen?: boolean;
  onToggleDesktop?: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onRename: (id: string, newTitle: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onTogglePin?: (id: string) => void;
  onOpenSettings: () => void;
  onOpenSearch?: () => void;
}

export function Sidebar({
  conversations,
  activeId,
  isDesktopOpen = true,
  onToggleDesktop,
  isOpenMobile,
  onCloseMobile,
  onNewChat,
  onRename,
  onDelete,
  onTogglePin,
  onOpenSettings,
  onOpenSearch,
}: SidebarProps) {
  const content = (
    <div className="flex flex-col h-full bg-[hsl(var(--sidebar-bg))] border-r border-border w-64 sm:w-68 shrink-0 select-none">
      {/* Header / Brand & Top Actions matching ChatGPT */}
      <div className="p-3 flex items-center justify-between">
        <Button
          variant="ghost"
          size="iconSm"
          onClick={() => {
            if (onToggleDesktop) onToggleDesktop();
            onCloseMobile();
          }}
          title="Close sidebar"
          aria-label="Close sidebar"
          className="text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <PanelLeft className="h-4.5 w-4.5" />
        </Button>

        <Link
          href="/"
          className="flex items-center gap-1.5 font-semibold text-foreground text-sm px-1.5 py-1 rounded-lg hover:bg-muted/60 transition-colors"
        >
          <div className="h-5 w-5 rounded-full bg-foreground text-background flex items-center justify-center">
            <Sparkles className="h-3 w-3" />
          </div>
          <span className="font-semibold tracking-tight text-sm">VenGPT</span>
        </Link>

        {/* New Chat icon button */}
        <Button
          variant="ghost"
          size="iconSm"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          title="New chat (Ctrl+Shift+O)"
          aria-label="New chat"
          className="text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <SquarePen className="h-4.5 w-4.5" />
        </Button>
      </div>

      {/* ChatGPT Quick Navigation Actions */}
      {onOpenSearch && (
        <div className="px-3 pb-1.5 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              onOpenSearch();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 font-medium">
              <Search className="h-3.5 w-3.5" />
              <span>Search chats</span>
            </span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/70 border border-border/60">
              Ctrl+K
            </kbd>
          </button>
        </div>
      )}

      {/* Conversations List with Search and Temporal Grouping */}
      <ConversationList
        conversations={conversations}
        activeId={activeId}
        onRename={onRename}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onSelect={onCloseMobile}
      />

      {/* Footer / Account / Settings */}
      <div className="p-2.5 border-t border-border mt-auto bg-muted/20 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <SignedIn>
            <UserButton
              appearance={{
                elements: {
                  userButtonAvatarBox: "h-7 w-7",
                },
              }}
            />
          </SignedIn>
          <SignedOut>
            <SignInButton mode="modal">
              <Button variant="outline" size="sm" className="text-xs h-7 px-2">
                Sign In
              </Button>
            </SignInButton>
          </SignedOut>

          <div className="truncate text-xs font-medium text-foreground">
            My Workspace
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="iconSm"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Settings"
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      {isDesktopOpen && (
        <aside className="hidden md:block h-screen shrink-0 animate-in slide-in-from-left-2 duration-150">
          {content}
        </aside>
      )}

      {/* Mobile drawer with backdrop */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 flex-1 max-w-xs w-full animate-in slide-in-from-left duration-200">
            {content}
          </div>
        </div>
      )}
    </>
  );
}
