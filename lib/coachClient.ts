"use client";

import type { Avatar } from "./skeleton";
import { jointAngles, J, boneLengths } from "./skeleton";
import { type Motion, duration, poseAt, retargetMotion } from "./motion";
import type { AnalyzeRequest, CoachAnalysis, PoseSample } from "./coach";
import { keyPositionDiffs } from "./progress";

/** Summarise a reconstructed motion at the frame times sent to the AI. */
export function poseSummary(m: Motion, avatar: Avatar, times: number[], confidence: number, issues: string[]) {
  const { poses, hand } = retargetMotion(m, avatar, { matchHand: false });
  const H = boneLengths(avatar).height;
  const d = duration(m);
  const samples: PoseSample[] = times.map((t) => {
    const tt = Math.min(d, t);
    const p = poseAt(poses, m.fps, tt);
    const a = jointAngles(p, hand);
    const fi = Math.round(tt * m.fps);
    const side = hand === "r" ? "right" : "left";
    return {
      t: tt,
      confidence: m.jointConf ? Math.min(...m.jointConf[fi]) : m.conf[fi] ?? 1,
      angles: {
        [`${side} elbow`]: a.elbow,
        [`${side} shoulder`]: a.shoulder,
        "front knee": a.frontKnee,
        "back knee": a.backKnee,
        "trunk tilt": a.trunk,
      },
      wristAboveHead: ((p[J.head][1] - p[J[`${hand}Wr`]][1]) / H) * 100,
    };
  });
  return { confidence, issues, samples };
}

export function referenceSummary(m: Motion, ref: Motion, refName: string, avatar: Avatar) {
  return { name: refName, differences: keyPositionDiffs(m, ref, avatar).map((r) => ({ phase: r.phase, detail: r.diff?.detail ?? null })) };
}

export async function requestAnalysis(body: AnalyzeRequest): Promise<CoachAnalysis> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.analysis) throw new Error(json.error || `AI coach request failed (${res.status}).`);
  return json.analysis as CoachAnalysis;
}
