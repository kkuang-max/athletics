"use client";

import Link from "next/link";
import { useState } from "react";
import { SPORTS, type Movement } from "@/lib/catalog";
import { getLibraryMovement } from "@/lib/library";
import { rangeFor } from "@/lib/research";
import { useStore } from "@/lib/store";
import { boneLengths, type Avatar } from "@/lib/skeleton";
import { poseAt, retargetMotion } from "@/lib/motion";
import { Figure } from "@/components/Figure";
import { IconSearch } from "@/components/Icons";
import { Loading } from "./common";

export function ExploreView() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [sportId, setSportId] = useState<string | null>(null);
  if (!s.hydrated) return <Loading />;
  const current = sportId ?? (SPORTS.some((x) => x.id === s.profile.sport) ? s.profile.sport : "tennis");
  const query = q.trim().toLowerCase();
  const sports = (current === "all" ? SPORTS : SPORTS.filter((x) => x.id === current))
    .map((sp) => ({ sp, movements: sp.movements.filter((m) => !query || `${m.name} ${sp.name} ${m.model}`.toLowerCase().includes(query)) }))
    .filter((x) => x.movements.length);
  const single = current !== "all" ? SPORTS.find((x) => x.id === current)! : null;

  return (
    <main className="flow-page">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <div style={{ flex: "1 1 520px" }}>
          <h1 className="e-x" style={{ margin: 0, fontSize: "clamp(40px, 6vw, 56px)", lineHeight: 0.92 }}>
            Movement library
          </h1>
          <p className="muted" style={{ margin: "8px 0 0", fontSize: 15, maxWidth: 720, lineHeight: 1.5 }}>
            Pick a sport to see each movement&apos;s technique model, the camera angle it needs and the research behind it.
          </p>
        </div>
        <div style={{ position: "relative", flex: "0 1 360px", width: "100%" }}>
          <span style={{ position: "absolute", left: 16, top: 14, color: "var(--muted)" }}>
            <IconSearch size={18} />
          </span>
          <label htmlFor="lib-search" className="sr-only">
            Search movements
          </label>
          <input id="lib-search" className="input" style={{ width: "100%", paddingLeft: 44, borderRadius: 24 }} placeholder="Search movements" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div role="tablist" aria-label="Sport" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[{ id: "all", name: "All" }, ...SPORTS].map((sp) => (
          <button key={sp.id} type="button" role="tab" className="pill" aria-selected={sp.id === current} onClick={() => setSportId(sp.id)} style={{ height: 40 }}>
            {sp.name}
          </button>
        ))}
      </div>
      {single && (
        <div className="soft-card" style={{ borderRadius: 28, padding: "24px 28px", display: "flex", flexWrap: "wrap", gap: 24, justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ flex: "1 1 520px" }}>
            <div className="eyebrow muted">HOW {single.name.toUpperCase()} IS ANALYSED</div>
            <p style={{ margin: "8px 0 0", fontSize: 15, lineHeight: 1.6, maxWidth: 760 }}>{single.how}</p>
          </div>
          <div style={{ display: "flex", gap: 28 }}>
            <Stat n={single.movements.length} label="movements" />
            <Stat n={single.movements.filter((m) => m.libraryId).length} label="3D models" />
            <Stat n={single.movements.reduce((c, m) => c + m.measures.filter((x) => rangeFor(m.id, x.key)).length, 0)} label="sourced ranges" />
          </div>
        </div>
      )}
      {sports.map(({ sp, movements }) => (
        <section key={sp.id} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="e-x" style={{ fontSize: 30, margin: 0 }}>
            {sp.name} movements
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 24 }}>
            {movements.map((m) => (
              <MovementCard key={m.id} m={m} avatar={s.avatar} />
            ))}
          </div>
        </section>
      ))}
      {sports.length === 0 && <p className="muted">No movements match “{q}”.</p>}
    </main>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div>
      <div className="e-n" style={{ fontSize: 36, lineHeight: 1 }}>
        {n}
      </div>
      <div className="muted" style={{ fontSize: 13 }}>
        {label}
      </div>
    </div>
  );
}

function MovementCard({ m, avatar }: { m: Movement; avatar: Avatar }) {
  const lib = m.libraryId ? getLibraryMovement(m.libraryId) : null;
  const bl = boneLengths(avatar);
  const model = lib ? retargetMotion(lib.motion, avatar, { matchHand: true }) : null;
  const t = lib?.motion.phases.find((p) => p.name === (m.variantOf === "serve" ? "Cocking" : lib.previewPhase))?.t ?? 0;
  const href = `/explore/${encodeURIComponent(m.id)}`;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="stage" style={{ height: 240, borderRadius: 24 }}>
        <span className="tag-dark" style={{ left: 12, top: 12, background: "rgba(255,255,255,0.14)" }}>
          {m.camera}
        </span>
        {model && lib ? (
          <svg viewBox={`-20 ${284 - bl.height * 1.32} 240 ${bl.height * 1.32 + 14}`} style={{ position: "absolute", inset: "30px 0 4px", width: "100%", height: "calc(100% - 34px)" }} aria-hidden="true">
            <ellipse cx="100" cy="284" rx="40" ry="6" fill="#000" opacity="0.2" />
            <Figure pose={poseAt(model.poses, lib.motion.fps, t)} hand={model.hand} height={bl.height} variant="mannequin" racquet={!!lib.motion.implement} />
          </svg>
        ) : (
          <div style={{ position: "absolute", inset: "52px 18px 18px", display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 6 }}>
            <span className="eyebrow" style={{ color: "#FFD60A" }}>
              {m.stages.length} STAGES
            </span>
            <span style={{ fontSize: 13, lineHeight: 1.5, opacity: 0.85 }}>{m.stages.join(" → ")}</span>
          </div>
        )}
      </div>
      <div>
        <div style={{ fontSize: 17, fontWeight: 600 }}>{m.name}</div>
        <div className="muted" style={{ fontSize: 13 }}>
          {m.model}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {lib ? (
          <Link href={href} className="btn btn-sm btn-outline" style={{ flex: 1, padding: 0 }}>
            View model
          </Link>
        ) : (
          <span className="btn btn-sm btn-outline" style={{ flex: 1, padding: 0, opacity: 0.45 }} title="No 3D model for this movement yet; AI feedback still works">
            No model yet
          </span>
        )}
        <Link href={`/analyze/video?movement=${m.id}`} className="btn btn-sm" style={{ flex: 1, padding: 0 }}>
          Analyse mine
        </Link>
      </div>
    </div>
  );
}
