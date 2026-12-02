import type { Metadata } from "next";
// Self-hosted fonts (bundled from npm) — no Google Fonts fetch at build time.
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/800-italic.css";
import { AppHeader } from "@/components/AppHeader";
import "./globals.css";
import { StorageNotice } from "@/components/StorageNotice";

export const metadata: Metadata = {
  title: { default: "MotionMirror", template: "%s · MotionMirror" },
  description:
    "Upload a video of your technique in any of 15 sports. An AI coach tells you whether it's accurate and what to fix, and your movement is rebuilt on your own avatar.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AppHeader />
        <StorageNotice />
        {children}
      </body>
    </html>
  );
}
