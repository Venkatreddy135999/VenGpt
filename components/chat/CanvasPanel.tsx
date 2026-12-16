"use client";

import * as React from "react";
import {
  X,
  Copy,
  Check,
  Download,
  Eye,
  Code2,
  Sparkles,
  Wand2,
  Bug,
  Minimize2,
  MessageSquarePlus,
} from "lucide-react";

export interface CanvasDocument {
  title?: string;
  language?: string;
  content: string;
}

interface CanvasPanelProps {
  document: CanvasDocument;
  onChange: (nextContent: string) => void;
  onClose: () => void;
  onTriggerAiAction: (actionLabel: string, currentContent: string, language?: string) => void;
  isStreaming?: boolean;
}

export function CanvasPanel({
  document: canvasDoc,
  onChange,
  onClose,
  onTriggerAiAction,
  isStreaming = false,
}: CanvasPanelProps) {
  const [copied, setCopied] = React.useState(false);
  const [showPreview, setShowPreview] = React.useState(false);

  const normalizedLang = (canvasDoc.language || "markdown").toLowerCase().trim();
  const isPreviewable = normalizedLang === "html" || normalizedLang === "htm" || normalizedLang === "svg";

  React.useEffect(() => {
    setShowPreview(false);
  }, [canvasDoc.title, canvasDoc.language]);

  const previewSrcDoc = React.useMemo(() => {
    if (!isPreviewable) return "";
    if (normalizedLang === "svg") {
      return `<!DOCTYPE html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff;">${canvasDoc.content}</body></html>`;
    }
    return canvasDoc.content;
  }, [canvasDoc.content, normalizedLang, isPreviewable]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(canvasDoc.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const extMap: Record<string, string> = {
      javascript: "js",
      typescript: "ts",
      python: "py",
      markdown: "md",
      markup: "html",
      html: "html",
      svg: "svg",
      css: "css",
      json: "json",
      sql: "sql",
      java: "java",
    };
    const ext = extMap[normalizedLang] || normalizedLang || "txt";
    const blob = new Blob([canvasDoc.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement("a");
    link.href = url;
    link.download = `vengpt-canvas.${ext}`;
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const lineCount = canvasDoc.content ? canvasDoc.content.split(/\r?\n/).length : 0;

  return (
    <aside className="fixed inset-0 z-40 lg:static lg:z-auto w-full lg:w-[46%] xl:w-[48%] h-full flex flex-col border-l border-border bg-background shadow-xl lg:shadow-none animate-in slide-in-from-right-4 duration-200">
      {/* Canvas Header */}
      <div className="h-14 px-4 border-b border-border flex items-center justify-between shrink-0 bg-muted/20">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-semibold text-foreground truncate">
              {canvasDoc.title || "VenGPT Canvas"}
            </span>
            <span className="text-[11px] text-muted-foreground font-mono">
              {normalizedLang} • {lineCount} lines • {canvasDoc.content.length} chars
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPreviewable && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors cursor-pointer"
            >
              {showPreview ? (
                <>
                  <Code2 className="h-3.5 w-3.5 text-blue-500" />
                  <span>Edit Code</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Preview</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            title="Copy canvas content"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            title="Download file"
            className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close Canvas"
            aria-label="Close Canvas"
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Canvas Editor or Live Preview */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {showPreview && isPreviewable ? (
          <iframe
            title="VenGPT Canvas Live Preview"
            srcDoc={previewSrcDoc}
            sandbox="allow-scripts"
            className="w-full h-full border-0 bg-white"
          />
        ) : (
          <textarea
            value={canvasDoc.content}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={normalizedLang === "markdown" || normalizedLang === "text"}
            className={`w-full h-full flex-1 resize-none bg-transparent p-4 sm:p-5 text-sm text-foreground focus:outline-none leading-relaxed ${
              normalizedLang === "markdown" || normalizedLang === "text"
                ? "font-sans"
                : "font-mono text-[13px]"
            }`}
            aria-label="Canvas document editor"
          />
        )}
      </div>

      {/* ChatGPT Canvas Quick AI Action Bar */}
      <div className="px-4 py-2.5 border-t border-border bg-muted/20 flex items-center gap-2 overflow-x-auto shrink-0">
        <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1 shrink-0 mr-1">
          <Wand2 className="h-3.5 w-3.5 text-primary" />
          AI Edit:
        </span>

        <button
          type="button"
          disabled={isStreaming}
          onClick={() =>
            onTriggerAiAction(
              "Add helpful inline comments and clear documentation to this code/text",
              canvasDoc.content,
              canvasDoc.language
            )
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-background hover:bg-muted text-xs text-foreground transition-colors cursor-pointer shrink-0 disabled:opacity-50"
        >
          <MessageSquarePlus className="h-3 w-3 text-blue-500" />
          <span>Add comments</span>
        </button>

        <button
          type="button"
          disabled={isStreaming}
          onClick={() =>
            onTriggerAiAction(
              "Review for bugs, edge cases, and improve reliability",
              canvasDoc.content,
              canvasDoc.language
            )
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-background hover:bg-muted text-xs text-foreground transition-colors cursor-pointer shrink-0 disabled:opacity-50"
        >
          <Bug className="h-3 w-3 text-amber-500" />
          <span>Fix bugs</span>
        </button>

        <button
          type="button"
          disabled={isStreaming}
          onClick={() =>
            onTriggerAiAction(
              "Make this cleaner, shorter, and more concise while preserving behavior",
              canvasDoc.content,
              canvasDoc.language
            )
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-background hover:bg-muted text-xs text-foreground transition-colors cursor-pointer shrink-0 disabled:opacity-50"
        >
          <Minimize2 className="h-3 w-3 text-emerald-500" />
          <span>Make concise</span>
        </button>

        <button
          type="button"
          disabled={isStreaming}
          onClick={() =>
            onTriggerAiAction(
              "Convert or port this to clean, strongly-typed TypeScript",
              canvasDoc.content,
              canvasDoc.language
            )
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-background hover:bg-muted text-xs text-foreground transition-colors cursor-pointer shrink-0 disabled:opacity-50"
        >
          <Code2 className="h-3 w-3 text-purple-500" />
          <span>To TypeScript</span>
        </button>
      </div>
    </aside>
  );
}
