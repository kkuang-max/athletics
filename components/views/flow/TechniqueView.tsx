"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { alignPelvis, boneLengths, DEFAULT_CAMERA, type Avatar, type Camera } from "@/lib/skeleton";
import { duration, poseAt, retargetMotion } from "@/lib/motion";
import { computeMeasures, type MeasureResult } from "@/lib/measures";
import { rangeFor, SOURCES } from "@/lib/research";
import { currentPhase } from "@/lib/analysis";
import { PageTitle, StageChips, Stepper } from "@/components/flow";
import { Stage, fitFor } from "@/components/Stage";
import { Figure } from "@/components/Figure";
import { usePlayback } from "@/components/usePlayback";
import { IconPause, IconPlay, IconPlus, IconRotate } from "@/components/Icons";
import { Loading, NotFound } from "../common";
import { useAttempt, type AttemptCtx } from "./useAttempt";
import { jointFor, stageTime } from "./shared";

export type Finding = { key: string; stage: string; title: string; body: string; source: string | null; status: MeasureResult["status"] };

/** Findings for an attempt: measured angles against published ranges, out-of-range first. */
export function findingsFor(ctx: AttemptCtx, modelValue?: (m: MeasureResult) => number | undefined): Finding[] {
  const order = { below: 0, above: 0, within: 1, none: 2 } as const;
  return [...ctx.measures]
    .sort((a, b) => order[a.status] - order[b.status])
    .map((m) => {
      const r = rangeFor(ctx.movement.id, m.key);
      const src = r ? r.sources.map((id) => SOURCES[id]?.short).filter(Boolean).join(" · ") : null;
      const mv = modelValue?.(m);
      if (!r)
        return {
          key: m.key + m.stage,
          stage: m.stage,
          status: m.status,
          title: `${m.label}: ${m.value}°`,
          body: `No published range on file for this movement yet${mv !== undefined ? `; the model shows about ${Math.round(mv)}°` : ""}.`,
          source: null,
        };
      if (m.status === "within")
        return { key: m.key + m.stage, stage: m.stage, status: m.status, title: `Keep the ${m.label.toLowerCase()} you have`, body: `Your ${m.value}° is inside the reported ${r.lo}–${r.hi}° range (${r.note}).`, source: src };
      const cue = m.status === "below" ? r.below : r.above;
      return { key: m.key + m.stage, stage: m.stage, status: m.status, title: cue.change, body: `${r.context} Yours is ${m.value}°.`, source: src };
    });
}

export function TechniqueView({ id }: { id: string }) {
  const { s, ctx } = useAttempt(id);
  if (!s.hydrated) return <Loading />;
  if (!ctx) return <NotFound what="analysis" href="/movements" label="My movements" />;
  return <Inner key={id} ctx={ctx} avatar={s.avatar} />;
}

