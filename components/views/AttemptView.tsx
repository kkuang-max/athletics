"use client";

import Link from "next/link";
import { useState } from "react";
import { actions, useStore } from "@/lib/store";
import { resolveSkill, relativeDate } from "@/lib/resolve";
import { MovementStudio } from "@/components/MovementStudio";
import { IconCompare, IconTrash } from "@/components/Icons";
import { Loading, NotFound } from "./common";
import { useRouter } from "next/navigation";

export function AttemptView({ id }: { id: string }) {
  const s = useStore();
  const router = useRouter();
  const [note, setNote] = useState("");
  if (!s.hydrated) return <Loading />;
  const attempt = s.attempts.find((a) => a.id === id);
  if (!attempt) return <NotFound what="attempt" href="/movements" label="My movements" />;
  const skill = resolveSkill(attempt.skillId, s);
  const name = skill?.name ?? "Movement";
  const srcLabel = attempt.motion.source === "estimated" ? "estimated from video" : "recorded";

  return (
    <MovementStudio
      title={`Attempt ${attempt.number}`}
      back={{ href: `/movements?skill=${attempt.skillId}`, label: name }}
      motion={attempt.motion}
      avatar={s.avatar}
      kind="attempt"
      sourceLabel={srcLabel}
      confidence={attempt.confidence}
      issues={attempt.issues}
      initialPhase={skill?.previewPhase}
      speed={s.profile.defaultSpeed}
      headerActions={
        <>
          {attempt.sample && <span className="badge">Sample data</span>}
          <span className="muted" style={{ fontSize: 13, marginRight: 8 }}>
            {relativeDate(attempt.createdAt)}
          </span>
          <button type="button" className="pill" aria-pressed="true">
            Observe
          </button>
          <Link href={`/movements/${attempt.id}/compare`} className="pill">
            Compare
          </Link>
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
      }
      asideBottom={({ t, phase }) => (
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
                <button
                  type="button"
                  aria-label="Delete note"
                  onClick={() => actions.deleteNote(attempt.id, n.id)}
                  style={{ background: "none", border: 0, color: "var(--muted)", padding: 0 }}
                >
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
              actions.addNote(attempt.id, { text: note.trim(), t, phase });
              setNote("");
            }}
          >
            <label htmlFor="attempt-note" className="sr-only">
              Add a note at this frame
            </label>
            <input id="attempt-note" className="input" style={{ flex: 1, minWidth: 0 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder={`Note at ${phase.toLowerCase()}…`} />
            <button type="submit" className="btn btn-sm btn-ghost">
              Add
            </button>
          </form>
        </div>
      )}
      cta={{ href: `/movements/${attempt.id}/compare`, label: "Compare with reference", icon: <IconCompare size={18} /> }}
    />
  );
}
