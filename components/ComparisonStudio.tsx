"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { type Avatar, type Camera, DEFAULT_CAMERA, boneLengths } from "@/lib/skeleton";
import { type Motion, duration as clipDuration, poseAt, retargetMotion, frameCertainty, LOW_CERTAINTY, type Phase } from "@/lib/motion";
import { currentPhase, differences, dtwMap, mapPhases, warpTime } from "@/lib/analysis";
import { Figure, Trajectory } from "./Figure";
import { Stage } from "./Stage";
import { Timeline } from "./Timeline";
import { usePlayback, usePlayerKeys } from "./usePlayback";
import { IconBack, IconCheck, IconPause, IconPlay, IconWarn } from "./Icons";

type Side = { motion: Motion; title: string; subtitle: string; mirrorToAvatar: boolean };

type Props = {
  back: { href: string; label: string };
  you: Side;
  other: Side & { kind: "reference" | "attempt" };
  avatar: Avatar;
  initialPhase?: string;
  referencePicker?: React.ReactNode;
  onAddNote?: (text: string, ctx: { t: number; phase: string }) => void;
  practiceHref: string;
};

const SPEEDS = [0.25, 0.5, 1];

export function ComparisonStudio({ back, you, other, avatar, initialPhase, referencePicker, onAddNote, practiceHref }: Props) {
  const bl = boneLengths(avatar);
  const Y = useMemo(() => retargetMotion(you.motion, avatar, { matchHand: you.mirrorToAvatar }), [you.motion, avatar, you.mirrorToAvatar]);
  const R = useMemo(() => retargetMotion(other.motion, avatar, { matchHand: other.mirrorToAvatar }), [other.motion, avatar, other.mirrorToAvatar]);
  const hand = Y.hand;
  const durR = clipDuration(other.motion);
  const durY = clipDuration(you.motion);

  // Phase alignment (MC-06): map the reference's phases onto your clip with DTW.
  const refPhases: Phase[] = other.motion.phases;
  const youPhases: Phase[] = useMemo(() => {
    const same =
      you.motion.phases.length === refPhases.length && you.motion.phases.every((p, i) => p.name === refPhases[i].name);
    if (same) return you.motion.phases;
    const map = dtwMap(R.poses, Y.poses);
    return mapPhases(refPhases, other.motion.fps, map, you.motion.fps);
  }, [you.motion, refPhases, R.poses, Y.poses, other.motion.fps]);

  const startT = refPhases.find((p) => p.name === initialPhase)?.t ?? 0;
  const pb = usePlayback(durR, other.motion.fps, 0.25, startT);
  usePlayerKeys(pb);
  const [aligned, setAligned] = useState(true);
  const [view, setView] = useState<"side" | "overlay">("side");
  const [linked, setLinked] = useState(true);
  const [camA, setCamA] = useState<Camera>(DEFAULT_CAMERA);
  const [camB, setCamB] = useState<Camera>(DEFAULT_CAMERA);
  const [showTraj, setShowTraj] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [showAll, setShowAll] = useState(false);

  const tR = pb.t;
  const tY = aligned ? warpTime(tR, refPhases, youPhases, durR, durY) : Math.min(tR, durY);
  const poseR = poseAt(R.poses, other.motion.fps, tR);
  const poseY = poseAt(Y.poses, you.motion.fps, tY);
  const fiY = Math.round(tY * you.motion.fps);
  const certY = useMemo(() => frameCertainty(you.motion), [you.motion]);
  const lowY = certY[fiY] < LOW_CERTAINTY;
  const fiR = Math.round(tR * other.motion.fps);
  const phase = currentPhase(refPhases, tR);
  const diffs = differences(poseY, poseR, hand, avatar.heightCm);
  const top = diffs[0];
  const camRight = linked ? camA : camB;
  const setRight = linked ? setCamA : setCamB;

  const youFigure = (cam: Camera) => (
    <>
      {showTraj && <Trajectory poses={Y.poses} hand={hand} height={bl.height} yaw={cam.yaw} racquet={!!you.motion.implement} color="#FF7A2F" dash="2 4" />}
      <Figure
        pose={poseY}
        hand={hand}
        height={bl.height}
        yaw={cam.yaw}
        variant="you"
        racquet={!!you.motion.implement}
        jointConf={you.motion.jointConf?.[fiY]}
        highlight={top?.joint}
      />
    </>
  );
  const refFigure = (cam: Camera) => (
    <>
      {showTraj && <Trajectory poses={R.poses} hand={hand} height={bl.height} yaw={cam.yaw} racquet={!!other.motion.implement} color="#6EA8FF" dash="6 4" />}
      <Figure
        pose={poseR}
        hand={hand}
        height={bl.height}
        yaw={cam.yaw}
        variant="ghost"
        racquet={!!other.motion.implement}
        jointConf={other.motion.jointConf?.[fiR]}
        highlight={top?.joint}
      />
    </>
  );

  const legendYou = (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <svg width="28" height="12" aria-hidden="true">
        <line x1="2" y1="6" x2="26" y2="6" stroke="#FF7A2F" strokeWidth="3" strokeLinecap="round" />
        <circle cx="14" cy="6" r="4" fill="#1C1038" stroke="#FF7A2F" strokeWidth="2.5" />
      </svg>
      <div>
        <div className="e-x" style={{ fontSize: 30, lineHeight: 1 }}>
          {you.title}
        </div>
        <div style={{ fontSize: 12, opacity: 0.8 }}>{you.subtitle}</div>
      </div>
    </div>
  );
  const legendRef = (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <svg width="28" height="12" aria-hidden="true">
        <line x1="2" y1="6" x2="26" y2="6" stroke="#6EA8FF" strokeWidth="2.5" strokeDasharray="5 4" />
      </svg>
      <div>
        <div className="e-x" style={{ fontSize: 30, lineHeight: 1 }}>
          {other.title}
        </div>
        <div style={{ fontSize: 12, opacity: 0.8 }}>{other.subtitle}</div>
      </div>
    </div>
  );
  const overlayTag = (node: React.ReactNode, extra?: React.ReactNode) => (
    <>
      <div style={{ position: "absolute", left: 24, top: 22, display: "flex", flexDirection: "column", gap: 10, pointerEvents: "none" }}>
        {node}
      </div>
      {extra}
    </>
  );
  const lowBadge = lowY ? (
    <span className="glass-tag" style={{ position: "absolute", right: 20, bottom: 20, pointerEvents: "none" }}>
      <IconWarn size={16} stroke="#FFD60A" /> Less certain here
    </span>
  ) : null;

  return (
    <main className="page">
      <div className="title-row">
        <div>
          <Link href={back.href} className="back-link">
            <IconBack size={16} /> {back.label}
          </Link>
          <h1 className="e-x h1">You vs {other.kind === "reference" ? "reference" : "earlier you"}</h1>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {referencePicker}
          <div role="tablist" aria-label="Compare view" style={{ display: "flex", gap: 6 }}>
            <button type="button" role="tab" className="pill" aria-selected={view === "side"} onClick={() => setView("side")}>
              Side by side
            </button>
            <button type="button" role="tab" className="pill" aria-selected={view === "overlay"} onClick={() => setView("overlay")}>
              Overlay
            </button>
          </div>
          {view === "side" && (
            <button
              type="button"
              className="pill"
              aria-pressed={linked}
              onClick={() => {
                if (!linked) setCamB(camA);
                setLinked(!linked);
              }}
              style={linked ? { background: "transparent", color: "var(--ink)", borderColor: "var(--line)" } : undefined}
            >
              {linked ? <IconCheck size={16} /> : null} {linked ? "Cameras linked" : "Cameras unlinked"}
            </button>
          )}
          <button type="button" className="pill" aria-pressed={showTraj} onClick={() => setShowTraj(!showTraj)}>
            Trajectories
          </button>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        <div style={{ flex: "999 1 760px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          {view === "side" ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
              <div style={{ flex: "1 1 360px", minWidth: 0 }}>
                <Stage
                  camera={camA}
                  onCamera={setCamA}
                  avatarHeight={bl.height}
                  ariaLabel={`You at ${phase.name.toLowerCase()}: orange skeleton${top ? `, ${top.joint} circled` : ""}`}
                  overlay={overlayTag(legendYou, lowBadge)}
                >
                  {youFigure(camA)}
                </Stage>
              </div>
              <div style={{ flex: "1 1 360px", minWidth: 0 }}>
                <Stage
                  camera={camRight}
                  onCamera={setRight}
                  avatarHeight={bl.height}
                  ariaLabel={`${other.title} at ${phase.name.toLowerCase()}: dashed blue ghost${top ? `, ${top.joint} circled` : ""}`}
                  overlay={overlayTag(legendRef)}
                >
                  {refFigure(camRight)}
                </Stage>
              </div>
            </div>
          ) : (
            <Stage
              camera={camA}
              onCamera={setCamA}
              avatarHeight={bl.height}
              ariaLabel={`Overlay at ${phase.name.toLowerCase()}: you as an orange skeleton over the dashed blue ${other.title.toLowerCase()}`}
              overlay={overlayTag(
                <>
                  {legendYou}
                  {legendRef}
                </>,
                lowBadge,
              )}
            >
              {refFigure(camA)}
              {youFigure(camA)}
            </Stage>
          )}

          <div style={{ borderRadius: 24, background: "var(--soft)", padding: "14px 18px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
            <button
              type="button"
              aria-label={pb.playing ? "Pause both" : "Play both"}
              onClick={pb.toggle}
              style={{ width: 52, height: 52, borderRadius: 26, border: 0, background: "#FFD60A", color: "#140B2B", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}
            >
              {pb.playing ? <IconPause size={22} /> : <IconPlay size={22} />}
            </button>
            <div style={{ flex: "1 1 360px", display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 80, fontSize: 12, fontWeight: 700 }}>You</span>
                <Timeline
                  duration={durY}
                  t={tY}
                  fps={you.motion.fps}
                  onSeek={(v) => {
                    pb.pause();
                    pb.setT(aligned ? warpTime(v, youPhases, refPhases, durY, durR) : v);
                  }}
                  phases={youPhases}
                  fill="orange"
                  thumb={false}
                  height={10}
                  label="Your timeline"
                  phaseName={phase.name}
                />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 80, fontSize: 12, fontWeight: 700 }}>{other.kind === "reference" ? "Reference" : other.title}</span>
                <Timeline
                  duration={durR}
                  t={tR}
                  fps={other.motion.fps}
                  onSeek={(v) => {
                    pb.pause();
                    pb.setT(v);
                  }}
                  phases={refPhases}
                  fill="blue"
                  thumb={false}
                  height={10}
                  label="Reference timeline"
                  phaseName={phase.name}
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                className="pill"
                aria-pressed={aligned}
                onClick={() => setAligned(!aligned)}
                title="Time-warp your attempt so each phase lines up with the reference"
                style={aligned ? undefined : {}}
              >
                {aligned ? "Phases aligned" : "Real time"}
              </button>
              {SPEEDS.map((s) => (
                <button key={s} type="button" className="pill" aria-pressed={pb.speed === s} onClick={() => pb.setSpeed(s)}>
                  {s}×
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div role="tablist" aria-label="Movement phase" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)", marginBottom: 4 }}>PHASES</div>
            {refPhases.map((p) => (
              <button
                key={p.name}
                type="button"
                role="tab"
                className="phase-tab"
                aria-selected={p.name === phase.name}
                onClick={() => {
                  pb.pause();
                  pb.setT(p.t);
                }}
              >
                {p.name}
                <span style={{ fontSize: 12, fontWeight: 500, opacity: 0.8 }}>{p.t.toFixed(2)}s</span>
              </button>
            ))}
          </div>

          <div className="dark-card" style={{ display: "flex", flexDirection: "column", gap: 10 }} aria-live="polite">
            <div className="eyebrow" style={{ color: "#FFD60A" }}>
              WHAT&apos;S DIFFERENT AT {phase.name.toUpperCase()}
            </div>
            <div style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.35 }}>
              {top ? top.text : "No large positional differences at this moment."}
            </div>
            {lowY && (
              <div style={{ fontSize: 12, lineHeight: 1.45, color: "#FFD60A" }}>
                Your reconstruction is less certain at this frame, so treat this difference as approximate.
              </div>
            )}
            {diffs.length > 1 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowAll(!showAll)}
                  aria-expanded={showAll}
                  style={{ background: "none", border: 0, color: "#fff", padding: 0, fontSize: 13, fontWeight: 600, textDecoration: "underline" }}
                >
                  {showAll ? "Hide" : `${diffs.length - 1} more difference${diffs.length > 2 ? "s" : ""}`}
                </button>
                {showAll && (
                  <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13, lineHeight: 1.5, color: "#E9E4F7" }}>
                    {diffs.slice(1).map((d) => (
                      <li key={d.key}>{d.text}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div style={{ fontSize: 12, lineHeight: 1.45, color: "var(--on-dark-muted)" }}>
              A position, not a score. The {other.kind === "reference" ? "reference is one technique" : "earlier attempt is just another data point"}{" "}
              and can&apos;t show what&apos;s safe for your body to try.
            </div>
          </div>

          {noteOpen && (
            <form
              className="field"
              onSubmit={(e) => {
                e.preventDefault();
                if (!note.trim()) return;
                onAddNote?.(note.trim(), { t: tY, phase: phase.name });
                setNote("");
                setNoteOpen(false);
                setSavedMsg("Note saved to this attempt.");
              }}
            >
              <label htmlFor="note" className="label">
                Note at {phase.name.toLowerCase()} ({tY.toFixed(2)}s)
              </label>
              <textarea id="note" className="input" value={note} onChange={(e) => setNote(e.target.value)} autoFocus placeholder="e.g. Felt rushed on the toss — try a slower count." />
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" className="btn btn-sm">
                  Save note
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setNoteOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
          {savedMsg && (
            <div role="status" className="muted" style={{ fontSize: 13 }}>
              {savedMsg}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
            {onAddNote && (
              <button type="button" className="btn btn-outline" style={{ flex: 1, padding: 0 }} onClick={() => { setNoteOpen(true); setSavedMsg(""); }}>
                Add note
              </button>
            )}
            <Link href={practiceHref} className="btn btn-yellow e-x" style={{ flex: 1.5, fontSize: 22, padding: 0 }}>
              Practice again
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}
