import { AITool, ToolResult, UserRequest } from "./types";

const LANG_CODES: Record<string, { code: string; label: string }> = {
  spanish: { code: "es", label: "Spanish" },
  french: { code: "fr", label: "French" },
  german: { code: "de", label: "German" },
  hindi: { code: "hi", label: "Hindi" },
  telugu: { code: "te", label: "Telugu" },
  tamil: { code: "ta", label: "Tamil" },
  kannada: { code: "kn", label: "Kannada" },
  malayalam: { code: "ml", label: "Malayalam" },
  bengali: { code: "bn", label: "Bengali" },
  marathi: { code: "mr", label: "Marathi" },
  italian: { code: "it", label: "Italian" },
  portuguese: { code: "pt", label: "Portuguese" },
  japanese: { code: "ja", label: "Japanese" },
  korean: { code: "ko", label: "Korean" },
  chinese: { code: "zh", label: "Chinese" },
  arabic: { code: "ar", label: "Arabic" },
  russian: { code: "ru", label: "Russian" },
  dutch: { code: "nl", label: "Dutch" },
  turkish: { code: "tr", label: "Turkish" },
  english: { code: "en", label: "English" },
};

const OFFLINE_PHRASEBOOK: Record<string, Record<string, string>> = {
  hello: { es: "Hola", fr: "Bonjour", de: "Hallo", hi: "नमस्ते (Namaste)", te: "నమస్కారం (Namaskaram)", ja: "こんにちは (Konnichiwa)" },
  "good morning": { es: "Buenos días", fr: "Bonjour", de: "Guten Morgen", hi: "सुप्रभात (Suprabhat)", te: "శుభోదయం (Shubhodayam)", ja: "おはようございます" },
  "thank you": { es: "Gracias", fr: "Merci", de: "Danke schön", hi: "धन्यवाद (Dhanyavaad)", te: "ధన్యవాదాలు (Dhanyavaadalu)", ja: "ありがとうございます" },
  "how are you": { es: "¿Cómo estás?", fr: "Comment allez-vous ?", de: "Wie geht es Ihnen?", hi: "आप कैसे हैं?", te: "మీరు ఎలా ఉన్నారు?", ja: "お元気ですか？" },
};

export class TranslationTool implements AITool {
  getName(): string {
    return "TranslationTool";
  }

  getDescription(): string {
    return "Translates phrases and paragraphs accurately across 20+ global languages.";
  }

  canHandle(request: UserRequest): boolean {
    const lower = request.prompt.toLowerCase().trim();
    return Boolean(
      request.extractedEntities?.targetLanguage ||
        /^(translate|how\s+do\s+you\s+say)\s+.+\s+(to|in|into)\s+[a-z]+/i.test(lower)
    );
  }

  async execute(request: UserRequest): Promise<ToolResult> {
    const prompt = request.prompt.trim();
    const match = prompt.match(/^(?:translate|how\s+do\s+you\s+say)\s+["']?(.+?)["']?\s+(?:to|in|into)\s+([a-z]+)\s*\??$/i);

    const sourceText = match ? match[1].trim() : prompt.replace(/^translate\s*:?\s*/i, "").trim();
    const rawTarget = (match ? match[2] : request.extractedEntities?.targetLanguage || "spanish").toLowerCase();
    const langInfo = LANG_CODES[rawTarget] || { code: rawTarget.slice(0, 2), label: rawTarget };

    // Try live MyMemory Translation API
    try {
      const apiUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(sourceText.slice(0, 500))}&langpair=en|${langInfo.code}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = await res.json();
        const translated = data?.responseData?.translatedText;
        if (translated && !String(translated).includes("MYMEMORY WARNING")) {
          return {
            type: "text",
            content:
              `### 🌐 Translation to ${langInfo.label}\n\n` +
              `**Original:** ${sourceText}\n\n` +
              `**${langInfo.label}:** ${translated}`,
            metadata: { targetLanguage: langInfo.label },
          };
        }
      }
    } catch {}

    // Offline phrasebook fallback for common expressions
    const phraseMatch = OFFLINE_PHRASEBOOK[sourceText.toLowerCase()];
    if (phraseMatch && phraseMatch[langInfo.code]) {
      return {
        type: "text",
        content:
          `### 🌐 Translation to ${langInfo.label}\n\n` +
          `**Original:** ${sourceText}\n\n` +
          `**${langInfo.label}:** ${phraseMatch[langInfo.code]}`,
      };
    }

    return {
      type: "text",
      content:
        `### 🌐 Translation Request (${langInfo.label})\n\n` +
        `To translate **"${sourceText}"** into **${langInfo.label}** with full contextual nuance, please ensure an API key (OpenAI, Groq, or Gemini) is configured in **Settings → AI Model**, or try again when live translation connectivity is available.`,
    };
  }
}
