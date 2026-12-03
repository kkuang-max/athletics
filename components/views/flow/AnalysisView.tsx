"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { boneLengths, DEFAULT_CAMERA, type Camera } from "@/lib/skeleton";
import { poseAt, retargetMotion } from "@/lib/motion";
import { sourcesFor } from "@/lib/research";
import { MeasureRow, PageTitle, StageChips, Stepper } from "@/components/flow";
import { VideoSkeleton, useStoredVideo } from "@/components/VideoSkeleton";
import { Stage, fitFor } from "@/components/Stage";
import { Figure } from "@/components/Figure";
import { usePlayback, usePlayerKeys } from "@/components/usePlayback";
import { Loading, NotFound } from "../common";
import { useAttempt } from "./useAttempt";
import { PlayerControls, jointFor, metaLine, stageAt, stageTime, NoVideoNote, fmtT } from "./shared";
import { VERDICT_LABEL } from "@/lib/coach";

const SPEEDS = [0.25, 0.5, 1];

export function AnalysisView({ id }: { id: string }) {
  const { s, ctx } = useAttempt(id);
  if (!s.hydrated) return <Loading />;
  if (!ctx) return <NotFound what="analysis" href="/movements" label="My movements" />;
  return <Inner key={id} ctx={ctx} avatar={s.avatar} speed0={s.profile.defaultSpeed} />;
}

