"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Avatar } from "@/lib/skeleton";
import { retargetMotion } from "@/lib/motion";
import { rangeFor, sourcesFor } from "@/lib/research";
import { computeMeasures } from "@/lib/measures";
import { actions } from "@/lib/store";
import { VERDICT_LABEL } from "@/lib/coach";
import { poseSummary, requestAnalysis } from "@/lib/coachClient";
import { getSportDef } from "@/lib/catalog";
import { PageTitle, Stepper, RED, statusText } from "@/components/flow";
import { ModelThumb } from "@/components/ModelThumb";
import { IconDownload, IconUpload } from "@/components/Icons";
import { Loading, NotFound } from "../common";
import { useAttempt, type AttemptCtx } from "./useAttempt";
import { metaLine } from "./shared";

export function ReportView({ id }: { id: string }) {
  const { s, ctx } = useAttempt(id);
  if (!s.hydrated) return <Loading />;
  if (!ctx) return <NotFound what="report" href="/movements" label="My movements" />;
  return <Inner key={id} ctx={ctx} avatar={s.avatar} level={s.profile.experience} />;
}

export function summaryFor(ctx: AttemptCtx): string {
  const a = ctx.attempt.analysis;
  if (a && a.verdict !== "cannot_assess") return `${a.headline} ${a.summary}`.trim();
  const out = ctx.measures.filter((m) => m.status === "below" || m.status === "above");
  const inR = ctx.measures.filter((m) => m.status === "within");
  if (!ctx.measures.length) return a ? `${a.headline} ${a.summary}` : "No measurements or AI feedback are available for this attempt yet.";
  const name = (m: { label: string; status: string }) => `${m.status === "below" ? "more" : "less"} ${m.label.toLowerCase()}`;
  const parts: string[] = [];
  if (inR.length) parts.push(`Your ${inR.map((m) => m.label.toLowerCase()).join(" and ")} ${inR.length > 1 ? "are" : "is"} already in range.`);
  if (out.length) parts.push(`The ${out.length > 1 ? "changes" : "change"} most likely to help ${out.length > 1 ? "are" : "is"} ${out.slice(0, 2).map(name).join(" and ")}.`);
  return parts.join(" ") || "Your measured angles have no published ranges on file yet.";
}

