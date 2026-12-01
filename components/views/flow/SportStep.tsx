"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SPORTS, getMovement } from "@/lib/catalog";
import { sourcesFor } from "@/lib/research";
import { useStore } from "@/lib/store";
import { PageTitle, Stepper } from "@/components/flow";
import { Loading } from "../common";

export function SportStep() {
  const s = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const pre = getMovement(search.get("movement") ?? "");
  const [sportId, setSportId] = useState<string | null>(pre?.sport ?? search.get("sport"));
  const [movementId, setMovementId] = useState<string | null>(pre?.id ?? null);
  if (!s.hydrated) return <Loading />;
  const sport = SPORTS.find((x) => x.id === (sportId ?? s.profile.sport)) ?? SPORTS[0];
  const movement = sport.movements.find((m) => m.id === movementId) ?? sport.movements[0];
  const srcs = sourcesFor(movement.id);

  return (
    <main className="flow-page">
      <Stepper current={0} />
      <PageTitle
        title="What are you working on?"
        lead="Pick a sport and a movement. This decides how your video is broken into stages and which research we compare you against."
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "flex-start" }}>
        <section style={{ flex: "1 1 420px" }}>
          <h2 className="eyebrow muted" style={{ margin: "0 0 12px" }}>
            SPORT · {SPORTS.length}
          </h2>
          <div role="radiogroup" aria-label="Sport" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
            {SPORTS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                role="radio"
                aria-checked={sp.id === sport.id}
                className="sport-pill"
                onClick={() => {
                  setSportId(sp.id);
                  setMovementId(null);
                }}
              >
                {sp.name}
              </button>
            ))}
          </div>
        </section>
        <section style={{ flex: "1.3 1 480px", display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 className="eyebrow muted" style={{ margin: 0 }}>
            {sport.name.toUpperCase()} · MOVEMENT
          </h2>
          <div role="radiogroup" aria-label={`${sport.name} movement`} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {sport.movements.map((m) => {
              const on = m.id === movement.id;
              return (
                <button key={m.id} type="button" role="radio" aria-checked={on} className="movement-option" onClick={() => setMovementId(m.id)}>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, textAlign: "left" }}>
                    <span style={{ fontSize: 17, fontWeight: 600 }}>{m.name}</span>
                    <span style={{ fontSize: 13, color: "var(--muted)" }}>
                      {m.camera} camera · full body · {m.model}
                    </span>
                  </span>
                  <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>
                    {on ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12l5 5 9-10" />
                      </svg>
                    ) : (
                      "+"
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="soft-card" style={{ display: "flex", gap: 10, fontSize: 13, lineHeight: 1.55, color: "var(--muted)" }}>
            <span aria-hidden="true">ⓘ</span>
            <span>
              Each movement has its own analysis model: {movement.name.toLowerCase()} is split into {movement.stages.length} stages ({movement.stages.join(", ")}).{" "}
              {srcs.length
                ? `Reference ranges come from ${srcs.map((x) => x.short).join("; ")}, and every range shown later cites its source.`
                : "There are no published reference ranges on file for this movement yet, so your feedback comes from measured angles and the AI coach reviewing your video."}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Link href="/" className="btn btn-outline">
              Cancel
            </Link>
            <button type="button" className="btn btn-yellow" onClick={() => router.push(`/analyze/video?movement=${movement.id}`)}>
              Continue to video
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
