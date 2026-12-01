"use client";

import Link from "next/link";
import type { JointName } from "@/lib/skeleton";
import type { MeasureKey } from "@/lib/catalog";
import type { Phase } from "@/lib/motion";
import { currentPhase } from "@/lib/analysis";
import { formatDate } from "@/lib/resolve";
import { getSportDef } from "@/lib/catalog";
import type { AttemptCtx } from "./useAttempt";
import { IconPause, IconPlay, IconStepBack, IconStepFwd } from "@/components/Icons";

export function jointFor(key: MeasureKey, hand: "r" | "l"): JointName {
  const o = hand === "r" ? "l" : "r";
  switch (key) {
    case "frontKneeFlex":
      return `${o}Knee` as JointName;
    case "backKneeFlex":
      return `${hand}Knee` as JointName;
    case "elbowFlex":
    case "shoulderElev":
      return `${hand}El` as JointName;
    case "offElbowFlex":
      return `${o}El` as JointName;
    case "trunkIncl":
      return "neck";
  }
}

export const stageAt = (stages: Phase[], t: number) => currentPhase(stages, t)?.name ?? stages[0]?.name;

/** Time to show for a stage: the moment a measure was taken there, else the stage start. */
export function stageTime(ctx: AttemptCtx, name: string) {
  const m = ctx.measures.find((x) => x.stage === name);
  if (m) return m.t;
  return ctx.stages.find((s) => s.name === name)?.t ?? 0;
}

export function metaLine(ctx: AttemptCtx) {
  return `${getSportDef(ctx.movement.sport)?.name ?? ""} · ${ctx.movement.name} · ${formatDate(ctx.attempt.createdAt)}`;
}

export function PlayerControls({
  playing,
  onToggle,
  onStep,
  frame,
  frames,
  speed,
  onSpeed,
}: {
  playing: boolean;
  onToggle: () => void;
  onStep: (d: 1 | -1) => void;
  frame: number;
  frames: number;
  speed: number;
  onSpeed: () => void;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <button type="button" className="round-btn" style={{ width: 44, height: 44 }} aria-label={playing ? "Pause" : "Play"} onClick={onToggle}>
        {playing ? <IconPause size={18} /> : <IconPlay size={18} />}
      </button>
      <button type="button" className="round-btn" style={{ width: 44, height: 44 }} aria-label="Previous frame" onClick={() => onStep(-1)}>
        <IconStepBack size={18} />
      </button>
      <button type="button" className="round-btn" style={{ width: 44, height: 44 }} aria-label="Next frame" onClick={() => onStep(1)}>
        <IconStepFwd size={18} />
      </button>
      <span style={{ flex: 1 }} />
      <span className="e-n" style={{ fontSize: 18, color: "var(--muted)" }}>
        Frame {frame} / {frames} ·{" "}
        <button type="button" onClick={onSpeed} aria-label={`Playback speed ${speed}×, change`} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", textDecoration: "underline" }}>
          {speed}×
        </button>
      </span>
    </div>
  );
}

export function NoVideoNote({ ctx }: { ctx: AttemptCtx }) {
  if (ctx.attempt.video?.key || ctx.attempt.sample) return null;
  return (
    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
      Original video not kept, so you&apos;re seeing your movement rebuilt in 3D. Turn on &quot;Keep original videos&quot; in <Link href="/profile">Profile</Link> to see your clip here next time.
    </p>
  );
}

export const fmtT = (t: number) => `0:${t.toFixed(1).padStart(4, "0")}`;