function Inner({ ctx, avatar, level }: { ctx: AttemptCtx; avatar: Avatar; level: string }) {
  const { attempt, movement, measures, libMotion } = ctx;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [shared, setShared] = useState("");
  const hand = attempt.motion?.hand ?? avatar.hand;
  const av = useMemo(() => ({ ...avatar, hand }), [avatar, hand]);
  const model = useMemo(() => (libMotion ? retargetMotion(libMotion, av, { matchHand: true }) : null), [libMotion, av]);
  const sources = sourcesFor(movement.id);
  const a = attempt.analysis;
  const firstOut = measures.find((m) => m.status === "below" || m.status === "above");
  const modelMeasures = useMemo(() => (libMotion ? computeMeasures(libMotion, movement, libMotion.phases) : []), [libMotion, movement]);
  const focusM = firstOut ?? measures[0];
  const modelT = modelMeasures.find((m) => m.key === focusM?.key && m.stage === focusM?.stage)?.t ?? libMotion?.phases.find((p) => p.name === focusM?.stage)?.t ?? 0;
  const stagesMeasured = [...new Set(measures.map((m) => m.stage))];

  const limits = [
    attempt.motion ? "Single video; angles are estimates (confidence is shown per measure)." : "Body tracking didn't work on this clip, so no angles were measured.",
    ...attempt.issues.filter((i) => !/^Simulated/.test(i)).slice(0, 3),
    ...(attempt.footage ?? []).map((f) => `${f.title}: ${f.detail}.`),
    sources.length ? "Ranges pool many players and serve types. They describe common patterns, not a target for every body. If something hurts, stop and check with a coach or physio." : null,
    a ? "AI coach feedback is generated from a few frames and can be wrong." : null,
  ].filter(Boolean) as string[];

  const retry = async () => {
    setBusy(true);
    setErr("");
    try {
      const frames = (attempt.frames ?? []).map((f) => ({ t: f.t, dataUrl: f.src }));
      const analysis = await requestAnalysis({
        sport: getSportDef(movement.sport)?.name ?? "",
        skill: movement.name,
        level,
        hand,
        frames,
        pose: attempt.motion ? poseSummary(attempt.motion, avatar, frames.length ? frames.map((f) => f.t) : [0], attempt.confidence, attempt.issues) : null,
        reference: null,
        stages: movement.stages,
        measures: measures.map((m) => ({ label: m.label, stage: m.stage, value: m.value, range: m.range ? `${m.range.lo}–${m.range.hi}°` : null, status: m.status, confidence: m.conf })),
      });
      actions.setAnalysis(attempt.id, { analysis });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    const lines = [
      `MotionMirror report: ${metaLine(ctx)}`,
      summaryFor(ctx),
      ...measures.map((m) => `• ${m.label} (${m.stage}): ${m.value}°${m.range ? ` · range ${m.range.lo}–${m.range.hi}° · ${statusText(m.status)}` : ""}`),
      ...(a?.fixes ?? []).map((f) => `• ${f.title}: ${f.how_to_fix}`),
    ].join("\n");
    try {
      if (navigator.share) await navigator.share({ title: "MotionMirror report", text: lines });
      else {
        await navigator.clipboard.writeText(lines);
        setShared("Report summary copied. Paste it into a message to your coach.");
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        const url = URL.createObjectURL(new Blob([lines], { type: "text/plain" }));
        const link = document.createElement("a");
        link.href = url; link.download = "motionmirror-report.txt"; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setShared("Report summary downloaded. Attach it to a message to your coach.");
      }
    }
  };

  return (
    <main className="flow-page">
      <Stepper current={5} hrefs={ctx.hrefs} />
      <Link href={`/progress?movement=${encodeURIComponent(movement.id)}`} className="back-link">Visualize improvement &amp; plan practice</Link>
      <PageTitle title="Feedback report" lead="What we measured, how it compares with the research, and what to practise next." right={<span className="muted" style={{ fontSize: 13 }}>{metaLine(ctx)}</span>} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 40, alignItems: "flex-start" }}>
        <section style={{ flex: "2.6 1 600px", minWidth: 0, display: "flex", flexDirection: "column", gap: 28 }}>
          <div className="dark-card" style={{ borderRadius: 28, padding: "26px 24px" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span className="eyebrow" style={{ color: "#FFD60A" }}>
                SUMMARY
              </span>
              {a && (
                <span className="badge" style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }}>
                  AI coach · {VERDICT_LABEL[a.verdict]}
                  {a.verdict !== "cannot_assess" ? ` · ${a.accuracy}/100` : ""}
                </span>
              )}
            </div>
            <p style={{ fontSize: 22, fontWeight: 500, lineHeight: 1.4, margin: "8px 0 0", maxWidth: 820 }}>{summaryFor(ctx)}</p>
            {a && a.strengths.length > 0 && (
              <p style={{ fontSize: 14, color: "var(--on-dark-muted)", margin: "12px 0 0" }}>
                <strong style={{ color: "#fff" }}>Working well:</strong> {a.strengths.join(" · ")}
              </p>
            )}
          </div>

          {measures.length > 0 && (
            <div>
              <h2 className="eyebrow muted" style={{ margin: "0 0 8px" }}>
                FINDINGS · {stagesMeasured.join(" & ").toUpperCase()} {stagesMeasured.length > 1 ? "STAGES" : "STAGE"}
              </h2>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table" style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th>Measure</th>
                      <th>You</th>
                      <th>Reported range</th>
                      <th>Status</th>
                      <th>What to change</th>
                      <th>Practice</th>
                    </tr>
                  </thead>
                  <tbody>
                    {measures.map((m) => {
                      const r = rangeFor(movement.id, m.key);
                      const cue = r ? (m.status === "below" ? r.below : m.status === "above" ? r.above : null) : null;
                      return (
                        <tr key={m.key + m.stage}>
                          <td style={{ fontWeight: 600 }}>
                            {m.label}
                            <div className="muted" style={{ fontSize: 12, fontWeight: 400 }}>
                              {m.stage}
                            </div>
                          </td>
                          <td className="e-n" style={{ fontSize: 22 }}>
                            {m.value}°
                          </td>
                          <td className="e-n" style={{ fontSize: 22, color: "var(--muted)" }}>
                            {m.range ? `${m.range.lo}–${m.range.hi}°` : "—"}
                          </td>
                          <td style={{ fontWeight: 600, color: m.status === "below" || m.status === "above" ? RED : "var(--ink)" }}>{statusText(m.status)}</td>
                          <td>{cue ? cue.change : r && m.status === "within" ? r.within : "—"}</td>
                          <td className="muted" style={{ fontSize: 13 }}>
                            {cue && cue.practice !== "—" ? cue.practice : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {a && a.fixes.length > 0 && (
            <div>
              <h2 className="eyebrow muted" style={{ margin: "0 0 8px" }}>
                AI COACH · FROM YOUR FRAMES
              </h2>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table" style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th>Focus</th>
                      <th>What we saw</th>
                      <th>What to change</th>
                      <th>Practice</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.fixes.map((f, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600 }}>
                          {f.title}
                          <div style={{ fontSize: 12, fontWeight: 600, color: f.priority === "high" ? RED : "var(--muted)" }}>{f.priority === "high" ? "High priority" : f.priority === "medium" ? "Medium" : "Nice to have"}</div>
                        </td>
                        <td style={{ fontSize: 13 }}>{f.observed}</td>
                        <td>{f.how_to_fix}</td>
                        <td className="muted" style={{ fontSize: 13 }}>
                          {f.drill}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!a && !attempt.sample && (
            <div className="soft-card" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: "1 1 300px", fontSize: 14 }}>{attempt.analysisError ? `AI feedback failed: ${attempt.analysisError}` : "No AI coach feedback for this attempt yet."}</span>
              <button type="button" className="btn btn-sm" onClick={retry} disabled={busy || !attempt.frames?.length}>
                {busy ? "AI coach is reviewing…" : "Get AI feedback"}
              </button>
              {err && (
                <span role="alert" style={{ color: RED, fontSize: 13, flexBasis: "100%" }}>
                  {err}
                </span>
              )}
            </div>
          )}

          <div>
            <h2 className="eyebrow muted" style={{ margin: "0 0 8px" }}>
              LIMITS OF THIS ANALYSIS
            </h2>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7, listStyle: "disc" }}>
              {limits.map((l) => (
                <li key={l}>{l}</li>
              ))}
              {a?.footage_feedback && <li>Filming tip: {a.footage_feedback}</li>}
              {a?.safety_note && <li>{a.safety_note}</li>}
            </ul>
          </div>
        </section>

        <aside style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 16 }}>
          {model && libMotion && (
            <Link href={ctx.hrefs[3]} className="stage" style={{ height: 300, display: "block", textDecoration: "none" }} aria-label="Open the technique model">
              <span style={{ position: "absolute", left: 14, top: 12, fontSize: 13, fontWeight: 700, textDecoration: "underline", zIndex: 1 }}>Open model</span>
              <ModelThumb motion={libMotion} avatar={av} t={modelT} water={movement.sport === "swimming"} style={{ position: "absolute", inset: "24px 0 6px", width: "100%", height: "calc(100% - 30px)" }} />
            </Link>
          )}
          {sources.length > 0 && (
            <div>
              <h2 className="eyebrow muted" style={{ margin: "0 0 6px" }}>
                SOURCES
              </h2>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6, color: "var(--muted)" }}>
                {sources.map((x) => (
                  <li key={x.id}>
                    <a href={x.url} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>
                      {x.full}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="no-print" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Link href={`/analyze/video?movement=${movement.id}`} className="btn btn-yellow">
              <IconUpload size={18} /> Record next attempt
            </Link>
            {ctx.previous && (
              <Link href={`/movements/${attempt.id}/progress`} className="btn btn-outline">
                Compare with attempt {ctx.previous.number}
              </Link>
            )}
            <button type="button" className="btn btn-outline" onClick={() => window.print()}>
              <IconDownload size={18} /> Export PDF
            </button>
            <button type="button" className="btn btn-outline" onClick={share}>
              Share with coach
            </button>
            {shared && (
              <span role="status" className="muted" style={{ fontSize: 13 }}>
                {shared}
              </span>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
