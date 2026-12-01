import type { Metadata } from "next";
import { Inter, Barlow_Condensed } from "next/font/google";
import { AppHeader } from "@/components/AppHeader";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["600", "800"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: { default: "MotionMirror", template: "%s · MotionMirror" },
  description:
    "See yourself doing it before you do it. Preview reference movements on your own avatar, reconstruct your attempts from video, and compare the two.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${barlow.variable}`}>
      <body>
        <AppHeader />
        {children}
      </body>
    </html>
  );
}
