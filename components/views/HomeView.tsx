"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { actions, useStore } from "@/lib/store";
import { resolveSkill, relativeDate, attemptSkillName, attemptSportName } from "@/lib/resolve";
import { getSport } from "@/lib/sports";
import { getLibraryMovement } from "@/lib/library";
import { AnimatedFigure } from "@/components/AnimatedFigure";
import { MovementCard } from "@/components/MovementCard";
import { IconCompare, IconUpload } from "@/components/Icons";
import { VERDICT_LABEL } from "@/lib/coach";
import { Loading } from "./common";

export function HomeView() {
  const s = useStore();
  const router = useRouter();
  const [now] = useState(() => Date.now());
  if (!s.hydrated) return <Loading />;
  const hero = getLibraryMovement("flat-serve")!;

  if (!s.profile.onboarded)
    return (
      <main className="page">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "center" }}>
          <div style={{ flex: "1 1 380px", display: "flex", flexDirection: "column", gap: 20 }}>
            <h1 className="e-x" style={{ fontSize: "clamp(56px, 9vw, 104px)", lineHeight: 0.85, margin: 0 }}>
              See yourself do it before you do it
            </h1>
            <p style={{ fontSize: 18, lineHeight: 1.5, margin: 0, maxWidth: 520 }}>
              Upload a video of your technique in any of 15 sports. An AI coach tells you whether it&apos;s accurate and what to
              fix — and your movement is rebuilt on your own avatar so you can explore it from any angle.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href="/onboarding" className="btn btn-yellow e-x" style={{ fontSize: 22 }}>
                Get started
              </Link>
              <Link href="/explore" className="btn btn-outline">
                Browse the library
              </Link>
            </div>
            <p className="muted" style={{ fontSize: 12, margin: 0 }}>
              Your recordings stay on this device. MotionMirror supports your own practice — it doesn&apos;t replace a coach.
            </p>
          </div>
          <div className="stage" style={{ flex: "1 1 360px", height: 520 }}>
            <AnimatedFigure motion={hero.motion} avatar={s.avatar} height={520} />
          </div>
        </div>
        <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          {[
            ["Visualize", "Apply a reference movement to your avatar before practice."],
            ["Get AI feedback", "Upload a video in any of 15 sports — the AI coach says if it's accurate and what to fix."],
            ["Compare", "View actual and desired movement side by side or overlaid."],
            ["Practice", "Apply the fixes, upload another attempt, repeat."],
          ].map(([t, d]) => (
            <div key={t} className="soft-card" style={{ padding: 20 }}>
              <div className="e-x" style={{ fontSize: 30 }}>
                {t}
              </div>
              <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.5 }}>{d}</p>
            </div>
          ))}
        </div>
      </main>
    );

  const last = [...s.attempts].sort((a, b) => b.createdAt - a.createdAt)[0];
  const lastSkill = last ? resolveSkill(last.skillId, s) : null;
  const saved = s.savedMovements.map((id) => resolveSkill(id, s)).filter(Boolean);
  const weekAgo = now - 7 * 86400000;
  const thisWeek = s.attempts.filter((a) => a.createdAt > weekAgo).length;
  const skills = new Set(s.attempts.map((a) => a.skillId)).size;
  const openGoals = s.techniqueGoals.filter((g) => !g.done);

  return (
    <main className="page">
      <div className="title-row">
        <div>
          <div className="label">{getSport(s.profile.sport)?.name ?? "MotionMirror"}</div>
          <h1 className="e-x h1">{s.avatar.name && s.avatar.name !== "You" ? `Hi, ${s.avatar.name}` : "Welcome back"}</h1>
        </div>
        {!s.profile.avatarSaved && (
          <Link href="/profile/avatar?next=/" className="btn btn-sm btn-outline">
            Set up your avatar
          </Link>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        <section style={{ flex: "999 1 560px", minWidth: 0 }}>
          {last ? (
            <div className="stage" style={{ height: 420, display: "flex" }}>
              <div style={{ position: "absolute", inset: 0, opacity: 0.95 }}>
                {last.motion ? (
                  <AnimatedFigure motion={last.motion} avatar={s.avatar} height={420} mirror={false} />
                ) : (
                  <AnimatedFigure motion={hero.motion} avatar={s.avatar} height={420} still />
                )}
              </div>
              <div style={{ position: "relative", padding: 28, display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%" }}>
                <div>
                  <div className="eyebrow" style={{ color: "#FFD60A" }}>
                    CONTINUE PRACTICE
                  </div>
                  <div className="e-x" style={{ fontSize: 48, lineHeight: 0.95 }}>
                    {attemptSkillName(last, s)}
                    <br />
                    Attempt {last.number}
                  </div>
                  <div style={{ fontSize: 13, opacity: 0.8, marginTop: 6 }}>
                    {attemptSportName(last)} · {relativeDate(last.createdAt)}
                  </div>
                  {last.analysis && (
                    <div style={{ marginTop: 14, maxWidth: 420, fontSize: 15, lineHeight: 1.4 }}>
                      <span className="badge badge-yellow" style={{ marginRight: 8 }}>
                        AI: {VERDICT_LABEL[last.analysis.verdict]}
                      </span>
                      {last.analysis.headline}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Link href={`/movements/${last.id}`} className="btn btn-yellow">
                    {last.analysis ? "See feedback" : "Open attempt"}
                  </Link>
                  {lastSkill && last.motion && (
                    <Link href={`/movements/${last.id}/compare`} className="btn" style={{ background: "rgba(255,255,255,.14)" }}>
                      <IconCompare size={18} /> Compare
                    </Link>
                  )}
                  <Link
                    href={lastSkill ? `/movements/upload?skill=${last.skillId}` : `/movements/upload?sport=${last.sport ?? "tennis"}`}
                    className="btn"
                    style={{ background: "rgba(255,255,255,.14)" }}
                  >
                    <IconUpload size={18} /> Upload attempt {last.number + 1}
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="stage" style={{ height: 420, display: "flex" }}>
              <div style={{ position: "absolute", inset: 0 }}>
                <AnimatedFigure motion={hero.motion} avatar={s.avatar} height={420} />
              </div>
              <div style={{ position: "relative", padding: 28, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <div className="eyebrow" style={{ color: "#FFD60A" }}>
                    START HERE
                  </div>
                  <div className="e-x" style={{ fontSize: 48, lineHeight: 0.95 }}>
                    Get feedback on
                    <br />
                    your technique
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Link href="/movements/upload" className="btn btn-yellow">
                    <IconUpload size={18} /> Upload a video
                  </Link>
                  <button
                    type="button"
                    className="btn"
                    style={{ background: "rgba(255,255,255,.14)" }}
                    onClick={() => router.push(`/movements/${actions.loadSamples()}`)}
                  >
                    Try sample attempts
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
        <aside style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", gap: 12 }}>
            {[
              [thisWeek, "attempts this week"],
              [skills, skills === 1 ? "skill practised" : "skills practised"],
            ].map(([n, l]) => (
              <div key={l as string} className="soft-card" style={{ flex: 1 }}>
                <div className="e-n" style={{ fontSize: 44, lineHeight: 1 }}>
                  {n}
                </div>
                <div className="muted" style={{ fontSize: 13 }}>
                  {l}
                </div>
              </div>
            ))}
          </div>
          <div>
            <div className="label" style={{ display: "flex", justifyContent: "space-between" }}>
              Technique goals <Link href="/profile#goals">Edit</Link>
            </div>
            {openGoals.length === 0 ? (
              <p className="muted" style={{ fontSize: 14 }}>
                Set a goal like “elbow up at trophy” to keep your practice focused.
              </p>
            ) : (
              openGoals.slice(0, 4).map((g) => (
                <label key={g.id} className="row-line" style={{ alignItems: "center", cursor: "pointer" }}>
                  <span style={{ fontSize: 14 }}>{g.text}</span>
                  <input type="checkbox" checked={g.done} onChange={() => actions.toggleGoal(g.id)} aria-label={`Mark "${g.text}" done`} />
                </label>
              ))
            )}
          </div>
          <div>
            <div className="label">Recent activity</div>
            {s.attempts.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Nothing yet.</p>}
            {[...s.attempts]
              .sort((a, b) => b.createdAt - a.createdAt)
              .slice(0, 4)
              .map((a) => (
                <Link key={a.id} href={`/movements/${a.id}`} className="row-line" style={{ textDecoration: "none" }}>
                  <span style={{ fontSize: 14 }}>
                    {attemptSkillName(a, s)} · Attempt {a.number}
                  </span>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {relativeDate(a.createdAt)}
                  </span>
                </Link>
              ))}
          </div>
        </aside>
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 className="e-x" style={{ fontSize: 34, margin: 0 }}>
            Saved movements
          </h2>
          <Link href="/explore" className="back-link">
            Explore library →
          </Link>
        </div>
        {saved.length === 0 ? (
          <p className="muted">Save movements from the library to keep them here.</p>
        ) : (
          <div className="grid-cards">
            {saved.map((k) => (
              <MovementCard
                key={k!.id}
                href={`/explore/${k!.id}`}
                title={k!.name}
                meta={k!.category}
                motion={k!.motion}
                avatar={s.avatar}
                stillPhase={k!.previewPhase}
                locked={k!.premium && s.profile.plan !== "premium"}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
