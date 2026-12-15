import { ChatAppShell } from "@/components/chat/ChatAppShell";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <ChatAppShell
      initialTitle="New Conversation"
      initialMessages={[]}
    />
  );
}
