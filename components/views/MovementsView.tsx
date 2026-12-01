"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { actions, useStore, type Attempt } from "@/lib/store";
import { resolveSkill, formatDate } from "@/lib/resolve";
import { boneLengths } from "@/lib/skeleton";
import { retargetMotion } from "@/lib/motion";
import { keyPositionDiffs } from "@/lib/progress";
import { MiniFigure } from "@/components/Figure";
import { IconRecord } from "@/components/Icons";
import { Loading } from "./common";

export function MovementsView() {
  const s = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const filter = search.get("skill");
  const groups = useMemo(() => {
    const m = new Map<string, Attempt[]>();
    for (const a of s.attempts) m.set(a.skillId, [...(m.get(a.skillId) ?? []), a]);
    return [...m.entries()];
  }, [s.attempts]);
  if (!s.hydrated) return <Loading />;

  const shown = groups.filter(([id]) => !filter || id === filter);
  return (
    <main className="page">
      <div className="title-row">
        <div>
          <div className="label">{s.profile.sport} · history</div>
          <h1 className="e-x h1">My movements</h1>
        </div>
        <Link href="/movements/record" className="btn btn-sm">
          <IconRecord size={18} /> Record attempt
        </Link>
      </div>

      {groups.length === 0 ? (
        <div className="soft-card" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 14, maxWidth: 640 }}>
          <div className="e-x" style={{ fontSize: 36, lineHeight: 1 }}>
            No attempts yet
          </div>
          <p style={{ margin: 0, lineHeight: 1.5 }}>
            Record or upload a clip of yourself and we&apos;ll reconstruct it on your avatar, so you can explore it from any
            angle and compare it with a reference.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/movements/record" className="btn btn-sm">
              Record attempt
            </Link>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                const id = actions.loadSamples();
                router.push(`/movements/${id}`);
              }}
            >
              Explore with sample attempts
            </button>
          </div>
        </div>
      ) : (
        <>
          {groups.length > 1 && (
            <div role="tablist" aria-label="Skill" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" role="tab" className="pill" aria-selected={!filter} onClick={() => router.replace("/movements")}>
                All skills
              </button>
              {groups.map(([id]) => (
                <button key={id} type="button" role="tab" className="pill" aria-selected={filter === id} onClick={() => router.replace(`/movements?skill=${id}`)}>
                  {resolveSkill(id, s)?.name ?? "Unknown"}
                </button>
              ))}
            </div>
          )}
          {shown.map(([skillId, attempts]) => (
            <SkillGroup key={skillId} skillId={skillId} attempts={attempts} />
          ))}
        </>
      )}
    </main>
  );
}

function SkillGroup({ skillId, attempts }: { skillId: string; attempts: Attempt[] }) {
  const s = useStore();
  const skill = resolveSkill(skillId, s);
  const bl = boneLengths(s.avatar);
  const sorted = [...attempts].sort((a, b) => b.createdAt - a.createdAt);
  const progress = useMemo(
    () => (skill ? [...attempts].sort((a, b) => a.createdAt - b.createdAt).map((a) => ({ a, rows: keyPositionDiffs(a.motion, skill.motion, s.avatar) })) : []),
    [attempts, skill, s.avatar],
  );
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <h2 className="e-x" style={{ fontSize: 34, margin: 0, lineHeight: 1 }}>
          {skill?.name ?? "Unknown movement"}
        </h2>
        <span className="muted" style={{ fontSize: 13 }}>
          {attempts.length} attempt{attempts.length === 1 ? "" : "s"}
        </span>
        {skill && (
          <Link href={`/explore/${skill.id}`} className="back-link" style={{ marginLeft: "auto" }}>
            Preview reference →
          </Link>
        )}
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {sorted.map((a, i) => {
          const prev = sorted[i + 1];
          const { poses, hand } = retargetMotion(a.motion, s.avatar, { matchHand: false });
          const mid = poses[Math.floor(poses.length * 0.5)];
          return (
            <li key={a.id} className="card" style={{ padding: 12, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <div className="stage" style={{ width: 64, height: 80, borderRadius: 16, flex: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <MiniFigure pose={mid} hand={hand} height={bl.height} width={52} h={72} dark racquet={!!a.motion.implement} />
              </div>
              <div style={{ flex: "1 1 200px" }}>
                <Link href={`/movements/${a.id}`} className="e-x" style={{ fontSize: 26, textDecoration: "none", lineHeight: 1 }}>
                  Attempt {a.number}
                </Link>
                <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                  {formatDate(a.createdAt)} · {Math.round(a.confidence * 100)}% confidence
                  {a.notes.length ? ` · ${a.notes.length} note${a.notes.length > 1 ? "s" : ""}` : ""}
                  {a.sample ? " · sample" : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Link href={`/movements/${a.id}`} className="pill">
                  Observe
                </Link>
                <Link href={`/movements/${a.id}/compare`} className="pill">
                  Compare
                </Link>
                {prev && (
                  <Link href={`/movements/${a.id}/compare?vs=${prev.id}`} className="pill">
                    vs #{prev.number}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {skill && progress.length > 0 && (
        <details className="soft-card" style={{ padding: 16 }}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Key positions over time</summary>
          <p className="muted" style={{ fontSize: 13, margin: "8px 0 12px" }}>
            The biggest observable difference from the reference at each phase. Positions, not scores.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: 560 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "6px 10px 6px 0" }}>Attempt</th>
                  {skill.motion.phases.map((p) => (
                    <th key={p.name} style={{ textAlign: "left", padding: "6px 10px" }}>
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {progress.map(({ a, rows }) => (
                  <tr key={a.id} style={{ borderTop: "1px solid var(--line)" }}>
                    <td style={{ padding: "8px 10px 8px 0", fontWeight: 700, whiteSpace: "nowrap" }}>
                      #{a.number} <span className="muted" style={{ fontWeight: 400 }}>{formatDate(a.createdAt)}</span>
                    </td>
                    {rows.map((r) => (
                      <td key={r.phase} style={{ padding: "8px 10px", verticalAlign: "top" }}>
                        {r.diff ? r.diff.detail : <span className="muted">close to reference</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
