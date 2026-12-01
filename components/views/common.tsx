"use client";

import Link from "next/link";

export function Loading() {
  return (
    <main className="page" aria-busy="true">
      <div className="muted">Loading…</div>
    </main>
  );
}

export function NotFound({ what, href, label }: { what: string; href: string; label: string }) {
  return (
    <main className="page">
      <h1 className="e-x h1">Not found</h1>
      <p className="muted">That {what} doesn&apos;t exist on this device. Data is stored locally in your browser.</p>
      <div>
        <Link href={href} className="btn btn-sm">
          {label}
        </Link>
      </div>
    </main>
  );
}
