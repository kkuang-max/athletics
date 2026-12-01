"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { actions, FREE_LIMITS, useStore } from "@/lib/store";
import { LIBRARY, getLibraryMovement } from "@/lib/library";
import { getSport } from "@/lib/sports";
import { AnimatedFigure } from "@/components/AnimatedFigure";
import { IconDownload, IconTrash, IconCheck } from "@/components/Icons";
import { Loading } from "./common";

export function ProfileView() {
  const s = useStore();
  const router = useRouter();
  const [goal, setGoal] = useState("");
  const [goalSkill, setGoalSkill] = useState("");
  if (!s.hydrated) return <Loading />;
  const premium = s.profile.plan === "premium";
  const idle = getLibraryMovement("flat-serve")!.motion;

  const download = () => {
    const blob = new Blob([actions.exportData()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `motionmirror-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <main className="page">
      <h1 className="e-x h1">Profile</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        <section className="card" style={{ flex: "1 1 320px", display: "flex", gap: 16, alignItems: "center" }}>
          <div className="stage" style={{ width: 140, height: 180, flex: "none", borderRadius: 20 }}>
            <AnimatedFigure motion={idle} avatar={s.avatar} still height={180} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="e-x" style={{ fontSize: 32, lineHeight: 1 }}>
              {s.avatar.name}
            </div>
            <div className="muted" style={{ fontSize: 14 }}>
              {s.avatar.heightCm} cm · {s.avatar.hand === "r" ? "right" : "left"}-handed
            </div>
            <div className="muted" style={{ fontSize: 14 }}>
              {getSport(s.profile.sport)?.name ?? "Tennis"}
              {s.profile.experience ? ` · ${s.profile.experience.replace("-", " ")}` : ""}
            </div>
            <Link href="/profile/avatar" className="btn btn-sm" style={{ alignSelf: "flex-start", marginTop: 6 }}>
              Edit avatar
            </Link>
          </div>
        </section>

        <section id="goals" className="card" style={{ flex: "2 1 420px", display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 className="label" style={{ margin: 0 }}>
            Technique goals
          </h2>
          {s.techniqueGoals.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 14 }}>No goals yet.</p>}
          {s.techniqueGoals.map((g) => (
            <div key={g.id} className="row-line" style={{ alignItems: "center" }}>
              <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14, textDecoration: g.done ? "line-through" : "none" }}>
                <input type="checkbox" checked={g.done} onChange={() => actions.toggleGoal(g.id)} />
                {g.text}
                {g.skillId && <span className="badge">{LIBRARY.find((m) => m.id === g.skillId)?.name ?? "Custom"}</span>}
              </label>
              <button type="button" aria-label={`Delete goal ${g.text}`} onClick={() => actions.deleteGoal(g.id)} style={{ background: "none", border: 0, color: "var(--muted)" }}>
                <IconTrash size={16} />
              </button>
            </div>
          ))}
          <form
            style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!goal.trim()) return;
              actions.addGoal(goal.trim(), goalSkill || undefined);
              setGoal("");
            }}
          >
            <label htmlFor="goal" className="sr-only">
              New goal
            </label>
            <input id="goal" className="input" style={{ flex: "1 1 220px" }} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. Elbow at shoulder height in trophy" />
            <label htmlFor="goal-skill" className="sr-only">
              Skill
            </label>
            <select id="goal-skill" className="input" value={goalSkill} onChange={(e) => setGoalSkill(e.target.value)}>
              <option value="">Any skill</option>
              {LIBRARY.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-sm">
              Add goal
            </button>
          </form>
        </section>
      </div>

      <section className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="label" style={{ margin: 0 }}>
          Preferences
        </h2>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 14 }}>Default playback speed</span>
          {[0.25, 0.5, 1].map((v) => (
            <button key={v} type="button" className="pill" aria-pressed={s.profile.defaultSpeed === v} onClick={() => actions.updateProfile({ defaultSpeed: v })}>
              {v}×
            </button>
          ))}
        </div>
        <div style={{ fontSize: 14, lineHeight: 1.6 }}>
          <strong>How to read movement labels:</strong> <em>Generated</em> — a curated reference, not a real recording.{" "}
          <em>Estimated from video</em> — reconstructed from footage by pose estimation, with a confidence level; dashed
          limbs are less certain. <em>Retargeted to you</em> — replayed with your avatar&apos;s proportions.
        </div>
      </section>

      <section id="plan" className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h2 className="label" style={{ margin: 0 }}>
            Subscription
          </h2>
          <span className={`badge ${premium ? "badge-yellow" : ""}`}>{premium ? "PREMIUM" : "FREE"}</span>
        </div>
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          {[
            { name: "Free", price: "$0", items: ["Personal avatar", "Basic movement library", `Up to ${FREE_LIMITS.attempts} saved attempts`, `${FREE_LIMITS.references} custom reference`, "3D viewer & comparison"], on: !premium },
            { name: "Premium", price: "$14.99/mo", items: ["Expanded library (kick serve, backhand, smash…)", "Unlimited custom reference uploads", "Unlimited saved attempts", "History, progress and every visualization layer"], on: premium },
          ].map((p) => (
            <div key={p.name} className={p.on ? "dark-card" : "soft-card"} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 20 }}>
              <div className="e-x" style={{ fontSize: 30 }}>
                {p.name} <span className="e-n" style={{ fontStyle: "normal", fontSize: 20, opacity: 0.8 }}>{p.price}</span>
              </div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                {p.items.map((i) => (
                  <li key={i} style={{ display: "flex", gap: 8 }}>
                    <IconCheck size={16} style={{ flex: "none", marginTop: 2 }} /> {i}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className={`btn btn-sm ${premium ? "btn-ghost" : "btn-yellow"}`} onClick={() => actions.updateProfile({ plan: premium ? "free" : "premium" })}>
            {premium ? "Switch to Free" : "Try Premium"}
          </button>
          <span className="muted" style={{ fontSize: 12 }}>Prototype: plans switch instantly, no payment is taken. Pricing is illustrative.</span>
        </div>
      </section>

      <section className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="label" style={{ margin: 0 }}>
          Privacy &amp; data
        </h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
          Your measurements, reconstructions, notes and AI feedback are stored only in this browser. Videos are never stored or
          uploaded: pose tracking runs on your device, and only 8 small still frames plus joint data are sent to the AI coach
          (Anthropic&apos;s Claude) when you ask for feedback.
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {s.attempts.length} attempts · {s.references.length} custom references · {s.techniqueGoals.length} goals
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-sm btn-outline" onClick={download}>
            <IconDownload size={18} /> Download my data
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => {
              if (confirm("Delete your avatar, attempts, references, notes and goals from this device? This can't be undone.")) {
                actions.deleteAll();
                router.push("/");
              }
            }}
          >
            <IconTrash size={18} /> Delete all data
          </button>
        </div>
      </section>
    </main>
  );
}
