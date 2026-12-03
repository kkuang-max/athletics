"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { alignPelvis, boneLengths, DEFAULT_CAMERA, type Avatar, type Camera } from "@/lib/skeleton";
import { poseAt, retargetMotion } from "@/lib/motion";
import { actions, type Attempt } from "@/lib/store";
import { computeMeasures, type MeasureResult } from "@/lib/measures";
import { movementFor } from "@/lib/catalog";
import { evenStages } from "@/lib/stages";
import { duration } from "@/lib/motion";
import { formatDate, relativeDate } from "@/lib/resolve";
import { getSportDef } from "@/lib/catalog";
import { VERDICT_LABEL } from "@/lib/coach";
import { PageTitle, RED } from "@/components/flow";
import { Stage, fitFor } from "@/components/Stage";
import { Figure } from "@/components/Figure";
import { IconUpload } from "@/components/Icons";
import { Loading, NotFound } from "../common";
import { useAttempt, type AttemptCtx } from "./useAttempt";

function measuresOf(a: Attempt, ctx: AttemptCtx): MeasureResult[] {
  if (a.measures) return a.measures;
  if (!a.motion) return [];
  const mv = movementFor(a.movementId ?? a.skillId, a.sport, a.skillName) ?? ctx.movement;
  const st = a.stages ?? (a.motion.phases.length === mv.stages.length ? a.motion.phases : evenStages(mv.stages, duration(a.motion)));
  return computeMeasures(a.motion, mv, st);
}

export function ProgressView({ id }: { id: string }) {
  const { s, ctx } = useAttempt(id);
  if (!s.hydrated) return <Loading />;
  if (!ctx) return <NotFound what="attempt" href="/movements" label="My movements" />;
  if (!ctx.previous)
    return (
      <main className="flow-page">
        <PageTitle title={`Attempt ${ctx.attempt.number}`} lead={`This is your first ${ctx.movement.name.toLowerCase()} analysis, so there's nothing to compare with yet. Record another attempt to track what changes.`} />
        <Link href={`/progress?movement=${encodeURIComponent(ctx.movement.id)}`} className="btn btn-yellow">Visualize your next step</Link>
        <div style={{ display: "flex", gap: 8 }}>
          <Link href={`/analyze/video?movement=${ctx.movement.id}`} className="btn btn-yellow">
            Record another
          </Link>
          <Link href={ctx.hrefs[5]} className="btn btn-outline">
            Open report
          </Link>
        </div>
      </main>
    );
  return <Inner ctx={ctx} prev={ctx.previous} avatar={s.avatar} />;
}

type Row = { key: string; label: string; stage: string; before: number; after: number; range: MeasureResult["range"]; statusBefore: MeasureResult["status"]; status: MeasureResult["status"] };

function verdict(r: Row): { text: string; bad: boolean } {
  if (!r.range) return { text: "No range on file", bad: false };
  const out = (s: string) => s === "below" || s === "above";
  if (out(r.statusBefore) && r.status === "within") return { text: "Now in range", bad: false };
  if (r.statusBefore === "within" && r.status === "within") return { text: "Still in range", bad: false };
  if (r.statusBefore === "within" && out(r.status)) return { text: "Moved out of range", bad: true };
  const gap = (v: number) => (v < r.range!.lo ? r.range!.lo - v : v > r.range!.hi ? v - r.range!.hi : 0);
  const closer = gap(r.after) < gap(r.before) - 0.5;
  return { text: closer ? `Closer, still ${r.status}` : `Still ${r.status} range`, bad: true };
}

