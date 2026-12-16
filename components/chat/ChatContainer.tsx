"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { MessageList, MessageItem } from "@/components/chat/MessageList";
import { MessageInput, ChatAttachment } from "@/components/chat/MessageInput";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { PromptLibraryModal } from "@/components/chat/PromptLibraryModal";
import { CanvasPanel, CanvasDocument } from "@/components/chat/CanvasPanel";
import { VoiceModeModal } from "@/components/chat/VoiceModeModal";
import { AlertCircle, X } from "lucide-react";

interface ChatContainerProps {
  conversationId?: string;
  initialTitle?: string;
  initialMessages?: MessageItem[];
  selectedModel: string;
  onModelChange?: (model: string) => void;
  temperature: number;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  onConversationCreated?: (id: string, title: string) => void;
}

export function ChatContainer({
  conversationId,
  initialTitle = "New Conversation",
  initialMessages = [],
  selectedModel,
  onModelChange,
  temperature,
  isSidebarOpen = true,
  onToggleSidebar,
  onNewChat,
  onOpenSettings,
  onConversationCreated,
}: ChatContainerProps) {
  const router = useRouter();
  const [messages, setMessages] = React.useState<MessageItem[]>(initialMessages);
  const [input, setInput] = React.useState("");
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [streamingContent, setStreamingContent] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState(initialTitle);
  const [isPromptLibraryOpen, setIsPromptLibraryOpen] = React.useState(false);
  const [isVoiceModeOpen, setIsVoiceModeOpen] = React.useState(false);
  const [isTemporaryChat, setIsTemporaryChat] = React.useState(false);
  const [canvasDoc, setCanvasDoc] = React.useState<CanvasDocument | null>(null);

  const abortControllerRef = React.useRef<AbortController | null>(null);
  const activeConversationIdRef = React.useRef<string | undefined>(conversationId);

  // Sync state if conversationId or initialMessages change from route navigation,
  // with localStorage fallback if server restarted / memoryStore cleared
  React.useEffect(() => {
    activeConversationIdRef.current = conversationId;
    setError(null);

    if (initialMessages.length > 0) {
      setMessages(initialMessages);
      setTitle(initialTitle);
      return;
    }

    if (conversationId && typeof window !== "undefined") {
      try {
        const cachedRaw = localStorage.getItem(`vengpt_local_messages_${conversationId}`);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed?.messages) && parsed.messages.length > 0) {
            setMessages(parsed.messages);
            if (parsed.title) setTitle(parsed.title);
            return;
          }
        }
      } catch {}
    }

    setMessages(initialMessages);
    setTitle(initialTitle);
  }, [conversationId, initialMessages, initialTitle]);

  // Mirror messages in localStorage for persistent survival across reloads
  React.useEffect(() => {
    const activeId = activeConversationIdRef.current;
    if (!isTemporaryChat && activeId && messages.length > 0 && typeof window !== "undefined") {
      try {
        localStorage.setItem(
          `vengpt_local_messages_${activeId}`,
          JSON.stringify({ title, messages })
        );
      } catch {}
    }
  }, [messages, title, isTemporaryChat]);

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (streamingContent) {
      setMessages((prev) => [
        ...prev,
        {
          id: `interrupted-${Date.now()}`,
          role: "assistant",
          content: streamingContent,
        },
      ]);
    }
    setStreamingContent("");
    setIsStreaming(false);
  };

  const handleToggleTemporaryChat = () => {
    if (isStreaming) return;
    setIsTemporaryChat((prev) => {
      const next = !prev;
      setMessages([]);
      setInput("");
      setError(null);
      activeConversationIdRef.current = undefined;
      if (next && typeof window !== "undefined") {
        window.history.replaceState(null, "", "/");
      }
      return next;
    });
  };

  const sendMessage = async (
    overridePrompt?: string,
    options?: {
      webSearch?: boolean;
      imageMode?: boolean;
      reasonMode?: boolean;
      attachments?: ChatAttachment[];
      overrideHistory?: MessageItem[];
      replaceHistory?: boolean;
    }
  ) => {
    let rawText = (overridePrompt ?? input).trim();
    if (options?.imageMode && rawText && !/^(create|generate|draw|paint)\s+/i.test(rawText)) {
      rawText = `Generate an image of ${rawText}`;
    }
    const attachedFiles = options?.attachments || [];
    if ((!rawText && attachedFiles.length === 0) || isStreaming) return;

    const displayPrompt =
      attachedFiles.length > 0
        ? `${attachedFiles.map((a) => `📎 ${a.name}`).join("  ")}\n${rawText || "Analyze the attached file(s)."}`
        : rawText;

    const apiPromptText = rawText || `Please analyze the attached file(s): ${attachedFiles.map((a) => a.name).join(", ")}`;

    setError(null);
    if (!overridePrompt) {
      setInput("");
    }

    const userMessage: MessageItem = {
      id: `user-${Date.now()}`,
      role: "user",
      content: displayPrompt,
    };

    const baseHistory = options?.overrideHistory ?? messages;
    const newMessages = [...baseHistory, userMessage];
    setMessages(newMessages);
    setIsStreaming(true);
    setStreamingContent("");

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let customKey: string | undefined;
      let customInstructions: { aboutUser?: string; responseStyle?: string } | undefined;
      if (typeof window !== "undefined") {
        customKey = localStorage.getItem("vengpt_custom_api_key") || undefined;
        try {
          const rawCI = localStorage.getItem("vengpt_custom_instructions");
          if (rawCI) customInstructions = JSON.parse(rawCI);
        } catch {}
      }

      const apiMessages = newMessages.map((m, idx) => ({
        role: m.role,
        content: idx === newMessages.length - 1 ? apiPromptText : m.content,
      }));

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(customKey ? { "x-api-key": customKey } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: activeConversationIdRef.current,
          messages: apiMessages,
          model: selectedModel,
          temperature,
          webSearch: options?.webSearch,
          reasonMode: options?.reasonMode,
          attachments: attachedFiles.map((a) => ({
            name: a.name,
            type: a.type,
            content: a.content,
            isImage: a.isImage,
          })),
          customInstructions,
          replaceHistory: options?.replaceHistory,
          temporaryChat: isTemporaryChat,
          apiKey: customKey,
        }),
      });

      if (!response.ok) {
        let errMessage = "Failed to communicate with VenGPT.";
        try {
          const errData = await response.json();
          if (errData?.error) errMessage = errData.error;
        } catch {}
        setError(errMessage);
        setIsStreaming(false);
        setStreamingContent("");
        return;
      }

      // Check headers for new conversation ID
      const returnedConvId = response.headers.get("X-Conversation-Id");
      const returnedTitleEncoded = response.headers.get("X-Conversation-Title");
      const returnedTitle = returnedTitleEncoded
        ? decodeURIComponent(returnedTitleEncoded)
        : undefined;

      if (!isTemporaryChat && returnedConvId && returnedConvId !== activeConversationIdRef.current) {
        activeConversationIdRef.current = returnedConvId;
        if (returnedTitle) setTitle(returnedTitle);
        if (onConversationCreated) {
          onConversationCreated(returnedConvId, returnedTitle || "New Conversation");
        }
        // Seamlessly update browser URL without full reload
        window.history.replaceState(null, "", `/chat/${returnedConvId}`);
      }

      if (!response.body) {
        setError("No response body received from server.");
        setIsStreaming(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        accumulated += chunk;
        setStreamingContent(accumulated);
      }

      if (accumulated.trim()) {
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content: accumulated,
          },
        ]);
      }
      return accumulated;
    } catch (err: any) {
      if (err.name === "AbortError") {
        // Handled cleanly in handleStop
        return "";
      }
      setError(err?.message || "An unexpected error occurred.");
      return "";
    } finally {
      setIsStreaming(false);
      setStreamingContent("");
      abortControllerRef.current = null;
    }
  };

  const handleRegenerateLast = async () => {
    if (messages.length === 0 || isStreaming) return;

    // Remove last assistant message
    const trimmed = [...messages];
    if (trimmed[trimmed.length - 1]?.role === "assistant") {
      trimmed.pop();
    }
    if (trimmed.length === 0) return;

    const lastUserMessage = trimmed[trimmed.length - 1];
    if (lastUserMessage?.role !== "user") return;

    const prior = trimmed.slice(0, trimmed.length - 1);
    await sendMessage(lastUserMessage.content, {
      overrideHistory: prior,
      replaceHistory: true,
    });
  };

  const handleEditMessage = async (messageId: string, newContent: string) => {
    if (isStreaming) return;
    const targetIdx = messages.findIndex((m) => m.id === messageId);
    if (targetIdx === -1) return;

    const prior = messages.slice(0, targetIdx);
    await sendMessage(newContent, {
      overrideHistory: prior,
      replaceHistory: true,
    });
  };

  const handleExport = (format: "markdown" | "json") => {
    if (messages.length === 0) return;
    const sanitizedTitle = (title || "conversation")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const ext = format === "markdown" ? "md" : "json";
    const filename = `${sanitizedTitle || "chat"}-${new Date().toISOString().slice(0, 10)}.${ext}`;
    const mimeType = format === "markdown" ? "text/markdown;charset=utf-8" : "application/json;charset=utf-8";

    let content = "";
    if (format === "markdown") {
      content = `# ${title || "VenGPT Conversation"}\n\n` +
        `*Exported on ${new Date().toLocaleString()}*\n\n---\n\n` +
        messages
          .map(
            (m) =>
              `### ${m.role === "user" ? "User" : "VenGPT"}\n\n${m.content}\n\n---\n`
          )
          .join("\n");
    } else {
      content = JSON.stringify(
        {
          title,
          exportedAt: new Date().toISOString(),
          model: selectedModel,
          messages,
        },
        null,
        2
      );
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col flex-1 h-screen overflow-hidden bg-background">
      {/* Header */}
      <ChatHeader
        title={title}
        modelName={selectedModel}
        onModelChange={onModelChange}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={onToggleSidebar}
        onNewChat={onNewChat}
        onOpenSettings={onOpenSettings}
        onOpenPromptLibrary={() => setIsPromptLibraryOpen(true)}
        onExport={handleExport}
        hasMessages={messages.length > 0}
        isTemporaryChat={isTemporaryChat}
        onToggleTemporaryChat={handleToggleTemporaryChat}
      />

      {/* Main chat + optional Canvas split pane */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {/* Temporary Chat Active Banner */}
          {isTemporaryChat && messages.length > 0 && (
            <div className="mx-auto mt-1 px-3 py-1 rounded-full border border-dashed border-border bg-muted/40 text-[11px] text-muted-foreground select-none">
              Temporary Chat — not saved to history
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="mx-4 mt-3 p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center justify-between animate-in fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                onClick={() => setError(null)}
                className="p-1 hover:opacity-70 rounded cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Main chat viewport */}
          <main className="flex-1 flex flex-col overflow-hidden relative">
            {messages.length === 0 && !isStreaming ? (
              <EmptyChat
                onSelectPrompt={(prompt) => sendMessage(prompt)}
                onOpenPromptLibrary={() => setIsPromptLibraryOpen(true)}
                isTemporaryChat={isTemporaryChat}
                composerSlot={
                  <MessageInput
                    input={input}
                    setInput={setInput}
                    onSubmit={(opts) => sendMessage(undefined, opts)}
                    isStreaming={isStreaming}
                    onStop={handleStop}
                    disabled={isStreaming}
                    onOpenAttachment={() => setIsPromptLibraryOpen(true)}
                    onOpenVoiceMode={() => setIsVoiceModeOpen(true)}
                    hideDisclaimer={true}
                    isTemporaryChat={isTemporaryChat}
                  />
                }
              />
            ) : (
              <MessageList
                messages={messages}
                isStreaming={isStreaming}
                streamingContent={streamingContent}
                onRegenerateLast={handleRegenerateLast}
                onEditMessage={handleEditMessage}
                onFollowUp={(followUpPrompt) => sendMessage(followUpPrompt)}
                onOpenCanvas={(doc) => setCanvasDoc(doc)}
              />
            )}
          </main>

          {/* Bottom Multiline Input box (active conversation view) */}
          {(messages.length > 0 || isStreaming) && (
            <MessageInput
              input={input}
              setInput={setInput}
              onSubmit={(opts) => sendMessage(undefined, opts)}
              isStreaming={isStreaming}
              onStop={handleStop}
              disabled={isStreaming}
              onOpenAttachment={() => setIsPromptLibraryOpen(true)}
              onOpenVoiceMode={() => setIsVoiceModeOpen(true)}
              isTemporaryChat={isTemporaryChat}
            />
          )}
        </div>

        {/* ChatGPT Canvas Split-Pane Editor */}
        {canvasDoc && (
          <CanvasPanel
            document={canvasDoc}
            onChange={(nextContent) =>
              setCanvasDoc((prev) => (prev ? { ...prev, content: nextContent } : null))
            }
            onClose={() => setCanvasDoc(null)}
            isStreaming={isStreaming}
            onTriggerAiAction={(instruction, content, language) => {
              const langTag = language || "text";
              sendMessage(`${instruction}:\n\n\`\`\`${langTag}\n${content}\n\`\`\``);
            }}
          />
        )}
      </div>

      {/* Prompt Library & Dataset Modal */}
      <PromptLibraryModal
        open={isPromptLibraryOpen}
        onOpenChange={setIsPromptLibraryOpen}
        onSelectPrompt={(selectedPrompt) => {
          setInput(selectedPrompt);
        }}
      />

      {/* ChatGPT Voice Mode Overlay */}
      <VoiceModeModal
        open={isVoiceModeOpen}
        onOpenChange={setIsVoiceModeOpen}
        onVoiceTurn={async (transcript) => {
          const reply = await sendMessage(transcript);
          return reply || "";
        }}
      />
    </div>
  );
}
