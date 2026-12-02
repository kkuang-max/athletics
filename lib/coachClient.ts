"use client";

import type { Avatar } from "./skeleton";
import { jointAngles, J, boneLengths } from "./skeleton";
import { type Motion, duration, poseAt, retargetMotion } from "./motion";
import { CoachAnalysisSchema, type AnalyzeRequest, type CoachAnalysis, type PoseSample } from "./coach";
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

const CLIENT_TIMEOUT_MS = 150_000;

export async function requestAnalysis(body: AnalyzeRequest, signal?: AbortSignal): Promise<CoachAnalysis> {
  // Our own time limit, so a stalled request can't leave the page spinning forever.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CLIENT_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);
  if (signal?.aborted) controller.abort();
  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.analysis) {
      const parsed = CoachAnalysisSchema.safeParse(json.analysis);
      if (!parsed.success) throw new Error("The AI coach returned incomplete feedback. Try again from your report.");
      return parsed.data;
    }
    if (json.error) throw new Error(json.error);
    if (res.status === 504 || res.status === 524)
      throw new Error("The AI coach ran out of time on the server. Try a shorter clip, or tap Get AI feedback to retry.");
    if (res.status === 413) throw new Error("The clip's frames were too large to send. Trim the clip shorter and try again.");
    throw new Error(`AI coach request failed (${res.status}).`);
  } catch (e) {
    if (timedOut) throw new Error("The AI coach took too long to respond. Open the attempt and tap Get AI feedback to retry.");
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
