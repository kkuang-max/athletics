"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { type Avatar, type BodyPart, type Camera, DEFAULT_CAMERA, boneLengths, jointAngles, angleLabel, type AngleKey } from "@/lib/skeleton";
import { type Motion, duration as clipDuration, poseAt, retargetMotion, frameCertainty, LOW_CERTAINTY } from "@/lib/motion";
import { currentPhase } from "@/lib/analysis";
import { Figure, MiniFigure, Trajectory } from "./Figure";
import { Stage } from "./Stage";
import { Timeline, uncertainSpans, uncertainFrameRanges } from "./Timeline";
import { usePlayback, usePlayerKeys } from "./usePlayback";
import {
  IconBack,
  IconCompare,
  IconLayers,
  IconLoop,
  IconMinus,
  IconNext,
  IconPause,
  IconPlay,
  IconPlus,
  IconReset,
  IconRotate,
  IconWarn,
} from "./Icons";

export type StudioProps = {
  title: string;
  back: { href: string; label: string };
  motion: Motion;
  avatar: Avatar;
  /** Reference movements are mirrored to the athlete's handedness. */
  kind: "attempt" | "reference";
  sourceLabel: string;
  confidence?: number;
  issues?: string[];
  initialPhase?: string;
  speed?: number;
  headerActions?: React.ReactNode;
  asideTop?: React.ReactNode;
  asideBottom?: (ctx: { t: number; phase: string }) => React.ReactNode;
  cta?: { href: string; label: string; icon?: React.ReactNode };
  /** Extra content between the title and the viewer (e.g. AI feedback). */
  beforeViewer?: React.ReactNode | ((ctx: { seek: (t: number) => void }) => React.ReactNode);
};

const SPEEDS = [0.25, 0.5, 1];

