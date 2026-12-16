"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Mic, MicOff, VolumeX, X, AudioLines, Loader2 } from "lucide-react";

interface VoiceModeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVoiceTurn: (transcript: string) => Promise<string>;
}

type VoiceStatus = "idle" | "listening" | "thinking" | "speaking" | "error";

export function VoiceModeModal({
  open,
  onOpenChange,
  onVoiceTurn,
}: VoiceModeModalProps) {
  const [status, setStatus] = React.useState<VoiceStatus>("idle");
  const [userTranscript, setUserTranscript] = React.useState("");
  const [assistantSubtitle, setAssistantSubtitle] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const recognitionRef = React.useRef<any>(null);
  const openRef = React.useRef(open);
  openRef.current = open;

  const stopAllAudio = React.useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }, []);

  const speakResponse = React.useCallback(
    (rawText: string) => {
      if (!openRef.current) return;
      const clean = rawText
        .replace(/<thought>[\s\S]*?<\/thought>/gi, "")
        .replace(/[*_#`~>\[\]\(\)]/g, "")
        .replace(/https?:\/\/\S+/g, "")
        .trim();

      setAssistantSubtitle(clean.slice(0, 260) + (clean.length > 260 ? "..." : ""));

      if (typeof window === "undefined" || !("speechSynthesis" in window) || !clean) {
        setStatus("idle");
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(clean.slice(0, 1200));
        utterance.rate = 1.02;
        utterance.onstart = () => {
          if (openRef.current) setStatus("speaking");
        };
        utterance.onend = () => {
          if (openRef.current) setStatus("idle");
        };
        utterance.onerror = () => {
          if (openRef.current) setStatus("idle");
        };
        setStatus("speaking");
        window.speechSynthesis.speak(utterance);
      } catch {
        setStatus("idle");
      }
    },
    []
  );

  const startListening = React.useCallback(() => {
    stopAllAudio();
    setErrorMsg(null);
    setUserTranscript("");

    if (
      typeof window === "undefined" ||
      !("webkitSpeechRecognition" in window || "SpeechRecognition" in window)
    ) {
      setStatus("error");
      setErrorMsg("Speech recognition requires Chrome, Edge, or Safari.");
      return;
    }

    try {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      let finalCaptured = "";

      recognition.onstart = () => {
        if (openRef.current) setStatus("listening");
      };

      recognition.onresult = (event: any) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalCaptured += piece + " ";
          } else {
            interim += piece;
          }
        }
        const combined = (finalCaptured + interim).trim();
        setUserTranscript(combined);
      };

      recognition.onerror = (event: any) => {
        if (!openRef.current) return;
        if (event?.error === "not-allowed") {
          setErrorMsg("Microphone permission was denied. Please allow mic access.");
          setStatus("error");
        } else {
          setStatus("idle");
        }
      };

      recognition.onend = async () => {
        if (!openRef.current) return;
        const textToSubmit = finalCaptured.trim();
        if (!textToSubmit) {
          setStatus((prev) => (prev === "listening" ? "idle" : prev));
          return;
        }
        setStatus("thinking");
        try {
          const reply = await onVoiceTurn(textToSubmit);
          if (openRef.current && reply) {
            speakResponse(reply);
          } else if (openRef.current) {
            setStatus("idle");
          }
        } catch {
          if (openRef.current) {
            setErrorMsg("Could not reach VenGPT. Tap mic to try again.");
            setStatus("error");
          }
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setErrorMsg("Unable to start microphone.");
      setStatus("error");
    }
  }, [onVoiceTurn, speakResponse, stopAllAudio]);

  React.useEffect(() => {
    if (open) {
      setAssistantSubtitle("");
      startListening();
    } else {
      stopAllAudio();
      setStatus("idle");
      setUserTranscript("");
      setAssistantSubtitle("");
      setErrorMsg(null);
    }
    return () => stopAllAudio();
  }, [open, startListening, stopAllAudio]);

  const orbClasses =
    status === "listening"
      ? "bg-gradient-to-tr from-sky-500 via-blue-500 to-cyan-300 scale-105 shadow-[0_0_60px_rgba(56,189,248,0.55)] animate-pulse"
      : status === "thinking"
      ? "bg-gradient-to-tr from-amber-500 via-orange-400 to-yellow-300 scale-95 shadow-[0_0_50px_rgba(251,191,36,0.45)] animate-spin"
      : status === "speaking"
      ? "bg-gradient-to-tr from-emerald-500 via-teal-400 to-sky-400 scale-110 shadow-[0_0_70px_rgba(52,211,153,0.55)] animate-pulse"
      : status === "error"
      ? "bg-gradient-to-tr from-rose-600 to-red-400 shadow-[0_0_40px_rgba(244,63,94,0.35)]"
      : "bg-gradient-to-tr from-zinc-600 via-zinc-400 to-zinc-200 shadow-lg";

  const statusLabel =
    status === "listening"
      ? "Listening..."
      : status === "thinking"
      ? "Thinking..."
      : status === "speaking"
      ? "Speaking..."
      : status === "error"
      ? "Microphone issue"
      : "Tap mic to speak";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] bg-zinc-950 text-zinc-100 border-zinc-800 p-6 flex flex-col items-center justify-between min-h-[420px]">
        <DialogTitle className="sr-only">VenGPT Voice Mode</DialogTitle>

        <div className="w-full flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400">
            <AudioLines className="h-4 w-4 text-sky-400" />
            <span>VenGPT Voice</span>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">
            {statusLabel}
          </span>
        </div>

        {/* Animated ChatGPT-style Voice Orb */}
        <div className="my-6 flex flex-col items-center gap-5 w-full">
          <div className={`h-36 w-36 rounded-full transition-all duration-500 flex items-center justify-center ${orbClasses}`}>
            {status === "thinking" && <Loader2 className="h-8 w-8 text-zinc-950 animate-spin" />}
          </div>

          <div className="text-center space-y-2 max-w-xs min-h-[56px]">
            {errorMsg ? (
              <p className="text-xs text-rose-400">{errorMsg}</p>
            ) : userTranscript && (status === "listening" || status === "thinking") ? (
              <p className="text-sm text-zinc-200 line-clamp-3">&ldquo;{userTranscript}&rdquo;</p>
            ) : assistantSubtitle ? (
              <p className="text-xs text-zinc-300 line-clamp-3 leading-relaxed">{assistantSubtitle}</p>
            ) : (
              <p className="text-xs text-zinc-400">
                Speak naturally. VenGPT will reply aloud and save the transcript to your chat.
              </p>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4">
          {status === "speaking" ? (
            <button
              type="button"
              onClick={() => {
                stopAllAudio();
                setStatus("idle");
              }}
              className="h-12 w-12 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
              title="Mute / interrupt"
              aria-label="Stop speaking"
            >
              <VolumeX className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (status === "listening") {
                  try {
                    recognitionRef.current?.stop();
                  } catch {}
                } else {
                  startListening();
                }
              }}
              className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                status === "listening"
                  ? "bg-rose-500 hover:bg-rose-600 text-white"
                  : "bg-zinc-100 hover:bg-white text-zinc-950"
              }`}
              title={status === "listening" ? "Stop listening" : "Start speaking"}
              aria-label={status === "listening" ? "Stop listening" : "Start speaking"}
            >
              {status === "listening" ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              onOpenChange(false);
            }}
            className="h-12 w-12 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
            title="End Voice Mode"
            aria-label="Close Voice Mode"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
