"use client";

import Link from "next/link";
import { useState } from "react";
import { CATEGORIES, LIBRARY, type Category } from "@/lib/library";
import { useStore } from "@/lib/store";
import { MovementCard } from "@/components/MovementCard";
import { IconSearch, IconUpload } from "@/components/Icons";
import { Loading } from "./common";
import { SPORTS, getSport } from "@/lib/sports";

export function ExploreView() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | "All">("All");
  const [sportId, setSportId] = useState<string | null>(null);
  if (!s.hydrated) return <Loading />;
  const sport = getSport(sportId ?? s.profile.sport) ?? SPORTS[0];
  const sportTabs = (
    <div role="tablist" aria-label="Sport" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {SPORTS.map((sp) => (
        <button key={sp.id} type="button" role="tab" className="pill" aria-selected={sp.id === sport.id} onClick={() => setSportId(sp.id)} style={{ flex: "none" }}>
          {sp.name}
        </button>
      ))}
    </div>
  );
  if (sport.id !== "tennis") {
    const skills = sport.skills.filter((k) => k.toLowerCase().includes(q.trim().toLowerCase()));
    return (
      <main className="page">
        <div className="title-row">
          <div>
            <div className="label">{SPORTS.length} sports · AI technique feedback</div>
            <h1 className="e-x h1">Explore</h1>
          </div>
          <Link href={`/movements/upload?sport=${sport.id}`} className="btn btn-sm">
            <IconUpload size={18} /> Upload a {sport.name.toLowerCase()} video
          </Link>
        </div>
        {sportTabs}
        <div style={{ position: "relative", maxWidth: 420 }}>
          <span style={{ position: "absolute", left: 14, top: 14, color: "var(--muted)" }}>
            <IconSearch size={20} />
          </span>
          <label htmlFor="search" className="sr-only">
            Search skills
          </label>
          <input id="search" className="input" style={{ width: "100%", paddingLeft: 44, borderRadius: 24 }} placeholder={`Search ${sport.name.toLowerCase()} skills`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 14, maxWidth: 680, lineHeight: 1.5 }}>
          Pick a skill and upload a clip of yourself. The AI coach tells you whether your technique is accurate and what to fix, and your
          movement is reconstructed on your avatar. {sport.filming}
        </p>
        <div className="grid-cards">
          {skills.map((k) => (
            <Link
              key={k}
              href={`/movements/upload?sport=${sport.id}&name=${encodeURIComponent(k)}`}
              style={{ textDecoration: "none", display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div className="stage" style={{ height: 180, borderRadius: 24, padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <span className="eyebrow" style={{ color: "#FFD60A" }}>
                  {sport.name.toUpperCase()}
                </span>
                <span className="e-x" style={{ fontSize: 34, lineHeight: 0.95 }}>
                  {k}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                <IconUpload size={16} /> Upload for AI feedback
              </div>
            </Link>
          ))}
        </div>
        {skills.length === 0 && <p className="muted">No skills match “{q}”.</p>}
      </main>
    );
  }
  const match = (name: string, c: Category, extra = "") =>
    (cat === "All" || c === cat) && `${name} ${c} ${extra}`.toLowerCase().includes(q.trim().toLowerCase());
  const items = LIBRARY.filter((m) => match(m.name, m.category, m.summary));
  const refs = s.references.filter((r) => match(r.name, r.category));

  return (
    <main className="page">
      <div className="title-row">
        <div>
          <div className="label">{SPORTS.length} sports · tennis has a 3D reference library</div>
          <h1 className="e-x h1">Explore</h1>
        </div>
        <Link href="/explore/upload" className="btn btn-sm btn-outline">
          <IconUpload size={18} /> Upload a reference
        </Link>
      </div>
      {sportTabs}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 420 }}>
          <span style={{ position: "absolute", left: 14, top: 14, color: "var(--muted)" }}>
            <IconSearch size={20} />
          </span>
          <label htmlFor="search" className="sr-only">
            Search movements
          </label>
          <input id="search" className="input" style={{ width: "100%", paddingLeft: 44, borderRadius: 24 }} placeholder="Search movements" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div role="tablist" aria-label="Category" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["All", ...CATEGORIES] as const).map((c) => (
            <button key={c} type="button" role="tab" className="pill" aria-selected={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {refs.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 className="label" style={{ margin: 0 }}>
            Your references
          </h2>
          <div className="grid-cards">
            {refs.map((r) => (
              <MovementCard key={r.id} href={`/explore/${r.id}`} title={r.name} meta={`${r.category} · uploaded`} motion={r.motion} avatar={s.avatar} badge="ESTIMATED" />
            ))}
          </div>
        </section>
      )}

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="label" style={{ margin: 0 }}>
          Curated library · shown on your avatar
        </h2>
        {items.length === 0 ? (
          <p className="muted">No movements match “{q}”.</p>
        ) : (
          <div className="grid-cards">
            {items.map((m) => (
              <MovementCard
                key={m.id}
                href={`/explore/${m.id}`}
                title={m.name}
                meta={`${m.category} · ${m.level}`}
                motion={m.motion}
                avatar={s.avatar}
                stillPhase={m.previewPhase}
                locked={m.premium && s.profile.plan !== "premium"}
              />
            ))}
          </div>
        )}
      </section>
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>
        Library movements are generated references — one way to perform each skill, retargeted to your body proportions. Hover a card to play it.
        Pick another sport above to upload a video for AI feedback.
      </p>
    </main>
  );
}