export function MovementStudio(props: StudioProps) {
  const { motion, avatar, kind } = props;
  const bl = boneLengths(avatar);
  const { poses, hand } = useMemo(
    () => retargetMotion(motion, avatar, { matchHand: kind === "reference" }),
    [motion, avatar, kind],
  );
  const dur = clipDuration(motion);
  const startT = motion.phases.find((p) => p.name === props.initialPhase)?.t ?? 0;
  const pb = usePlayback(dur, motion.fps, props.speed ?? 0.25, startT);
  usePlayerKeys(pb);
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);
  const [show, setShow] = useState({ trajectory: true, angles: true, skeleton: false });
  const [isolate, setIsolate] = useState<BodyPart>("full");

  const pose = poseAt(poses, motion.fps, pb.t);
  const fi = Math.round(pb.t * motion.fps);
  const jc = motion.jointConf?.[fi];
  const certainty = useMemo(() => frameCertainty(motion), [motion]);
  const spans = useMemo(() => uncertainSpans(certainty, motion.fps, LOW_CERTAINTY), [certainty, motion.fps]);
  const frameRanges = useMemo(() => uncertainFrameRanges(certainty, LOW_CERTAINTY), [certainty]);
  const lowNow = certainty[fi] < LOW_CERTAINTY;
  const phase = currentPhase(motion.phases, pb.t);
  const angles = jointAngles(pose, hand);
  const estimated = motion.source === "estimated";
  const approx = (v: number) => `${estimated && lowNow ? "~" : ""}${Math.round(v)}°`;
  const primary: AngleKey = motion.implement ? "elbow" : "frontKnee";
  const secondary: AngleKey[] = (["shoulder", "frontKnee", "trunk", "elbow"] as AngleKey[]).filter((k) => k !== primary).slice(0, 3);
  const phaseEnd = (() => {
    const i = motion.phases.indexOf(phase);
    return motion.phases[i + 1]?.t ?? dur;
  })();

  const thumbs = useMemo(() => {
    const n = 8;
    return Array.from({ length: n }, (_, i) => Math.round((i / n) * (poses.length - 1)));
  }, [poses.length]);
  const activeThumb = thumbs.reduce((best, f) => (Math.abs(f - fi) < Math.abs(best - fi) ? f : best), thumbs[0]);

  const camChanged = camera.yaw !== 0 || camera.zoom !== 1 || camera.panX !== 0 || camera.panY !== 0;
  const firstIssue = props.issues?.[0];

  return (
    <main className="page">
      <div className="title-row">
        <div>
          <Link href={props.back.href} className="back-link">
            <IconBack size={16} /> {props.back.label}
          </Link>
          <h1 className="e-x h1">{props.title}</h1>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>{props.headerActions}</div>
      </div>

      {typeof props.beforeViewer === "function"
        ? props.beforeViewer({
            seek: (t) => {
              pb.pause();
              pb.setT(t);
              if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
            },
          })
        : props.beforeViewer}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        <div style={{ flex: "999 1 640px", minWidth: 0 }}>
          <Stage
            camera={camera}
            onCamera={setCamera}
            avatarHeight={bl.height}
            ariaLabel={`${kind === "attempt" ? "Reconstructed avatar" : "Reference movement on your avatar"} at ${phase.name.toLowerCase()} position${show.trajectory ? ", racquet path traced in yellow" : ""}`}
            overlay={
              <>
                <div
                  className="e-x"
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 32,
                    top: 28,
                    fontSize: "clamp(80px, 12vw, 150px)",
                    lineHeight: 0.8,
                    color: "rgba(255,255,255,0.07)",
                    pointerEvents: "none",
                  }}
                >
                  {phase.name}
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: 28,
                    right: 28,
                    top: 24,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                    pointerEvents: "none",
                  }}
                >
                  <span className="glass-tag">
                    {estimated ? <IconWarn size={16} stroke="#FFD60A" /> : <IconCheck16 />}
                    {props.confidence !== undefined ? `${Math.round(props.confidence * 100)}% confidence · ` : ""}
                    {props.sourceLabel}
                  </span>
                  <div style={{ display: "flex", gap: 8, pointerEvents: "auto" }} onPointerDown={(e) => e.stopPropagation()}>
                    <button type="button" className="icon-btn" aria-label="Rotate view 45 degrees" onClick={() => setCamera({ ...camera, yaw: camera.yaw + 45 })}>
                      <IconRotate />
                    </button>
                    <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => setCamera({ ...camera, zoom: Math.min(3.5, camera.zoom * 1.25) })}>
                      <IconPlus />
                    </button>
                    <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => setCamera({ ...camera, zoom: Math.max(0.6, camera.zoom / 1.25) })}>
                      <IconMinus />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Skeleton layer"
                      aria-pressed={show.skeleton}
                      onClick={() => setShow({ ...show, skeleton: !show.skeleton })}
                    >
                      <IconLayers />
                    </button>
                    {camChanged && (
                      <button type="button" className="icon-btn" aria-label="Reset view" onClick={() => setCamera(DEFAULT_CAMERA)}>
                        <IconReset />
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ position: "absolute", left: 28, bottom: 28, pointerEvents: "none" }}>
                  <div className="eyebrow" style={{ color: "#FFD60A" }}>
                    PHASE
                  </div>
                  <div className="e-x" style={{ fontSize: 44, lineHeight: 1 }}>
                    {phase.name}
                  </div>
                </div>
                <div style={{ position: "absolute", right: 28, bottom: 28, textAlign: "right", pointerEvents: "none" }}>
                  <div style={{ fontSize: 12, opacity: 0.8 }}>
                    {angleLabel(primary, hand)}
                    {estimated ? " (est.)" : ""}
                  </div>
                  <div className="e-x" style={{ fontSize: 44, lineHeight: 1 }}>
                    {approx(angles[primary])}
                  </div>
                </div>
              </>
            }
          >
            {show.trajectory && (
              <Trajectory poses={poses} hand={hand} height={bl.height} yaw={camera.yaw} racquet={!!motion.implement} />
            )}
            <g opacity={show.skeleton ? 0.35 : 1}>
              <Figure
                pose={pose}
                hand={hand}
                height={bl.height}
                yaw={camera.yaw}
                color={avatar.color}
                build={avatar.build}
                racquet={!!motion.implement}
                isolate={isolate}
                jointConf={jc}
                showAngles={show.angles && !show.skeleton}
              />
            </g>
            {show.skeleton && (
              <Figure
                pose={pose}
                hand={hand}
                height={bl.height}
                yaw={camera.yaw}
                variant="skeleton"
                color="#FFFFFF"
                isolate={isolate}
                jointConf={jc}
                showAngles={show.angles}
              />
            )}
          </Stage>
        </div>

        <aside style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 24 }}>
          {props.asideTop}
          {estimated && firstIssue && (
            <div role="status" className="soft-card" style={{ display: "flex", gap: 12, borderRadius: 20 }}>
              <IconWarn size={20} stroke="#FF7A2F" style={{ flex: "none" }} />
              <div style={{ fontSize: 14, lineHeight: 1.45 }}>
                {frameRanges.length > 0 ? (
                  <>
                    <strong>
                      Frames {frameRanges[0][0] + 1}–{frameRanges[0][1] + 1} are less certain.
                    </strong>{" "}
                    {firstIssue.replace(/^Frames [^:]+:\s*/, "").replace(/^./, (c) => c.toUpperCase())}
                  </>
                ) : (
                  firstIssue
                )}
                {props.issues && props.issues.length > 1 && (
                  <details style={{ marginTop: 6 }}>
                    <summary style={{ cursor: "pointer", fontWeight: 600 }}>{props.issues.length - 1} more</summary>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                      {props.issues.slice(1).map((i) => (
                        <li key={i}>{i}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </div>
          )}
          <div>
            <div className="label">Also at this frame</div>
            {secondary.map((k) => (
              <div key={k} className="row-line">
                <span style={{ fontSize: 14 }}>{angleLabel(k, hand)}</span>
                <span className="e-n" style={{ fontSize: 28, lineHeight: 1 }}>
                  {approx(angles[k])}
                </span>
              </div>
            ))}
          </div>
          <div>
            <div className="label" style={{ marginBottom: 10 }}>
              Show
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {(
                [
                  ["trajectory", "Trajectory"],
                  ["angles", "Angles"],
                  ["skeleton", "Skeleton"],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" className="pill" aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}>
                  {label}
                </button>
              ))}
              {(
                [
                  ["arm", motion.implement ? "Arm only" : "Hitting arm"],
                  ["legs", "Legs only"],
                  ["trunk", "Trunk only"],
                ] as [BodyPart, string][]
              ).map(([k, label]) => (
                <button key={k} type="button" className="pill" aria-pressed={isolate === k} onClick={() => setIsolate(isolate === k ? "full" : k)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {props.asideBottom?.({ t: pb.t, phase: phase.name })}
          {props.cta && (
            <Link href={props.cta.href} className="btn" style={{ marginTop: "auto" }}>
              {props.cta.icon ?? <IconCompare size={18} />} {props.cta.label}
            </Link>
          )}
        </aside>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 16, borderTop: "1px solid var(--line)", paddingTop: 20 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {thumbs.map((f) => (
            <button
              key={f}
              type="button"
              className="thumb-btn"
              aria-label={`Jump to frame ${f + 1}`}
              aria-pressed={f === activeThumb}
              onClick={() => pb.setT(f / motion.fps)}
            >
              <MiniFigure pose={poses[f]} hand={hand} height={bl.height} racquet={false} />
            </button>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
          <button type="button" className="round-btn" aria-label="Previous frame" onClick={() => pb.step(-1)}>
            <IconBack size={20} />
          </button>
          <button type="button" className="play-btn e-x" onClick={pb.toggle} aria-label={pb.playing ? "Pause" : "Play"}>
            {pb.playing ? <IconPause size={22} /> : <IconPlay size={22} />} {pb.playing ? "Pause" : "Play"}
          </button>
          <button type="button" className="round-btn" aria-label="Next frame" onClick={() => pb.step(1)}>
            <IconNext size={20} />
          </button>
          <Timeline
            duration={dur}
            t={pb.t}
            fps={motion.fps}
            onSeek={(v) => {
              pb.pause();
              pb.setT(v);
            }}
            uncertain={spans}
            phases={motion.phases}
            label="Timeline"
            phaseName={phase.name}
            loop={pb.loop}
          />
          <span className="e-n" style={{ fontSize: 22, minWidth: 116 }}>
            {pb.t.toFixed(2)}s <span style={{ color: "var(--muted)" }}>/ {dur.toFixed(2)}s</span>
          </span>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {SPEEDS.map((s) => (
              <button key={s} type="button" className="pill" aria-pressed={pb.speed === s} onClick={() => pb.setSpeed(s)}>
                {s}×
              </button>
            ))}
            <button
              type="button"
              className="pill"
              aria-pressed={!!pb.loop}
              title={`Loop the ${phase.name} phase`}
              onClick={() => pb.setLoop(pb.loop ? null : [phase.t, phaseEnd])}
            >
              <IconLoop size={16} /> {pb.loop ? "Looping" : `Loop ${phase.name.toLowerCase()}`}
            </button>
          </div>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: 0 }}>
          Space plays/pauses · ←/→ step one frame · Home restarts · drag the viewer to rotate, shift-drag to pan, scroll to zoom.
        </p>
      </div>
    </main>
  );
}

function IconCheck16() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFD60A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}
