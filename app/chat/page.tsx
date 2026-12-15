import { ChatAppShell } from "@/components/chat/ChatAppShell";

export const dynamic = "force-dynamic";

export default function NewChatPage() {
  return (
    <ChatAppShell
      initialTitle="New Conversation"
      initialMessages={[]}
    />
  );
}
