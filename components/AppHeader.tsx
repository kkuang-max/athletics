"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconUpload } from "./Icons";

const NAV = [
  { href: "/", label: "Home", match: (p: string) => p === "/" },
  { href: "/explore", label: "Explore", match: (p: string) => p.startsWith("/explore") },
  { href: "/movements", label: "My movements", match: (p: string) => p.startsWith("/movements") || p.startsWith("/analyze") },
  { href: "/progress", label: "My progress", match: (p: string) => p.startsWith("/progress") },
  { href: "/profile", label: "Profile", match: (p: string) => p.startsWith("/profile") },
];

export function AppHeader() {
  const path = usePathname();
  if (path.startsWith("/onboarding")) return null;
  return (
    <header className="app-header no-print">
      <Link href="/" className="e-x" style={{ fontSize: 26, textDecoration: "none" }}>
        MotionMirror
      </Link>
      <nav aria-label="Main" style={{ display: "flex", gap: 28, flex: 1, flexWrap: "wrap" }}>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="nav-link" aria-current={n.match(path) ? "page" : undefined}>
            {n.label}
          </Link>
        ))}
      </nav>
      <Link href="/analyze" className="btn btn-sm">
        <IconUpload size={18} /> New analysis
      </Link>
    </header>
  );
}
