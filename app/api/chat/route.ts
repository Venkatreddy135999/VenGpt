import { NextRequest, NextResponse } from "next/server";
import { streamText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { db } from "@/lib/db";
import { getAuthUserId } from "@/lib/auth";
import { DEFAULT_SYSTEM_PROMPT, cleanTitleFromMessage } from "@/lib/ai";
import { generateContextualResponse } from "@/lib/conversationalResponder";
import {
  saveMemoryConversation,
  addMemoryMessage,
  syncMemoryMessages,
} from "@/lib/memoryStore";
import { findRelevantKnowledge, formatKnowledgeContext } from "@/lib/dataset";
import { buildRAGContext } from "@/lib/rag/ragEngine";
import { routeUserRequest } from "@/lib/requestRouter";

export const maxDuration = 60;

function createSimulatedStream(content: string) {
  const encoder = new TextEncoder();
  const chunks = content.split(/(\s+)/);
  let i = 0;
  let timer: NodeJS.Timeout | null = null;

  return new ReadableStream({
    start(controller) {
      function push() {
        if (i < chunks.length) {
          try {
            controller.enqueue(encoder.encode(chunks[i]));
            i++;
            timer = setTimeout(push, 15);
          } catch {
            // Client closed stream early
          }
        } else {
          try {
            controller.close();
          } catch {}
        }
      }
      push();
    },
    cancel() {
      if (timer) clearTimeout(timer);
      i = chunks.length;
    },
  });
}

function cleanAiOutput(rawText: string): string {
  // Strip third-party ads or footers if present
  let cleaned = rawText
    .replace(/---\s*\n+\*?\*?Support Pollinations\.AI[\s\S]*$/gi, "")
    .replace(/d\?\?,\s*\*?\*?Ad\*?\*?[\s\S]*$/gi, "")
    .replace(/Powered by Pollinations[\s\S]*$/gi, "")
    .trim();
  return cleaned;
}

async function fetchRealAiResponse(messages: any[], systemPrompt: string, userPrompt: string): Promise<string> {
  const clean = (t: string) => cleanAiOutput(t);

  // 1. Primary: Fast GET query with browser headers & Referer
  try {
    const url = `https://text.pollinations.ai/${encodeURIComponent(userPrompt.slice(0, 450))}?model=openai-fast`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Referer": "https://pollinations.ai/",
      },
      signal: AbortSignal.timeout(9000),
    });

    if (res.ok) {
      const text = await res.text();
      if (text && !text.includes("Free limit reached") && !text.includes("503") && text.length > 5) {
        return clean(text);
      }
    }
  } catch {
    // Continue to POST fallback
  }

  // 2. Secondary: Multi-turn POST payload with recent messages
  try {
    const recentMessages = messages.slice(-4);
    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Referer": "https://pollinations.ai/",
      },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        messages: [
          { role: "system", content: `${systemPrompt} Strict instruction: Provide 100% accurate, factual, comprehensive answers like ChatGPT. No ads.` },
          ...recentMessages,
        ],
        model: "openai-fast",
      }),
    });

    if (res.ok) {
      const text = await res.text();
      if (text && !text.includes("Free limit reached") && !text.includes("503") && text.length > 5) {
        return clean(text);
      }
    }
  } catch {
    // Handled by caller fallback
  }

  throw new Error("Free public gateway temporarily unavailable");
}

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate user
    const userId = (await getAuthUserId()) || "dev_user_local";

    // 2. Parse and validate request
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const {
      conversationId,
      messages,
      model,
      temperature,
      webSearch,
      customInstructions,
      attachments,
      replaceHistory,
      temporaryChat,
    } = body;
    const isTemporary = Boolean(temporaryChat);

    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "At least one message is required." },
        { status: 400 }
      );
    }

    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || typeof lastMessage.content !== "string" || !lastMessage.content.trim()) {
      return NextResponse.json(
        { error: "Message content cannot be empty." },
        { status: 400 }
      );
    }

    const rawUserPrompt = lastMessage.content.trim();

    // Format any attached files into structured context blocks
    let attachmentBlock = "";
    const imageAttachments: Array<{ name: string; content: string }> = [];
    if (Array.isArray(attachments) && attachments.length > 0) {
      const textParts: string[] = [];
      for (const att of attachments) {
        if (!att || !att.name || !att.content) continue;
        if (att.isImage) {
          imageAttachments.push({ name: att.name, content: att.content });
        } else {
          const truncated = String(att.content).slice(0, 24000);
          textParts.push(`--- ATTACHED FILE: ${att.name} ---\n${truncated}\n--- END ATTACHED FILE ---`);
        }
      }
      if (textParts.length > 0) {
        attachmentBlock = `\n\n${textParts.join("\n\n")}`;
      }
    }

    const userPrompt = `${rawUserPrompt}${attachmentBlock}`;

    // 3. Resolve or create conversation (skip persistence in Temporary Chat mode)
    let resolvedConversationId = isTemporary ? `temp-${Date.now()}` : conversationId;
    let conversationTitle = isTemporary ? "Temporary Chat" : "New Conversation";

    if (!isTemporary) {
      try {
        if (conversationId) {
          const existing = await db.conversation.findUnique({
            where: { id: conversationId },
          });

          if (existing && existing.clerkUserId === userId) {
            resolvedConversationId = existing.id;
            conversationTitle = existing.title;
          }
        }

        if (!resolvedConversationId) {
          conversationTitle = cleanTitleFromMessage(rawUserPrompt);
          const created = await db.conversation.create({
            data: {
              clerkUserId: userId,
              title: conversationTitle,
            },
          });
          resolvedConversationId = created.id;
        }

        // Save user message to database
        await db.message.create({
          data: {
            conversationId: resolvedConversationId,
            role: "user",
            content: rawUserPrompt,
          },
        });
      } catch (dbErr) {
        // Fallback in-memory ID if PostgreSQL is not currently connected
        if (!resolvedConversationId) {
          resolvedConversationId = `conv-${Date.now()}`;
          conversationTitle = cleanTitleFromMessage(rawUserPrompt);
        }
      }
    }

    // 4. Format messages for LLM
    const formattedMessages = messages
      .filter((m: { role?: string; content?: string }) => m.role && m.content)
      .map((m: { role: string; content: string }, idx: number, arr: any[]) => ({
        role: (m.role === "assistant" || m.role === "user" ? m.role : "user") as "user" | "assistant",
        content: idx === arr.length - 1 && m.role === "user" ? userPrompt : m.content,
      }));

    // Always keep memoryStore synced (unless Temporary Chat)
    if (!isTemporary) {
      saveMemoryConversation(resolvedConversationId, userId, conversationTitle);
      if (replaceHistory) {
        syncMemoryMessages(
          resolvedConversationId,
          formattedMessages.map((m) => ({
            role: m.role,
            content: m.role === "user" && m.content === userPrompt ? rawUserPrompt : m.content,
          }))
        );
      } else {
        addMemoryMessage(resolvedConversationId, "user", rawUserPrompt);
      }
    }

    const modelName = model || process.env.OPENAI_MODEL || "gpt-4o-mini";
    const apiKey = req.headers.get("x-api-key") || body?.apiKey || process.env.OPENAI_API_KEY;
    const hasLiveKey =
      Boolean(apiKey) &&
      typeof apiKey === "string" &&
      (apiKey.startsWith("sk-") || apiKey.startsWith("gsk_")) &&
      !apiKey.includes("your_openai_api_key");

    // Retrieve relevant knowledge from dataset (RAG Grounding)
    const ragContext = buildRAGContext(rawUserPrompt);
    const relevantKnowledge = findRelevantKnowledge(rawUserPrompt);
    const knowledgeContext = formatKnowledgeContext(relevantKnowledge);

    // Custom Instructions from Settings -> Personalization
    let personalizationContext = "";
    if (customInstructions && typeof customInstructions === "object") {
      const about = typeof customInstructions.aboutUser === "string" ? customInstructions.aboutUser.trim() : "";
      const style = typeof customInstructions.responseStyle === "string" ? customInstructions.responseStyle.trim() : "";
      if (about || style) {
        personalizationContext =
          `\n\n--- USER CUSTOM INSTRUCTIONS ---\n` +
          (about ? `About the user: ${about}\n` : "") +
          (style ? `Preferred response style: ${style}\n` : "") +
          `--- END CUSTOM INSTRUCTIONS ---`;
      }
    }

    const effectiveSystemPrompt = `${DEFAULT_SYSTEM_PROMPT}${personalizationContext}${knowledgeContext}${ragContext}`;

    // 5. If official OPENAI_API_KEY is configured in .env or passed via headers, stream directly via Vercel AI SDK
    if (hasLiveKey && typeof apiKey === "string") {
      const parsedTemp = typeof temperature === "number" ? Math.min(Math.max(temperature, 0), 2) : 0.7;
      const customProvider = createOpenAI({ apiKey });
      const openAiSupportedModels = new Set(["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1", "o1-mini", "o3-mini"]);
      const resolvedModel = openAiSupportedModels.has(modelName) ? modelName : "gpt-4o-mini";

      const result = streamText({
        model: customProvider(resolvedModel),
        system: effectiveSystemPrompt,
        messages: formattedMessages,
        temperature: parsedTemp,
        async onFinish({ text }) {
          if (!isTemporary && text && text.trim().length > 0) {
            addMemoryMessage(resolvedConversationId, "assistant", text);
            try {
              await db.message.create({
                data: {
                  conversationId: resolvedConversationId,
                  role: "assistant",
                  content: text,
                },
              });

              await db.conversation.update({
                where: { id: resolvedConversationId },
                data: { updatedAt: new Date() },
              });
            } catch (saveErr) {
              console.error("Failed to save assistant message:", saveErr);
            }
          }
        },
      });

      const response = result.toTextStreamResponse();
      response.headers.set("X-Conversation-Id", resolvedConversationId);
      response.headers.set("X-Conversation-Title", encodeURIComponent(conversationTitle));
      return response;
    }

    // 6. Central Request Router: Intent Detection -> Specialized Tools (Image, Calculator, RAG)
    const priorHistory = formattedMessages.slice(0, -1);
    const routed = await routeUserRequest(userPrompt, priorHistory, modelName, {
      webSearch: Boolean(webSearch),
    });
    let answerText = routed.outputPayload;

    // If user attached an image without a live vision key, handle cleanly with helpful context
    if (imageAttachments.length > 0 && !routed.toolUsed) {
      const names = imageAttachments.map((img) => `\`${img.name}\``).join(", ");
      answerText =
        `### 🖼️ Image Received (${names})\n\n` +
        `I have received your attached image${imageAttachments.length > 1 ? "s" : ""} for prompt: **"${rawUserPrompt}"**.\n\n` +
        `> **Note:** Full multimodal pixel vision analysis requires an OpenAI API key configured in **Settings → AI Engine → Custom API Key** (or \`OPENAI_API_KEY\` on the server). Once connected, I can inspect screenshots, diagrams, UI mockups, and text inside images directly!`;
    } else if (!routed.toolUsed) {
      // If no specialized computational tool was executed (i.e. questions, code, explanations, writing),
      // query the live AI gateway with fallback to our high-intelligence generative synthesizer
      try {
        const liveAi = await fetchRealAiResponse(formattedMessages, effectiveSystemPrompt, userPrompt);
        if (liveAi && liveAi.length > 5) {
          answerText = liveAi;
        } else {
          answerText = generateContextualResponse(userPrompt, modelName, formattedMessages);
        }
      } catch {
        answerText = generateContextualResponse(userPrompt, modelName, formattedMessages);
      }
    }

    const stream = createSimulatedStream(answerText);

    // Persist assistant message to database if available (skip in Temporary Chat)
    if (!isTemporary) {
      try {
        await db.message.create({
          data: {
            conversationId: resolvedConversationId,
            role: "assistant",
            content: answerText,
          },
        });
        await db.conversation.update({
          where: { id: resolvedConversationId },
          data: { updatedAt: new Date() },
        });
      } catch {}

      addMemoryMessage(resolvedConversationId, "assistant", answerText);
    }

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Conversation-Id": resolvedConversationId,
        "X-Conversation-Title": encodeURIComponent(conversationTitle),
      },
    });
  } catch (error: any) {
    console.error("Chat API route error:", error);

    let message = "An unexpected error occurred while communicating with the AI service.";
    let status = 500;

    if (error?.status === 401 || error?.message?.includes("API key")) {
      message = "Invalid or expired OpenAI API key. Please check your credentials.";
      status = 401;
    } else if (error?.status === 429 || error?.message?.includes("rate limit")) {
      message = "Rate limit reached. Please wait a few moments before trying again.";
      status = 429;
    } else if (error?.message?.includes("quota")) {
      message = "OpenAI quota limit reached. Please review your billing account.";
      status = 402;
    }

    return NextResponse.json({ error: message }, { status });
  }
}
