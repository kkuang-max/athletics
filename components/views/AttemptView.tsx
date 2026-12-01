"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { actions, useStore, type Attempt, type State } from "@/lib/store";
import { resolveSkill, relativeDate, attemptSkillName, attemptSportName } from "@/lib/resolve";
import { getSport } from "@/lib/sports";
import { poseSummary, referenceSummary, requestAnalysis } from "@/lib/coachClient";
import { MovementStudio } from "@/components/MovementStudio";
import { CoachPanel } from "@/components/CoachPanel";
import { IconCompare, IconTrash, IconUpload } from "@/components/Icons";
import { Loading, NotFound } from "./common";

function rerun(attempt: Attempt, s: State) {
  return async () => {
    const reference = resolveSkill(attempt.skillId, s);
    const frames = (attempt.frames ?? []).map((f) => ({ t: f.t, dataUrl: f.src }));
    const analysis = await requestAnalysis({
      sport: getSport(attempt.sport ?? "tennis")?.name ?? "Tennis",
      skill: attemptSkillName(attempt, s),
      level: s.profile.experience,
      hand: s.avatar.hand,
      frames,
      pose: attempt.motion ? poseSummary(attempt.motion, s.avatar, frames.length ? frames.map((f) => f.t) : [0, 0.5, 1, 1.5], attempt.confidence, attempt.issues) : null,
      reference: attempt.motion && reference ? referenceSummary(attempt.motion, reference.motion, reference.name, s.avatar) : null,
    });
    actions.setAnalysis(attempt.id, { analysis });
  };
}

export function AttemptView({ id }: { id: string }) {
  const s = useStore();
  const router = useRouter();
  const [note, setNote] = useState("");
  if (!s.hydrated) return <Loading />;
  const attempt = s.attempts.find((a) => a.id === id);
  if (!attempt) return <NotFound what="attempt" href="/movements" label="My movements" />;
  const skill = resolveSkill(attempt.skillId, s);
  const name = attemptSkillName(attempt, s);
  const canCompare = !!skill && !!attempt.motion;
  const canRerun = !attempt.sample && ((attempt.frames?.length ?? 0) > 0 || !!attempt.motion);

  const coach = (seek?: (t: number) => void) => (
    <CoachPanel
      analysis={attempt.analysis}
      error={attempt.analysisError}
      frames={attempt.frames}
      sample={attempt.sample && !attempt.frames}
      onRetry={canRerun ? rerun(attempt, s) : undefined}
      onJump={seek}
    />
  );

  const actionsBar = (
    <>
      {attempt.sample && <span className="badge">Sample data</span>}
      <span className="muted" style={{ fontSize: 13, marginRight: 8 }}>
        {attemptSportName(attempt)} · {relativeDate(attempt.createdAt)}
      </span>
      {attempt.motion && (
        <button type="button" className="pill" aria-pressed="true">
          Observe
        </button>
      )}
      {canCompare && (
        <Link href={`/movements/${attempt.id}/compare`} className="pill">
          Compare
        </Link>
      )}
      <button
        type="button"
        className="pill"
        aria-label="Delete attempt"
        onClick={() => {
          if (confirm(`Delete attempt ${attempt.number}? This can't be undone.`)) {
            actions.deleteAttempt(attempt.id);
            router.push("/movements");
          }
        }}
      >
        <IconTrash size={16} />
      </button>
    </>
  );

  const notes = (phase: string, t?: number) => (
    <div>
      <div className="label" style={{ marginBottom: 10 }}>
        Notes
      </div>
      {attempt.notes.length === 0 && <p className="muted" style={{ fontSize: 13, margin: "0 0 10px" }}>Jot down how it felt — notes stay with this attempt.</p>}
      <ul style={{ listStyle: "none", margin: "0 0 10px", padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {attempt.notes.map((n) => (
          <li key={n.id} className="soft-card" style={{ padding: "10px 14px", fontSize: 14, display: "flex", gap: 8, justifyContent: "space-between" }}>
            <span>
              {n.phase && (
                <strong style={{ marginRight: 6 }}>
                  {n.phase}
                  {n.t !== undefined ? ` · ${n.t.toFixed(2)}s` : ""}
                </strong>
              )}
              {n.text}
            </span>
            <button type="button" aria-label="Delete note" onClick={() => actions.deleteNote(attempt.id, n.id)} style={{ background: "none", border: 0, color: "var(--muted)", padding: 0 }}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <form
        style={{ display: "flex", gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim()) return;
          actions.addNote(attempt.id, { text: note.trim(), t, phase: phase || undefined });
          setNote("");
        }}
      >
        <label htmlFor="attempt-note" className="sr-only">
          Add a note
        </label>
        <input id="attempt-note" className="input" style={{ flex: 1, minWidth: 0 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder={phase ? `Note at ${phase.toLowerCase()}…` : "Add a note…"} />
        <button type="submit" className="btn btn-sm btn-ghost">
          Add
        </button>
      </form>
    </div>
  );

  if (!attempt.motion)
    return (
      <main className="page">
        <div className="title-row">
          <div>
            <Link href={`/movements?skill=${encodeURIComponent(attempt.skillId)}`} className="back-link">
              ← {name}
            </Link>
            <h1 className="e-x h1">Attempt {attempt.number}</h1>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>{actionsBar}</div>
        </div>
        {coach()}
        {attempt.frames && attempt.frames.length > 0 && (
          <section>
            <h2 className="label" style={{ margin: "0 0 10px" }}>
              Frames reviewed
            </h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {attempt.frames.map((f, i) => (
                <figure key={i} style={{ margin: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.src} alt={`Frame ${i + 1} at ${f.t.toFixed(2)} seconds`} width={140} style={{ borderRadius: 12, display: "block" }} />
                  <figcaption className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                    {i + 1} · {f.t.toFixed(2)}s
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          {attempt.issues[0] ?? "No 3D reconstruction for this clip."} Film side-on with your whole body in view to also get the 3D studio.
        </p>
        <div style={{ maxWidth: 560 }}>{notes("")}</div>
        <div>
          <Link href={`/movements/upload?sport=${attempt.sport ?? "tennis"}`} className="btn">
            <IconUpload size={18} /> Upload another attempt
          </Link>
        </div>
      </main>
    );

  return (
    <MovementStudio
      title={`Attempt ${attempt.number}`}
      back={{ href: `/movements?skill=${encodeURIComponent(attempt.skillId)}`, label: name }}
      motion={attempt.motion}
      avatar={s.avatar}
      kind="attempt"
      sourceLabel={attempt.motion.source === "estimated" ? "estimated from video" : "recorded"}
      confidence={attempt.confidence}
      issues={attempt.issues}
      initialPhase={skill?.previewPhase}
      speed={s.profile.defaultSpeed}
      headerActions={actionsBar}
      beforeViewer={({ seek }) => coach(seek)}
      asideBottom={({ t, phase }) => notes(phase, t)}
      cta={
        canCompare
          ? { href: `/movements/${attempt.id}/compare`, label: "Compare with reference", icon: <IconCompare size={18} /> }
          : { href: `/movements/upload?sport=${attempt.sport ?? "tennis"}`, label: "Upload another attempt", icon: <IconUpload size={18} /> }
      }
    />
  );
}
