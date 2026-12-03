"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { alignPelvis, boneLengths, DEFAULT_CAMERA, type Avatar, type Camera } from "@/lib/skeleton";
import { duration, poseAt, retargetMotion } from "@/lib/motion";
import { warpTime } from "@/lib/analysis";
import { PageTitle, StageChips, Stepper, RED } from "@/components/flow";
import { Stage, fitFor } from "@/components/Stage";
import { Figure } from "@/components/Figure";
import { Timeline } from "@/components/Timeline";
import { VideoSkeleton, useStoredVideo } from "@/components/VideoSkeleton";
import { usePlayback, usePlayerKeys } from "@/components/usePlayback";
import { IconPause, IconPlay } from "@/components/Icons";
import { Loading, NotFound } from "../common";
import { useAttempt, type AttemptCtx } from "./useAttempt";
import { fmtT, jointFor, stageAt, stageTime } from "./shared";

const SPEEDS = [0.25, 0.5, 1];

export function CompareFlowView({ id }: { id: string }) {
  const { s, ctx } = useAttempt(id);
  if (!s.hydrated) return <Loading />;
  if (!ctx) return <NotFound what="analysis" href="/movements" label="My movements" />;
  return <Inner key={id} ctx={ctx} avatar={s.avatar} />;
}

function shortStatus(st: string, label: string) {
  if (st === "within") return "In range";
  if (st === "none") return "No range on file";
  if (/knee/i.test(label)) return st === "below" ? "Bend more" : "Bend less";
  if (/elbow flex/i.test(label)) return st === "below" ? "Bend more" : "Straighten";
  if (/shoulder/i.test(label)) return st === "below" ? "Reach higher" : "Lower";
  if (/trunk|lean|tilt/i.test(label)) return st === "below" ? "Lean more" : "Lean less";
  return st === "below" ? "Below range" : "Above range";
}

