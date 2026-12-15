"use client";

import * as React from "react";
import {
  Code2,
  Image as ImageIcon,
  FileText,
  Trophy,
  Lightbulb,
  BookOpen,
  Database,
  MessageSquareDashed,
} from "lucide-react";

interface EmptyChatProps {
  onSelectPrompt: (prompt: string) => void;
  onOpenPromptLibrary?: () => void;
  composerSlot?: React.ReactNode;
  isTemporaryChat?: boolean;
}

const CHATGPT_PILLS = [
  {
    label: "Create image",
    prompt: "Generate a futuristic city at night.",
    icon: ImageIcon,
    iconColor: "text-emerald-500",
  },
  {
    label: "Code",
    prompt: "Write a clean Python binary search function with comments.",
    icon: Code2,
    iconColor: "text-indigo-500",
  },
  {
    label: "Summarize text",
    prompt: "Summarize this message professionally: We are launching our Q4 product roadmap next week with performance upgrades and automated testing.",
    icon: FileText,
    iconColor: "text-amber-500",
  },
  {
    label: "RAG & Architecture",
    prompt: "Explain Next.js App Router Architecture and how RAG works.",
    icon: Database,
    iconColor: "text-teal-500",
  },
  {
    label: "Sports records",
    prompt: "Who has scored the most runs in ODI cricket?",
    icon: Trophy,
    iconColor: "text-yellow-500",
  },
  {
    label: "Get advice",
    prompt: "What is Java polymorphism? Explain with code.",
    icon: Lightbulb,
    iconColor: "text-sky-500",
  },
];

export function EmptyChat({
  onSelectPrompt,
  onOpenPromptLibrary,
  composerSlot,
  isTemporaryChat = false,
}: EmptyChatProps) {
  return (
    <div className="flex-1 flex flex-col justify-between w-full px-3 sm:px-6">
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-3xl mx-auto py-8">
        {isTemporaryChat ? (
          <div className="flex flex-col items-center text-center mb-6 max-w-md animate-in fade-in duration-200">
            <div className="h-11 w-11 rounded-full border border-dashed border-muted-foreground/50 flex items-center justify-center mb-3 text-muted-foreground">
              <MessageSquareDashed className="h-5 w-5" />
            </div>
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-foreground mb-1.5">
              Temporary Chat
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              This chat won&apos;t appear in your sidebar history or update your saved conversations.
            </p>
          </div>
        ) : (
          <h1 className="text-2xl sm:text-[30px] font-semibold tracking-tight mb-6 text-foreground text-center select-none">
            What can I help with?
          </h1>
        )}

        {/* Centered ChatGPT Prompt Composer */}
        {composerSlot && <div className="w-full mb-4">{composerSlot}</div>}

        {/* ChatGPT-style single-wrap horizontal suggestion pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-2xl px-2 select-none">
          {CHATGPT_PILLS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelectPrompt(item.prompt)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-border/80 bg-background hover:bg-muted/70 text-xs font-medium text-foreground/90 transition-all shadow-2xs cursor-pointer active:scale-98"
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${item.iconColor}`} />
                <span>{item.label}</span>
              </button>
            );
          })}

          {onOpenPromptLibrary && (
            <button
              type="button"
              onClick={onOpenPromptLibrary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-border/80 bg-background hover:bg-muted/70 text-xs font-medium text-muted-foreground hover:text-foreground transition-all shadow-2xs cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>More</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Disclaimer matching chatgpt.com */}
      <p className="text-[11px] text-center text-muted-foreground/80 pb-3 select-none">
        VenGPT can make mistakes. Check important info.
      </p>
    </div>
  );
}
