"use client";

import Link from "next/link";
import { useMemo, useEffect, useState } from "react";
import { useJob, cancelJob, type Step } from "@/lib/job";
import { useStore } from "@/lib/store";
import { boneLengths, DEFAULT_CAMERA } from "@/lib/skeleton";
import { duration, poseAt, retargetMotion } from "@/lib/motion";
import { PageTitle, Stepper } from "@/components/flow";
import { SkeletonOverlay } from "@/components/VideoSkeleton";
import { Figure } from "@/components/Figure";
import { Stage, fitFor } from "@/components/Stage";

export function ProcessingView() {
  const job = useJob();
  const s = useStore();
  const [t, setT] = useState(0);
  const motion = job?.motion;
  const rt = useMemo(() => (motion ? retargetMotion(motion, s.avatar, { matchHand: false }) : null), [motion, s.avatar]);
  const fit = useMemo(() => (rt ? fitFor(rt.poses, boneLengths(s.avatar).height) : undefined), [rt, s.avatar]);
  // loop the rebuilt movement once it exists
  useEffect(() => {
    if (!motion) return;
    const d = duration(motion);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      setT((((now - start) / 1000) * 0.5) % d);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [motion]);

  if (!job)
    return (
      <main className="flow-page">
        <Stepper current={2} />
        <PageTitle title="Nothing is being analysed" lead="Start a new analysis to upload a clip." />
        <div>
          <Link href="/analyze" className="btn btn-yellow">
            New analysis
          </Link>
        </div>
      </main>
    );

  const mv = job.movement;
  const bl = boneLengths(s.avatar);
  const stepIndex = job.steps.findIndex((x) => x.state === "active");
  const doneCount = job.steps.filter((x) => x.state !== "pending" && x.state !== "active").length;
  const live = job.live;
  const ar = live?.aspect ?? 16 / 9;

  return (
    <main className="flow-page">
      <Stepper current={2} hrefs={{ 0: `/analyze?movement=${mv.id}` }} />
      <PageTitle
        title={`Analysing your ${mv.name.toLowerCase()}`}
        lead={`We're finding your body in every frame, rebuilding the movement on your avatar and splitting it into ${mv.stages.length} stages.`}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "flex-start" }}>
        <section style={{ flex: "1.4 1 520px", minWidth: 0, display: "flex", flexWrap: "wrap", gap: 12 }}>
          <div className="video-panel" style={{ flex: "1.15 1 280px", height: 460 }}>
            {live?.img && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={live.img} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
                <SkeletonOverlay screen={live.screen} aspect={ar} />
              </>
            )}
            {!live?.img && (
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", gap: 10 }}>
                <span className="spinner" aria-hidden="true" /> Loading pose model…
              </div>
            )}
            <span className="tag-dark" style={{ left: 12, top: 12 }}>
              {job.fileName}
            </span>
            {live && (
              <span className="tag-dark" style={{ right: 12, top: 12 }}>
                frame {live.frame} / {live.count}
              </span>
            )}
          </div>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <Stage
              camera={DEFAULT_CAMERA}
              onCamera={() => {}}
              views={false}
              avatarHeight={bl.height}
              height={460}
              fit={fit}
              ariaLabel="Movement rebuilt in 3D"
              overlay={
                <span className="tag-dark" style={{ left: 12, top: 12 }}>
                  {motion ? "Rebuilt in 3D" : job.steps[1].state === "skipped" ? "3D rebuild skipped" : "Rebuilding in 3D…"}
                </span>
              }
            >
              {rt && motion ? (
                <Figure pose={poseAt(rt.poses, motion.fps, t)} hand={rt.hand} height={bl.height} variant="you" racquet={!!motion.implement} />
              ) : null}
            </Stage>
          </div>
        </section>

        <aside style={{ flex: "1 1 360px", display: "flex", flexDirection: "column", gap: 4 }} aria-live="polite">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 className="eyebrow muted" style={{ margin: 0 }}>
              PROCESSING
            </h2>
            <span className="e-n" style={{ fontSize: 20 }}>
              {job.status === "done" ? "Done" : `Step ${Math.min(job.steps.length, (stepIndex >= 0 ? stepIndex : doneCount) + 1)} of ${job.steps.length}`}
            </span>
          </div>
          {job.steps.map((st) => (
            <StepRow key={st.id} step={st} />
          ))}
          {job.status === "error" && (
            <p role="alert" style={{ color: "#C2410C", fontSize: 14 }}>
              Analysis failed: {job.error}
            </p>
          )}
          {job.status === "cancelled" && <p style={{ fontSize: 14 }}>Analysis cancelled.</p>}
          <p className="muted" style={{ fontSize: 13, margin: "12px 0" }}>
            Usually under a minute. You can leave this page; the report will be waiting on Home.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {job.status === "done" && job.attemptId ? (
              <Link href={`/movements/${job.attemptId}`} className="btn btn-yellow">
                View results
              </Link>
            ) : (
              <button type="button" className="btn btn-yellow" disabled>
                View results
              </button>
            )}
            <Link href="/" className="btn btn-outline">
              Back to Home
            </Link>
            {job.status === "running" && (
              <button type="button" className="btn btn-ghost" onClick={cancelJob}>
                Cancel
              </button>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}

function StepRow({ step }: { step: Step }) {
  const icon =
    step.state === "done" ? (
      <span className="step-ic done" aria-label="Done">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
      </span>
    ) : step.state === "active" ? (
      <span className="step-ic active" aria-label="In progress">
        <span style={{ width: 8, height: 8, borderRadius: 4, background: "var(--ink)" }} />
      </span>
    ) : step.state === "warn" ? (
      <span className="step-ic warn" aria-label="Warning">
        !
      </span>
    ) : (
      <span className={`step-ic ${step.state === "skipped" ? "skipped" : ""}`} aria-label={step.state === "skipped" ? "Skipped" : "Waiting"} />
    );
  return (
    <div style={{ display: "flex", gap: 16, padding: "14px 0", borderBottom: "1px solid var(--line)", opacity: step.state === "pending" ? 0.55 : 1 }}>
      {icon}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{step.title}</div>
        <div className="muted" style={{ fontSize: 13 }}>
          {step.detail}
        </div>
        {step.state === "active" && (
          <div style={{ height: 6, borderRadius: 3, background: "var(--track)", marginTop: 8, overflow: "hidden", position: "relative" }}>
            {step.progress !== undefined && step.progress > 0 && step.progress < 1 ? (
              <div style={{ width: `${step.progress * 100}%`, height: "100%", background: "var(--ink)", borderRadius: 3 }} />
            ) : (
              <div className="bar-indeterminate" />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
