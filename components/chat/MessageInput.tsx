"use client";

import * as React from "react";
import {
  ArrowUp,
  Square,
  Plus,
  Globe,
  Mic,
  MicOff,
  FileText,
  Image as ImageIcon,
  BookOpen,
  X,
  Paperclip,
  Lightbulb,
  Brain,
  AudioLines,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface ChatAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  content: string;
  isImage?: boolean;
}

interface MessageInputProps {
  input: string;
  setInput: (value: string) => void;
  onSubmit: (options?: { webSearch?: boolean; imageMode?: boolean; reasonMode?: boolean; attachments?: ChatAttachment[] }) => void;
  isStreaming: boolean;
  onStop: () => void;
  disabled?: boolean;
  onOpenAttachment?: () => void;
  onOpenVoiceMode?: () => void;
  textareaRefExternal?: React.RefObject<HTMLTextAreaElement | null>;
  hideDisclaimer?: boolean;
  isTemporaryChat?: boolean;
}

const ACCEPTED_TEXT_EXTENSIONS = new Set([
  "txt", "md", "csv", "json", "js", "jsx", "ts", "tsx", "py", "java",
  "c", "cpp", "h", "cs", "go", "rs", "rb", "php", "html", "css",
  "scss", "sql", "xml", "yaml", "yml", "log", "env", "sh", "ps1",
]);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessageInput({
  input,
  setInput,
  onSubmit,
  isStreaming,
  onStop,
  disabled = false,
  onOpenAttachment,
  onOpenVoiceMode,
  textareaRefExternal,
  hideDisclaimer = false,
  isTemporaryChat = false,
}: MessageInputProps) {
  const internalRef = React.useRef<HTMLTextAreaElement>(null);
  const textareaRef = textareaRefExternal || internalRef;
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const imageInputRef = React.useRef<HTMLInputElement>(null);

  const [isWebSearch, setIsWebSearch] = React.useState(false);
  const [isImageMode, setIsImageMode] = React.useState(false);
  const [isReasonMode, setIsReasonMode] = React.useState(false);
  const [isListening, setIsListening] = React.useState(false);
  const [attachments, setAttachments] = React.useState<ChatAttachment[]>([]);
  const [isDragging, setIsDragging] = React.useState(false);
  const recognitionRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        200
      )}px`;
    }
  }, [input, textareaRef]);

  // Clean up speech recognition on unmount
  React.useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const readFileList = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).slice(0, 4);
    for (const file of fileArr) {
      const isImage = file.type.startsWith("image/");
      const ext = file.name.split(".").pop()?.toLowerCase() || "";

      if (isImage) {
        if (file.size > 4 * 1024 * 1024) continue;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          if (!dataUrl) return;
          setAttachments((prev) => [
            ...prev.slice(0, 3),
            {
              id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              size: file.size,
              type: file.type,
              content: dataUrl,
              isImage: true,
            },
          ]);
        };
        reader.readAsDataURL(file);
      } else if (ACCEPTED_TEXT_EXTENSIONS.has(ext) || file.type.startsWith("text/")) {
        if (file.size > 1024 * 1024) continue;
        const textContent = await file.text();
        setAttachments((prev) => [
          ...prev.slice(0, 3),
          {
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            size: file.size,
            type: file.type || "text/plain",
            content: textContent.slice(0, 30000),
            isImage: false,
          },
        ]);
      }
    }
  };

  const handleToggleVoice = () => {
    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      setIsListening(false);
      return;
    }

    if (
      typeof window === "undefined" ||
      !("webkitSpeechRecognition" in window || "SpeechRecognition" in window)
    ) {
      alert("Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.");
      return;
    }

    try {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onstart = () => setIsListening(true);

      recognition.onresult = (event: any) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) {
          setInput(input ? `${input.trim()} ${transcript.trim()}` : transcript.trim());
        }
      };

      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleSend = () => {
    if (!isStreaming && !disabled && (input.trim() || attachments.length > 0)) {
      const currentAttachments = [...attachments];
      setAttachments([]);
      onSubmit({
        webSearch: isWebSearch,
        imageMode: isImageMode,
        reasonMode: isReasonMode,
        attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      readFileList(items);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      readFileList(e.dataTransfer.files);
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const isInputEmpty = !input.trim() && attachments.length === 0;

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-6 pb-3 pt-1">
      {/* Hidden native file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.go,.rs,.html,.css,.sql,.xml,.yaml,.yml,.log"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) readFileList(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) readFileList(e.target.files);
          e.target.value = "";
        }}
      />

      {/* ChatGPT-style rounded prompt container with drag & drop */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative flex flex-col w-full rounded-3xl bg-[#f4f4f4] dark:bg-[#2f2f2f] border shadow-xs transition-all p-2.5 ${
          isDragging
            ? "border-primary ring-2 ring-primary/30 bg-primary/5"
            : "border-transparent focus-within:border-border/80"
        }`}
      >
        {/* Attachment Chips Strip */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-2 pb-2 pt-0.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative flex items-center gap-2 rounded-xl border border-border/80 bg-background px-2.5 py-1.5 text-xs shadow-2xs max-w-[220px]"
              >
                {att.isImage ? (
                  <img
                    src={att.content}
                    alt={att.name}
                    className="h-7 w-7 rounded-md object-cover shrink-0 border border-border"
                  />
                ) : (
                  <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <FileText className="h-3.5 w-3.5" />
                  </div>
                )}
                <div className="flex flex-col min-w-0">
                  <span className="font-medium text-foreground truncate">{att.name}</span>
                  <span className="text-[10px] text-muted-foreground">{formatFileSize(att.size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  className="p-0.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            attachments.length > 0
              ? "Ask a question about your attached file(s)..."
              : isImageMode
              ? "Describe an image to create..."
              : isTemporaryChat
              ? "Ask anything in Temporary Chat..."
              : "Ask anything"
          }
          disabled={disabled}
          rows={1}
          maxLength={8000}
          className="w-full resize-none bg-transparent px-3 pt-1 pb-1 text-[15px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none disabled:opacity-50 min-h-[38px] max-h-[200px]"
          aria-label="Message prompt input"
        />

        <div className="flex items-center justify-between px-1 pt-1.5">
          {/* Left tools: Attachment (+) menu and Web Search toggle */}
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Attach file, image, or browse prompts"
                  aria-label="Add attachment"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 p-1.5">
                <DropdownMenuItem
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-2.5 cursor-pointer py-2"
                >
                  <Paperclip className="h-4 w-4 text-blue-500" />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">Upload File or Code</span>
                    <span className="text-[10px] text-muted-foreground">CSV, JSON, TXT, PY, JS, TS</span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => imageInputRef.current?.click()}
                  className="gap-2.5 cursor-pointer py-2"
                >
                  <ImageIcon className="h-4 w-4 text-purple-500" />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">Upload Image</span>
                    <span className="text-[10px] text-muted-foreground">PNG, JPG, WEBP</span>
                  </div>
                </DropdownMenuItem>
                {onOpenAttachment && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={onOpenAttachment}
                      className="gap-2.5 cursor-pointer py-2"
                    >
                      <BookOpen className="h-4 w-4 text-emerald-500" />
                      <div className="flex flex-col">
                        <span className="text-xs font-medium">Prompt Library</span>
                        <span className="text-[10px] text-muted-foreground">300+ curated personas</span>
                      </div>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* ChatGPT Web Search toggle */}
            <button
              type="button"
              onClick={() => {
                setIsWebSearch((prev) => !prev);
                setIsImageMode(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                isWebSearch
                  ? "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30 shadow-2xs"
                  : "border-border/70 text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/10"
              }`}
              title={isWebSearch ? "Web Search enabled" : "Search the web"}
              aria-label="Toggle web search"
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="text-[11px] font-medium">Search</span>
            </button>

            {/* ChatGPT Reason / Think toggle */}
            <button
              type="button"
              onClick={() => {
                setIsReasonMode((prev) => !prev);
                setIsImageMode(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                isReasonMode
                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 shadow-2xs"
                  : "border-border/70 text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/10"
              }`}
              title={isReasonMode ? "Deep reasoning enabled" : "Think before responding"}
              aria-label="Toggle reasoning mode"
            >
              <Brain className="h-3.5 w-3.5" />
              <span className="text-[11px] font-medium">Reason</span>
            </button>

            {/* ChatGPT Create Image toggle */}
            <button
              type="button"
              onClick={() => {
                setIsImageMode((prev) => !prev);
                setIsWebSearch(false);
                setIsReasonMode(false);
              }}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                isImageMode
                  ? "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30 shadow-2xs"
                  : "border-border/70 text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/10"
              }`}
              title="Create an AI image"
              aria-label="Toggle image creation"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span className="text-[11px] font-medium">Create image</span>
            </button>

            {/* Quick Prompt Persona shortcut */}
            {onOpenAttachment && (
              <button
                type="button"
                onClick={onOpenAttachment}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-border/70 text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/10 transition-all cursor-pointer"
                title="Browse 300+ Prompts & Personas"
                aria-label="Prompt Library"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                <span className="text-[11px] font-medium">Prompts</span>
              </button>
            )}
          </div>

          {/* Right tools: Voice Input and Send/Stop button */}
          <div className="flex items-center gap-1.5 ml-auto">
            {/* Voice Dictation (Mic) */}
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                isListening
                  ? "bg-rose-500/20 text-rose-500 animate-pulse border border-rose-500/30"
                  : "text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/10"
              }`}
              title={isListening ? "Listening... click to stop" : "Voice dictation"}
              aria-label="Voice input"
            >
              {isListening ? (
                <MicOff className="h-4 w-4 text-rose-500" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            {/* Voice Mode + Circular Send / Stop button matching ChatGPT */}
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                title="Stop generating"
                aria-label="Stop response generation"
                className="h-8 w-8 rounded-full bg-foreground text-background flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
              </button>
            ) : isInputEmpty && onOpenVoiceMode ? (
              <button
                type="button"
                onClick={onOpenVoiceMode}
                disabled={disabled}
                title="Use Voice Mode"
                aria-label="Open Voice Mode"
                className="h-8 w-8 rounded-full bg-foreground text-background flex items-center justify-center hover:opacity-90 shadow-2xs active:scale-95 transition-all cursor-pointer"
              >
                <AudioLines className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSend}
                disabled={isInputEmpty || disabled}
                title="Send message"
                aria-label="Send message"
                className={`h-8 w-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isInputEmpty
                    ? "bg-muted-foreground/20 text-muted-foreground/50 cursor-not-allowed"
                    : "bg-foreground text-background hover:opacity-90 shadow-2xs active:scale-95"
                }`}
              >
                <ArrowUp className="h-4 w-4 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      </div>

      {!hideDisclaimer && (
        <p className="text-[11px] text-center text-muted-foreground/80 mt-2 select-none">
          VenGPT can make mistakes. Check important info.
        </p>
      )}
    </div>
  );
}
