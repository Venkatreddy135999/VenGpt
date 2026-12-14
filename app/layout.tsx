import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { ClerkWrapper } from "@/components/ClerkWrapper";

export const metadata: Metadata = {
  title: "VenGPT — Intelligent AI Assistant",
  description:
    "VenGPT is a ChatGPT-style conversational assistant with real-time intent detection, RAG knowledge grounding, image generation, file analysis, and multi-tool routing.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-background text-foreground antialiased"
      >
        <ClerkWrapper>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            {children}
          </ThemeProvider>
        </ClerkWrapper>
      </body>
    </html>
  );
}