function Inner({ ctx, prev, avatar }: { ctx: AttemptCtx; prev: Attempt; avatar: Avatar }) {
  const { attempt, movement } = ctx;
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);
  const [focusSet, setFocusSet] = useState(false);
  const before = measuresOf(prev, ctx);
  const rows: Row[] = ctx.measures
    .map((m) => {
      const b = before.find((x) => x.key === m.key && x.stage === m.stage);
      return b ? { key: m.key, label: m.label, stage: m.stage, before: b.value, after: m.value, range: m.range, statusBefore: b.status, status: m.status } : null;
    })
    .filter(Boolean) as Row[];
  const keyStage = ctx.measures.find((m) => m.status !== "within")?.stage ?? ctx.measures[0]?.stage;
  const hand = attempt.motion?.hand ?? avatar.hand;
  const av = useMemo(() => ({ ...avatar, hand }), [avatar, hand]);
  const bl = boneLengths(av);
  const a = useMemo(() => (attempt.motion ? retargetMotion(attempt.motion, av, { matchHand: false }) : null), [attempt.motion, av]);
  const b = useMemo(() => (prev.motion ? retargetMotion(prev.motion, av, { matchHand: true }) : null), [prev.motion, av]);
  const tA = ctx.measures.find((m) => m.stage === keyStage)?.t ?? 0;
  const tB = before.find((m) => m.stage === keyStage)?.t ?? 0;
  const poseA = a && attempt.motion ? poseAt(a.poses, attempt.motion.fps, tA) : null;
  const poseB0 = b && prev.motion ? poseAt(b.poses, prev.motion.fps, tB) : null;
  // two attempts overlaid at one stage: line the earlier one up on this one's hips
  const poseB = poseB0 && poseA ? alignPelvis(poseB0, poseA) : poseB0;
  const fit = fitFor([poseA, poseB].filter((p) => !!p), bl.height);

  // narrative
  const improved = rows.filter((r) => verdict(r).text === "Now in range");
  const closer = rows.filter((r) => verdict(r).text.startsWith("Closer"));
  const worse = rows.filter((r) => verdict(r).text === "Moved out of range");
  const still = rows.filter((r) => /^Still (below|above)/.test(verdict(r).text));
  const nextUp = [...closer, ...still][0] ?? worse[0];
  const sentences: string[] = [];
  if (improved.length) sentences.push(`Your ${improved.map((r) => r.label.toLowerCase()).join(" and ")} moved into the reported range.`);
  if (closer.length) sentences.push(`Your ${closer[0].label.toLowerCase()} improved a little but is still ${closer[0].status} it.`);
  if (worse.length) sentences.push(`Your ${worse[0].label.toLowerCase()} moved out of range, so keep an eye on it.`);
  if (nextUp) sentences.push(`That makes ${nextUp.label.toLowerCase()} the next thing to work on.`);
  if (!rows.length) {
    const va = attempt.analysis;
    const vb = prev.analysis;
    sentences.push(
      va && vb
        ? `The AI coach rated attempt ${prev.number} "${VERDICT_LABEL[vb.verdict]}" (${vb.accuracy}) and attempt ${attempt.number} "${VERDICT_LABEL[va.verdict]}" (${va.accuracy}). ${va.headline}`
        : "There are no measured angles to compare for these attempts.",
    );
  }
  if (!sentences.length) sentences.push("Your measures are about the same as last time, within measurement noise.");

  return (
    <main className="flow-page">
      <Link href={`/progress?movement=${encodeURIComponent(movement.id)}`} className="back-link">All attempts, visualization &amp; practice</Link>
      <PageTitle
        title={`Attempt ${attempt.number} vs attempt ${prev.number}`}
        lead={`${getSportDef(movement.sport)?.name} · ${movement.name} · measured at the same stages. Attempt ${prev.number} was ${relativeDate(prev.createdAt).toLowerCase()}.`}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 400px", minWidth: 0 }}>
          <Stage
            camera={camera}
            onCamera={setCamera}
            avatarHeight={bl.height}
            height={510}
            fit={fit}
            ariaLabel={`Attempt ${attempt.number} as an orange skeleton over attempt ${prev.number} dashed, at the ${keyStage} stage`}
            overlay={
              <div style={{ position: "absolute", left: 20, top: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <svg width="26" height="10" aria-hidden="true">
                    <line x1="2" y1="5" x2="24" y2="5" stroke="#FF7A2F" strokeWidth="3" strokeLinecap="round" />
                    <circle cx="13" cy="5" r="3.5" fill="#1C1038" stroke="#FF7A2F" strokeWidth="2" />
                  </svg>
                  Attempt {attempt.number} · {relativeDate(attempt.createdAt).toLowerCase()}
                </span>
                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <svg width="26" height="10" aria-hidden="true">
                    <line x1="2" y1="5" x2="24" y2="5" stroke="#E9E4F7" strokeWidth="2" strokeDasharray="4 3" />
                  </svg>
                  Attempt {prev.number} · {formatDate(prev.createdAt)}
                </span>
                {keyStage && <span style={{ opacity: 0.8 }}>{keyStage} stage</span>}
              </div>
            }
          >
            {b && poseB && <Figure pose={poseB} hand={b.hand} height={bl.height} yaw={camera.yaw} variant="ghost" racquet={false} />}
            {a && poseA && <Figure pose={poseA} hand={a.hand} height={bl.height} yaw={camera.yaw} variant="you" racquet={false} />}
          </Stage>
        </div>
        <section style={{ flex: "1.6 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="dark-card" style={{ borderRadius: 28, padding: "24px" }}>
            <div className="eyebrow" style={{ color: "#FFD60A" }}>
              WHAT CHANGED
            </div>
            <p style={{ fontSize: 22, fontWeight: 500, lineHeight: 1.4, margin: "8px 0 0" }}>{sentences.join(" ")}</p>
          </div>
          {rows.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table" style={{ minWidth: 620 }}>
                <thead>
                  <tr>
                    <th>Measure · stage</th>
                    <th>Attempt {prev.number}</th>
                    <th>Attempt {attempt.number}</th>
                    <th>Change</th>
                    <th>Reported range</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const v = verdict(r);
                    const d = r.after - r.before;
                    return (
                      <tr key={r.key + r.stage}>
                        <td style={{ fontWeight: 600 }}>
                          {r.label}
                          <div className="muted" style={{ fontSize: 12, fontWeight: 400 }}>
                            {r.stage}
                          </div>
                        </td>
                        <td className="e-n" style={{ fontSize: 22, color: "var(--muted)" }}>
                          {r.before}°
                        </td>
                        <td className="e-n" style={{ fontSize: 22 }}>
                          {r.after}°
                        </td>
                        <td style={{ fontWeight: 700 }}>{d === 0 ? "0°" : `${d > 0 ? "+" : "−"}${Math.abs(d)}°`}</td>
                        <td className="e-n" style={{ fontSize: 20, color: "var(--muted)" }}>
                          {r.range ? `${r.range.lo}–${r.range.hi}°` : "—"}
                        </td>
                        <td style={{ fontWeight: 600, color: v.bad ? RED : "var(--ink)" }}>{v.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted" style={{ fontSize: 12, margin: 0 }}>
            Small changes (±3°) can be measurement noise from a single video rather than real change. Film both attempts from the same spot for the fairest comparison.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {nextUp && (
              <button
                type="button"
                className="btn btn-yellow"
                onClick={() => {
                  actions.setFocus({ movementId: movement.id, key: nextUp.key, label: nextUp.label });
                  setFocusSet(true);
                }}
              >
                {focusSet ? "Focus set ✓" : `Set focus: ${nextUp.label.toLowerCase()}`}
              </button>
            )}
            <Link href={ctx.hrefs[5]} className="btn btn-outline">
              Open attempt {attempt.number} report
            </Link>
            <Link href={`/analyze/video?movement=${movement.id}`} className="btn btn-outline">
              <IconUpload size={18} /> Record another
            </Link>
          </div>
          {focusSet && (
            <p role="status" className="muted" style={{ fontSize: 13, margin: 0 }}>
              Your current focus now shows on <Link href="/">Home</Link>.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