function Inner({ ctx, avatar }: { ctx: AttemptCtx; avatar: Avatar }) {
  const { attempt, movement, stages, libMotion } = ctx;
  const hand = attempt.motion?.hand ?? avatar.hand;
  const av = useMemo(() => ({ ...avatar, hand }), [avatar, hand]);
  const bl = boneLengths(av);
  const model = useMemo(() => (libMotion ? retargetMotion(libMotion, av, { matchHand: true }) : null), [libMotion, av]);
  const you = useMemo(() => (attempt.motion ? retargetMotion(attempt.motion, av, { matchHand: false }) : null), [attempt.motion, av]);
  const fit = useMemo(() => (model ? fitFor(model.poses, bl.height) : undefined), [model, bl.height]);
  const water = movement.sport === "swimming";
  const modelMeasures = useMemo(() => (libMotion ? computeMeasures(libMotion, movement, libMotion.phases) : []), [libMotion, movement]);
  const firstStage = ctx.measures.find((m) => m.status === "below" || m.status === "above")?.stage ?? ctx.measures[0]?.stage ?? stages[Math.min(2, stages.length - 1)].name;
  const modelT = (stage: string) => modelMeasures.find((m) => m.stage === stage)?.t ?? libMotion?.phases.find((p) => p.name === stage)?.t ?? 0;
  const pb = usePlayback(libMotion ? duration(libMotion) : 1, libMotion?.fps ?? 30, 0.25, modelT(firstStage));
  const [camera, setCamera] = useState<Camera>({ ...DEFAULT_CAMERA, yaw: -20 });
  const [sync, setSync] = useState(true);
  const stage = libMotion ? (currentPhase(libMotion.phases, pb.t)?.name ?? firstStage) : firstStage;
  const findings = findingsFor(ctx, (m) => modelMeasures.find((x) => x.key === m.key && x.stage === m.stage)?.value);
  const atStage = modelMeasures.filter((m) => m.stage === stage);
  const marks = atStage.slice(0, 2).map((m) => ({ joint: jointFor(m.key, hand), label: `~${Math.round(m.value)}°` }));
  const fixes = attempt.analysis?.fixes ?? [];
  const go = (st: string) => {
    pb.pause();
    pb.setT(modelT(st));
  };

  return (
    <main className="flow-page">
      <Stepper current={3} hrefs={ctx.hrefs} />
      <PageTitle
        title={libMotion ? (ctx.sourced ? "How the research says it moves" : "How the model moves") : "What to work on"}
        lead={
          libMotion && ctx.sourced
            ? `A model built to your proportions, posed inside the published ${movement.name.toLowerCase()} ranges. Step through the stages and compare it with your own movement.`
            : libMotion
              ? `An illustrative ${movement.name.toLowerCase()} model built to your proportions, hand-posed from common coaching descriptions rather than measured research. Step through the stages and compare it with your own movement.`
            : `There's no 3D model for ${movement.name.toLowerCase()} yet. Here's what your measurements and the AI coach say to work on.`
        }
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "flex-start" }}>
        <section style={{ flex: "1.6 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          {model && libMotion ? (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                <div style={{ flex: "1.9 1 300px", minWidth: 0 }}>
                  <Stage
                    camera={camera}
                    onCamera={setCamera}
                    avatarHeight={bl.height}
                    height={500}
                    ground={water ? "none" : "shadow"}
                    fit={fit}
                    ariaLabel={`Model of ${movement.name.toLowerCase()} at the ${stage} stage, built to your proportions`}
                    overlay={
                      <>
                        <span className="tag-light" style={{ left: 12, top: 12 }}>
                          Model · your proportions{ctx.sourced ? "" : " · illustrative"}
                        </span>
                        <div style={{ position: "absolute", right: 12, top: 12, display: "flex", gap: 8 }} onPointerDown={(e) => e.stopPropagation()}>
                          <button type="button" className="icon-btn" style={{ background: "#fff", color: "#140B2B", width: 40, height: 40 }} aria-label="Rotate view" onClick={() => setCamera({ ...camera, yaw: camera.yaw + 45 })}>
                            <IconRotate size={18} />
                          </button>
                          <button type="button" className="icon-btn" style={{ background: "#fff", color: "#140B2B", width: 40, height: 40 }} aria-label="Zoom in" onClick={() => setCamera({ ...camera, zoom: camera.zoom >= 2 ? 1 : camera.zoom * 1.4 })}>
                            <IconPlus size={18} />
                          </button>
                          <button type="button" className="icon-btn" style={{ background: "#fff", color: "#140B2B", width: 40, height: 40 }} aria-label={pb.playing ? "Pause model" : "Play model"} onClick={pb.toggle}>
                            {pb.playing ? <IconPause size={18} /> : <IconPlay size={18} />}
                          </button>
                        </div>
                      </>
                    }
                  >
                    <Figure pose={poseAt(model.poses, libMotion.fps, pb.t)} hand={model.hand} height={bl.height} yaw={camera.yaw} variant="mannequin" implement={libMotion.implement} marks={pb.playing ? [] : marks} />
                  </Stage>
                </div>
                <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
                  <Stage camera={DEFAULT_CAMERA} onCamera={() => {}} views={false} avatarHeight={bl.height} height={250} fit={fit} ground={water ? "none" : "rings"} ariaLabel="Overlay: you as an orange skeleton over the dashed blue model" overlay={<span style={{ position: "absolute", left: 12, top: 10, fontSize: 12, fontWeight: 700 }}>Overlay</span>}>
                    <Figure pose={poseAt(model.poses, libMotion.fps, pb.t)} hand={model.hand} height={bl.height} variant="ghost" racquet={false} />
                    {sync && you && attempt.motion && <Figure pose={alignPelvis(poseAt(you.poses, attempt.motion.fps, stageTime(ctx, stage)), poseAt(model.poses, libMotion.fps, pb.t))} hand={you.hand} height={bl.height} variant="you" racquet={false} />}
                  </Stage>
                  <div style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <svg width="24" height="10" aria-hidden="true">
                        <line x1="2" y1="5" x2="22" y2="5" stroke="#FF7A2F" strokeWidth="3" strokeLinecap="round" />
                        <circle cx="12" cy="5" r="3.5" fill="#fff" stroke="#FF7A2F" strokeWidth="2" />
                      </svg>
                      You (from video)
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <svg width="24" height="10" aria-hidden="true">
                        <line x1="2" y1="5" x2="22" y2="5" stroke="#2F5FD0" strokeWidth="2" strokeDasharray="4 3" />
                      </svg>
                      Model
                    </span>
                  </div>
                  <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14 }}>
                    <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} style={{ width: 20, height: 20, accentColor: "#140B2B" }} disabled={!you} />
                    Sync with my video
                  </label>
                </div>
              </div>
              <StageChips stages={libMotion.phases.map((p) => p.name)} current={stage} onPick={go} />
            </>
          ) : (
            <FramesGrid ctx={ctx} />
          )}
        </section>
        <aside style={{ flex: "1 1 360px", display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 className="eyebrow muted" style={{ margin: 0 }}>
            {libMotion ? `WHAT THE MODEL SHOWS · ${stage.toUpperCase()}` : "WHAT TO WORK ON"}
          </h2>
          {findings.map((f, i) => (
            <button
              key={f.key}
              type="button"
              onClick={() => libMotion && go(f.stage)}
              style={{ display: "flex", gap: 16, padding: "16px 0", border: 0, borderBottom: "1px solid var(--line)", background: "none", textAlign: "left", color: "inherit", cursor: libMotion ? "pointer" : "default", opacity: libMotion && f.stage !== stage ? 0.75 : 1 }}
            >
              <span className="e-n" style={{ fontSize: 24, lineHeight: 1, width: 18 }}>
                {i + 1}
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 16, fontWeight: 600 }}>{f.title}</span>
                <span className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
                  {f.body}
                </span>
                <span className="muted" style={{ fontSize: 12 }}>
                  {f.stage} stage{f.source ? ` · Source: ${f.source}` : ""}
                </span>
              </span>
            </button>
          ))}
          {fixes.length > 0 && (
            <>
              <h3 className="eyebrow muted" style={{ margin: "16px 0 0" }}>
                FROM THE AI COACH
              </h3>
              {fixes.map((f, i) => (
                <div key={i} style={{ display: "flex", gap: 16, padding: "14px 0", borderBottom: "1px solid var(--line)" }}>
                  <span className="e-n" style={{ fontSize: 24, lineHeight: 1, width: 18 }}>
                    {findings.length + i + 1}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 16, fontWeight: 600 }}>{f.title}</span>
                    <span className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
                      {f.observed} {f.how_to_fix}
                    </span>
                    <span className="muted" style={{ fontSize: 12 }}>AI coach observation from your frames · not a published range</span>
                  </span>
                </div>
              ))}
            </>
          )}
          {findings.length === 0 && fixes.length === 0 && (
            <p className="muted" style={{ fontSize: 14 }}>
              {attempt.analysisError ? `AI feedback isn't available: ${attempt.analysisError}` : "No findings for this attempt yet."}
            </p>
          )}
          <p className="muted" style={{ fontSize: 12, lineHeight: 1.6, margin: "12px 0" }}>
            {libMotion && ctx.sourced
              ? "The model is posed inside the published ranges and scaled to your height and limb lengths. It shows a well-studied pattern, not the only correct way to move, and not a guarantee it's safe for your body."
              : libMotion
                ? "This is an illustrative model, hand-posed from common coaching descriptions and scaled to your height and limb lengths. It isn't built from measured research, shows one way to do the movement, and isn't a guarantee it's safe for your body."
              : "AI observations come from a few frames of your video and can be wrong. Use them alongside how the movement feels, and a coach for anything new or high-risk."}
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href={ctx.hrefs[4]} className="btn btn-yellow">
              Compare side by side
            </Link>
            <Link href={ctx.hrefs[2]} className="btn btn-outline">
              Back to video
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}

export function FramesGrid({ ctx }: { ctx: AttemptCtx }) {
  const frames = ctx.attempt.frames ?? [];
  if (!frames.length)
    return (
      <div className="stage" style={{ height: 420, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
        No 3D model for this movement yet.
      </div>
    );
  return (
    <div>
      <h2 className="eyebrow muted" style={{ margin: "0 0 10px" }}>
        FRAMES THE AI COACH REVIEWED
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 8 }}>
        {frames.map((f, i) => (
          <figure key={i} style={{ margin: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.src} alt={`Frame ${i + 1} at ${f.t.toFixed(2)} seconds`} style={{ width: "100%", borderRadius: 12, display: "block" }} />
            <figcaption className="muted" style={{ fontSize: 11, marginTop: 2 }}>
              {i + 1} · {f.t.toFixed(2)}s
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