function Inner({ ctx, avatar }: { ctx: AttemptCtx; avatar: Avatar }) {
  const { attempt, movement, stages, measures, dur, fps, libMotion } = ctx;
  const hand = attempt.motion?.hand ?? avatar.hand;
  const av = useMemo(() => ({ ...avatar, hand }), [avatar, hand]);
  const bl = boneLengths(av);
  const model = useMemo(() => (libMotion ? retargetMotion(libMotion, av, { matchHand: true }) : null), [libMotion, av]);
  const you = useMemo(() => (attempt.motion ? retargetMotion(attempt.motion, av, { matchHand: false }) : null), [attempt.motion, av]);
  const first = measures.find((m) => m.status === "below" || m.status === "above")?.stage ?? measures[0]?.stage ?? stages[0].name;
  const pb = usePlayback(dur, fps, 0.25, stageTime(ctx, first));
  usePlayerKeys(pb);
  const [view, setView] = useState<"side" | "overlay">("side");
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);
  const video = useStoredVideo(attempt.video?.key);
  const stage = stageAt(stages, pb.t);
  const atStage = measures.filter((m) => m.stage === stage);
  const hl = atStage.find((m) => m.status === "below" || m.status === "above") ?? atStage[0];
  const fit = useMemo(() => fitFor([...(model?.poses ?? []), ...(you?.poses ?? [])], bl.height), [model, you, bl.height]);
  const water = movement.sport === "swimming";
  const modelDur = libMotion ? duration(libMotion) : 1;
  const modelPhases = libMotion?.phases ?? [];
  const aligned = libMotion && modelPhases.length === stages.length;
  const tModel = aligned ? warpTime(pb.t, stages, modelPhases, dur, modelDur) : 0;
  const yourPose = you && attempt.motion ? poseAt(you.poses, fps, pb.t) : null;
  const modelPose = model && libMotion ? poseAt(model.poses, libMotion.fps, tModel) : null;
  const slower = aligned && dur > modelDur * 1.05;

  const youPanel = video.url ? (
    <VideoSkeleton url={video.url} start={attempt.video!.start} t={pb.t} playing={pb.playing} speed={pb.speed} screen={attempt.motion?.screen} fps={fps} aspect={ctx.aspect} highlight={hl && yourPose ? jointFor(hl.key, hand) : null} height={520}>
      <span className="tag-dark" style={{ left: 12, top: 12 }}>
        You · attempt {attempt.number}
      </span>
      <span className="tag-dark" style={{ right: 12, top: 12 }}>
        {fmtT(pb.t)}
      </span>
    </VideoSkeleton>
  ) : (
    <Stage camera={camera} onCamera={setCamera} avatarHeight={bl.height} height={520} fit={fit} ground={water ? "none" : "rings"} ariaLabel={`You at the ${stage} stage`} overlay={<span className="tag-dark" style={{ left: 12, top: 12 }}>You · attempt {attempt.number}</span>}>
      {yourPose && <Figure pose={yourPose} hand={hand} height={bl.height} yaw={camera.yaw} variant="you" racquet={!!attempt.motion?.implement} highlight={hl ? jointFor(hl.key, hand) : null} />}
    </Stage>
  );

  return (
    <main className="flow-page">
      <Stepper current={4} hrefs={ctx.hrefs} />
      <PageTitle
        title="You vs the model"
        lead={
          libMotion
            ? ctx.sourced
              ? "Your video and the research-based model, played together stage by stage."
              : `Your video and an illustrative ${movement.name.toLowerCase()} model built to your proportions, played together stage by stage.`
            : `There's no 3D model for ${movement.name.toLowerCase()} yet, so this shows your own movement stage by stage.`
        }
        right={
          libMotion ? (
            <div role="tablist" aria-label="Compare view" style={{ display: "flex", gap: 6 }}>
              <button type="button" role="tab" className="pill" aria-selected={view === "side"} onClick={() => setView("side")} style={{ height: 44 }}>
                Side by side
              </button>
              <button type="button" role="tab" className="pill" aria-selected={view === "overlay"} onClick={() => setView("overlay")} style={{ height: 44 }} disabled={!yourPose}>
                Overlay
              </button>
            </div>
          ) : undefined
        }
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "flex-start" }}>
        <section style={{ flex: "2.3 1 600px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          {view === "overlay" && model && modelPose ? (
            <Stage
              camera={camera}
              onCamera={setCamera}
              avatarHeight={bl.height}
              height={520}
              fit={fit}
              ground={water ? "none" : "rings"}
              ariaLabel={`Overlay at the ${stage} stage: you as an orange skeleton over the dashed blue model`}
              overlay={
                <span className="tag-dark" style={{ left: 12, top: 12 }}>
                  Overlay · you (orange) over the model (dashed)
                </span>
              }
            >
              <Figure pose={modelPose} hand={model.hand} height={bl.height} yaw={camera.yaw} variant="ghost" implement={libMotion?.implement} />
              {yourPose && <Figure pose={alignPelvis(yourPose, modelPose)} hand={hand} height={bl.height} yaw={camera.yaw} variant="you" racquet={!!attempt.motion?.implement} highlight={hl ? jointFor(hl.key, hand) : null} />}
            </Stage>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <div style={{ flex: "1 1 300px", minWidth: 0 }}>{youPanel}</div>
              {model && modelPose && (
                <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                  <Stage
                    camera={camera}
                    onCamera={setCamera}
                    avatarHeight={bl.height}
                    height={520}
                    ground={water ? "none" : "shadow"}
                    fit={fit}
                    ariaLabel={`Model at the ${stage} stage`}
                    overlay={
                      <>
                        <span className="tag-dark" style={{ left: 12, top: 12, background: "rgba(255,255,255,0.14)" }}>
                          {ctx.sourced ? "Model · research ranges" : "Model · illustrative"}
                        </span>
                        {aligned && (
                          <span className="tag-dark" style={{ right: 12, top: 12, background: "#FFD60A", color: "#140B2B" }}>
                            Synced
                          </span>
                        )}
                      </>
                    }
                  >
                    <Figure pose={modelPose} hand={model.hand} height={bl.height} yaw={camera.yaw} variant="mannequin" implement={libMotion?.implement} />
                  </Stage>
                </div>
              )}
            </div>
          )}
          <StageChips stages={stages.map((x) => x.name)} current={stage} onPick={(n) => (pb.pause(), pb.setT(stageTime(ctx, n)))} />
          <div style={{ borderRadius: 24, background: "var(--soft)", padding: "14px 18px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
            <button type="button" aria-label={pb.playing ? "Pause both" : "Play both"} onClick={pb.toggle} style={{ width: 52, height: 52, borderRadius: 26, border: 0, background: "#FFD60A", color: "#140B2B", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
              {pb.playing ? <IconPause size={22} /> : <IconPlay size={22} />}
            </button>
            <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 60, fontSize: 12, fontWeight: 700 }}>You</span>
                <Timeline duration={dur} t={pb.t} fps={fps} onSeek={(v) => (pb.pause(), pb.setT(v))} phases={stages} fill="orange" thumb={false} height={10} label="Your timeline" phaseName={stage} />
              </div>
              {aligned && (
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 60, fontSize: 12, fontWeight: 700 }}>Model</span>
                  <Timeline
                    duration={modelDur}
                    t={tModel}
                    fps={libMotion!.fps}
                    onSeek={(v) => (pb.pause(), pb.setT(warpTime(v, modelPhases, stages, modelDur, dur)))}
                    phases={modelPhases}
                    fill="blue"
                    thumb={false}
                    height={10}
                    label="Model timeline"
                    phaseName={stage}
                  />
                </div>
              )}
            </div>
            <button type="button" className="pill" style={{ background: "#fff" }} onClick={() => pb.setSpeed(SPEEDS[(SPEEDS.indexOf(pb.speed) + 1) % SPEEDS.length])}>
              {aligned ? "Stages aligned · " : ""}
              {pb.speed}×
            </button>
          </div>
        </section>
        <aside style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 className="eyebrow muted" style={{ margin: 0 }}>
            AT THIS STAGE · {stage.toUpperCase()}
          </h2>
          {atStage.length === 0 && <p className="muted" style={{ fontSize: 14 }}>No measures at this stage.</p>}
          {atStage.map((m) => (
            <div key={m.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--line)" }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{m.label}</div>
                <div className="muted" style={{ fontSize: 13 }}>
                  {m.range ? `Range ${m.range.lo}–${m.range.hi}°` : "No published range"}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="e-n" style={{ fontSize: 24, lineHeight: 1 }}>
                  {m.value}°
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: m.status === "below" || m.status === "above" ? RED : "var(--ink)" }}>{shortStatus(m.status, m.label)}</div>
              </div>
            </div>
          ))}
          <p className="muted" style={{ fontSize: 12, lineHeight: 1.6, margin: "12px 0" }}>
            {aligned
              ? `Both views are locked to the same stage, so you're always comparing like with like${slower ? ", even though your movement is slower than the model's" : ""}.`
              : "Stage times come from your video."}
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href={ctx.hrefs[5]} className="btn btn-yellow">
              View report
            </Link>
            <Link href={ctx.hrefs[3]} className="btn btn-outline">
              Back
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}
