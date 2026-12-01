"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { actions, useStore } from "@/lib/store";
import { getSportDef, movementFor } from "@/lib/catalog";
import { useJob } from "@/lib/job";
import { RecentTable } from "@/components/RecentTable";
import { IconUpload } from "@/components/Icons";
import { Loading } from "./common";

export function MovementsView() {
  const s = useStore();
  const job = useJob();
  const router = useRouter();
  const filter = useSearchParams().get("sport");
  const sorted = useMemo(() => [...s.attempts].sort((a, b) => b.createdAt - a.createdAt), [s.attempts]);
  if (!s.hydrated) return <Loading />;
  const sportOf = (a: (typeof sorted)[number]) => a.sport ?? movementFor(a.movementId ?? a.skillId)?.sport ?? "tennis";
  const sports = [...new Set(sorted.map(sportOf))];
  const shown = filter ? sorted.filter((a) => sportOf(a) === filter) : sorted;

  return (
    <main className="flow-page">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <div>
          <h1 className="e-x" style={{ margin: 0, fontSize: "clamp(40px, 6vw, 56px)", lineHeight: 0.92 }}>
            My movements
          </h1>
          <p className="muted" style={{ margin: "8px 0 0", fontSize: 15 }}>
            Every analysis, newest first. Open a report, or compare attempts from its progress page.
          </p>
        </div>
        <Link href="/analyze" className="btn btn-sm">
          <IconUpload size={18} /> New analysis
        </Link>
      </div>
      {sports.length > 1 && (
        <div role="tablist" aria-label="Sport" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" role="tab" className="pill" aria-selected={!filter} onClick={() => router.replace("/movements")}>
            All
          </button>
          {sports.map((id) => (
            <button key={id} type="button" role="tab" className="pill" aria-selected={filter === id} onClick={() => router.replace(`/movements?sport=${id}`)}>
              {getSportDef(id)?.name ?? id}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 && job?.status !== "running" ? (
        <div className="soft-card" style={{ padding: 28, maxWidth: 640, display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="e-x" style={{ fontSize: 32 }}>
            No analyses yet
          </div>
          <p style={{ margin: 0, lineHeight: 1.5 }}>Upload a clip to get measured angles, published reference ranges where we have them, and AI coach feedback.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/analyze" className="btn btn-sm">
              New analysis
            </Link>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => router.push(`/movements/${actions.loadSamples()}/report`)}>
              Load sample serve attempts
            </button>
          </div>
        </div>
      ) : (
        <RecentTable s={s} attempts={shown} job={filter ? null : job} />
      )}
    </main>
  );
}