function Inner({ ctx, avatar, speed0 }: { ctx: NonNullable<ReturnType<typeof useAttempt>["ctx"]>; avatar: Parameters<typeof boneLengths>[0]; speed0: number }) {
  const { attempt, movement, stages, measures, dur, fps } = ctx;
  const firstMeasured = measures[0]?.stage ?? stages[Math.min(2, stages.length - 1)]?.name;
  const pb = usePlayback(dur, fps, speed0, firstMeasured ? stageTime(ctx, firstMeasured) : 0);
  usePlayerKeys(pb);
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);
  const video = useStoredVideo(attempt.video?.key);
  const bl = boneLengths(avatar);
  const rt = useMemo(() => (attempt.motion ? retargetMotion(attempt.motion, avatar, { matchHand: false }) : null), [attempt.motion, avatar]);
  // frame the whole path the athlete travels, not just where they are now
  const fit = useMemo(() => (rt ? fitFor(rt.poses, bl.height) : undefined), [rt, bl.height]);
  const stage = stageAt(stages, pb.t);
  const atStage = measures.filter((m) => m.stage === stage);
  const hl = atStage.find((m) => m.status === "below" || m.status === "above") ?? atStage[0];
  const sources = sourcesFor(movement.id);
  const measuredStages = [...new Set(measures.map((m) => m.stage))];
  const frames = attempt.motion?.frames.length ?? Math.round(dur * fps);
  const frame = Math.min(frames, Math.round(pb.t * fps) + 1);

  const viewer = video.url ? (
    <VideoSkeleton
      url={video.url}
      start={attempt.video!.start}
      t={pb.t}
      playing={pb.playing}
      speed={pb.speed}
      screen={attempt.motion?.screen}
      fps={fps}
      aspect={ctx.aspect}
      highlight={hl && rt ? jointFor(hl.key, rt.hand) : null}
      height={500}
    >
      <span className="tag-dark" style={{ left: 12, top: 12 }}>
        Your video
      </span>
      <span className="tag-dark" style={{ right: 12, top: 12 }}>
        {fmtT(pb.t)} / {fmtT(dur)}
      </span>
    </VideoSkeleton>
  ) : (
    <Stage
      camera={camera}
      onCamera={setCamera}
      avatarHeight={bl.height}
      height={500}
      fit={fit}
      ariaLabel={`Your ${movement.name.toLowerCase()} rebuilt in 3D, ${stage} stage`}
      overlay={
        <>
          <span className="tag-dark" style={{ left: 12, top: 12 }}>
            {video.loading ? "Loading your video…" : attempt.motion ? "Your movement · rebuilt in 3D" : "No body tracking for this clip"}
          </span>
          <span className="tag-dark" style={{ right: 12, top: 12 }}>
            {fmtT(pb.t)} / {fmtT(dur)}
          </span>
        </>
      }
    >
      {rt && attempt.motion ? (
        <Figure
          pose={poseAt(rt.poses, fps, pb.t)}
          hand={rt.hand}
          height={bl.height}
          yaw={camera.yaw}
          variant="you"
          racquet={!!attempt.motion.implement}
          jointConf={attempt.motion.jointConf?.[Math.round(pb.t * fps)]}
          highlight={hl ? jointFor(hl.key, rt.hand) : null}
        />
      ) : null}
    </Stage>
  );

  return (
    <main className="flow-page">
      <Stepper current={2} hrefs={ctx.hrefs} />
      <PageTitle
        title={`Your ${movement.name.toLowerCase()}, measured`}
        lead={
          attempt.motion
            ? `Body landmarks detected in every frame and split into the ${stages.length} stages of the ${movement.model.replace(/^\d+-stage /, "").toLowerCase()}. ${sources.length ? "Values are compared with ranges reported in the research." : "There are no published ranges on file for this movement yet, so values are shown without a reference."}`
            : "We couldn't track your body in this clip, so there are no measured angles. The AI coach reviewed your frames instead."
        }
        right={<span className="muted" style={{ fontSize: 13 }}>{metaLine(ctx)}</span>}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "flex-start" }}>
        <section style={{ flex: "1.6 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          {viewer}
          <PlayerControls
            playing={pb.playing}
            onToggle={pb.toggle}
            onStep={pb.step}
            frame={frame}
            frames={frames}
            speed={pb.speed}
            onSpeed={() => pb.setSpeed(SPEEDS[(SPEEDS.indexOf(pb.speed) + 1) % SPEEDS.length])}
          />
          <StageChips
            stages={stages.map((x) => x.name)}
            current={stage}
            onPick={(n) => {
              pb.pause();
              pb.setT(stageTime(ctx, n));
            }}
          />
          <NoVideoNote ctx={ctx} />
        </section>
        <aside style={{ flex: "1 1 340px", display: "flex", flexDirection: "column", gap: 4 }}>
          {measures.length > 0 ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <h2 className="eyebrow muted" style={{ margin: 0 }}>
                  MEASURED · {stage.toUpperCase()} STAGE
                </h2>
                <span className="muted" style={{ fontSize: 12 }}>
                  {atStage.length} of {measures.length} measures
                </span>
              </div>
              {atStage.map((m) => (
                <MeasureRow key={m.key + m.stage} m={m} />
              ))}
              {atStage.length === 0 && (
                <div style={{ padding: "16px 0", fontSize: 14, borderBottom: "1px solid var(--line)" }}>
                  No measures at this stage. Measured at:{" "}
                  {measuredStages.map((n, i) => (
                    <span key={n}>
                      {i > 0 && ", "}
                      <button type="button" onClick={() => pb.setT(stageTime(ctx, n))} style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", font: "inherit", color: "inherit" }}>
                        {n}
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <p className="muted" style={{ fontSize: 12, lineHeight: 1.6, margin: "12px 0" }}>
                Angles are estimated from a single video and can be off by several degrees.
                {sources.length ? ` Ranges: ${sources.filter((x) => x.id !== "kovacs2011").map((x) => x.short).join("; ")}, pooled mean ± 1 SD across players and serve types.` : ""}
              </p>
            </>
          ) : (
            <div className="soft-card" style={{ fontSize: 14, lineHeight: 1.5 }}>
              <div className="eyebrow muted" style={{ marginBottom: 6 }}>
                {attempt.motion ? "NOTHING TO MEASURE YET" : "NO MEASURED ANGLES"}
              </div>
              {attempt.motion
                ? "We don't have angle measures defined for this movement yet. The AI coach's feedback is in the report."
                : attempt.issues[0] ?? "Body tracking didn't work on this clip."}
              {attempt.analysis && (
                <p style={{ margin: "10px 0 0" }}>
                  <strong>AI coach · {VERDICT_LABEL[attempt.analysis.verdict]}:</strong> {attempt.analysis.headline}
                </p>
              )}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <Link href={ctx.hrefs[3]} className="btn btn-yellow">
              See correct technique
            </Link>
            <Link href={ctx.hrefs[5]} className="btn btn-outline">
              Full report
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}
