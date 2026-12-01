"use client";

import { useSyncExternalStore } from "react";
import type { Movement } from "./catalog";
import { getSportDef } from "./catalog";
import type { Avatar } from "./skeleton";
import { type Motion, duration } from "./motion";
import { extractMotion, captureFrames, framesFor, FootageError } from "./pose";
import { detectStages, evenStages } from "./stages";
import { computeMeasures, type MeasureResult } from "./measures";
import { rangeFor, sourcesFor } from "./research";
import { poseSummary, requestAnalysis } from "./coachClient";
import { putVideo } from "./videoStore";
import { actions, uid, overallConfidence } from "./store";
import type { CoachAnalysis } from "./coach";

export type StepState = "pending" | "active" | "done" | "warn" | "skipped";
export type Step = { id: string; title: string; detail: string; state: StepState; progress?: number };

export type Job = {
  id: string;
  movement: Movement;
  fileName: string;
  status: "running" | "done" | "error" | "cancelled";
  steps: Step[];
  live: { frame: number; count: number; img: string | null; screen: number[] | null; aspect: number } | null;
  motion?: Motion;
  attemptId?: string;
  error?: string;
  startedAt: number;
};

let job: Job | null = null;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<Job>) => {
  if (!job) return;
  job = { ...job, ...patch };
  emit();
};
const setStep = (id: string, patch: Partial<Step>) => {
  if (!job) return;
  job = { ...job, steps: job.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
  emit();
};

export function useJob(): Job | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => job,
    () => null,
  );
}

export function cancelJob() {
  controller?.abort();
}

export type AnalysisInput = {
  file: Blob;
  fileName: string;
  start: number;
  end: number;
  movement: Movement;
  hand: "r" | "l";
  level: string;
  keepVideo: boolean;
  avatar: Avatar;
  goal?: string;
  footage: { title: string; detail: string }[];
  width: number;
  height: number;
};

/** Run the full analysis in the background; the processing page just watches it. */
export function startAnalysis(input: AnalysisInput): string {
  controller?.abort();
  controller = new AbortController();
  const signal = controller.signal;
  const mv = input.movement;
  const sport = getSportDef(mv.sport)!;
  const sources = sourcesFor(mv.id);
  const hasRanges = mv.measures.some((m) => rangeFor(mv.id, m.key));
  job = {
    id: uid(),
    movement: mv,
    fileName: input.fileName,
    status: "running",
    startedAt: Date.now(),
    live: null,
    steps: [
      { id: "landmarks", title: "Body landmarks detected", detail: "Finding your body in every frame", state: "active", progress: 0 },
      { id: "rebuild", title: "Movement rebuilt in 3D", detail: "Scaled to your profile measurements", state: "pending" },
      { id: "stages", title: `Splitting into the ${mv.stages.length} ${mv.model.toLowerCase().replace(/^\d+-stage /, "")} stages`, detail: `Finding ${mv.stages.slice(1, 4).map((s) => s.toLowerCase()).join(", ")}…`, state: "pending" },
      { id: "angles", title: "Measuring joint angles", detail: mv.measures.length ? [...new Set(mv.measures.map((m) => m.label.toLowerCase()))].slice(0, 4).join(", ") : "No angle measures defined for this movement yet", state: "pending" },
      { id: "ranges", title: "Comparing with published ranges", detail: hasRanges ? sources.map((s) => s.short).join(" · ") : "No published ranges on file for this movement yet", state: "pending" },
      { id: "coach", title: "AI coach review", detail: "Reviewing key frames of your video", state: "pending" },
    ],
  };
  emit();
  void run(input, signal, sport.name, hasRanges);
  return job.id;
}

async function run(input: AnalysisInput, signal: AbortSignal, sportName: string, hasRanges: boolean) {
  const mv = input.movement;
  const url = URL.createObjectURL(input.file);
  const canvas = document.createElement("canvas");
  try {
    // 0. keep the original on this device if allowed
    let videoKey: string | null = null;
    if (input.keepVideo) {
      videoKey = "vid-" + uid();
      await putVideo(videoKey, input.file).catch(() => (videoKey = null));
    }

    // 1-2. landmarks + 3D rebuild
    let motion: Motion | undefined;
    let confidence = 0;
    let issues: string[] = [];
    try {
      const r = await extractMotion(url, {
        start: input.start,
        end: input.end,
        hand: input.hand,
        implement: mv.sport === "tennis" ? "racquet" : undefined,
        signal,
        onProgress: (p) => setStep("landmarks", { progress: p }),
        onFrame: (i, count, screen, video) => {
          if (i % 2 && i !== count - 1) return;
          const w = 360;
          canvas.width = w;
          canvas.height = Math.round((w * (video.videoHeight || 9)) / (video.videoWidth || 16));
          canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
          set({ live: { frame: i + 1, count, img: canvas.toDataURL("image/jpeg", 0.6), screen, aspect: (video.videoWidth || 16) / (video.videoHeight || 9) } });
        },
      });
      if (r.confidence < 0.5) throw new FootageError("Tracking was too unreliable on this clip to measure angles.");
      motion = r.motion;
      confidence = r.confidence;
      issues = r.issues;
      const detected = r.motion.conf.filter((c) => c > 0.2).length;
      setStep("landmarks", { state: "done", detail: `33 points in ${detected} of ${r.motion.frames.length} frames`, progress: 1 });
      setStep("rebuild", { state: "done" });
      set({ motion });
    } catch (e) {
      if (signal.aborted) throw e;
      const why = e instanceof FootageError ? e.message : "Body tracking failed on this clip.";
      issues = [`Angles couldn't be measured: ${why}`];
      setStep("landmarks", { state: "warn", detail: why, progress: 1 });
      setStep("rebuild", { state: "skipped", detail: "Skipped: no reliable body tracking" });
    }
    const dur = motion ? duration(motion) : input.end - input.start;

    // 3-5. stages, angles, ranges (when stages don't depend on the AI)
    setStep("stages", { state: "active" });
    const needsAi = !(motion && (mv.variantOf === "serve" || mv.libraryId));
    let stages = needsAi ? evenStages(mv.stages, dur) : detectStages(motion, mv, dur, input.avatar);
    let measures: MeasureResult[] = [];
    const measureNow = () => {
      if (!motion) return;
      measures = computeMeasures({ ...motion, phases: stages }, mv, stages);
    };
    if (!needsAi) {
      setStep("stages", { state: "done", detail: stages.map((s) => s.name).join(" · ") });
      setStep("angles", { state: "active" });
      measureNow();
      setStep("angles", { state: motion ? "done" : "skipped", detail: measures.length ? `${measures.length} measures` : "Nothing to measure" });
      setStep("ranges", { state: hasRanges ? "done" : "skipped" });
    } else {
      setStep("stages", { detail: "The AI coach will locate the stages in your frames" });
    }

    // 6. AI coach
    setStep("coach", { state: "active" });
    const frames = await captureFrames(url, input.start, input.end, framesFor(input.end - input.start));
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    setStep("coach", { detail: `Reviewing ${frames.length} frames of your video · usually 20–60 s` });
    let analysis: CoachAnalysis | undefined;
    let analysisError: string | undefined;
    try {
      analysis = await requestAnalysis(
        {
          sport: sportName,
          skill: mv.name,
          level: input.level,
          hand: input.hand,
          goal: input.goal,
          frames,
          pose: motion ? poseSummary(motion, input.avatar, frames.map((f) => f.t), confidence, issues) : null,
          reference: null,
          stages: mv.stages,
          measures: measures.map((m) => ({
            label: m.label,
            stage: m.stage,
            value: m.value,
            range: m.range ? `${m.range.lo}–${m.range.hi}°` : null,
            status: m.status,
            confidence: m.conf,
          })),
        },
        signal,
      );
      setStep("coach", { state: "done", detail: analysis.verdict === "cannot_assess" ? "Couldn't assess: see the report" : "Feedback ready" });
    } catch (e) {
      if (signal.aborted) throw e;
      analysisError = (e as Error).message;
      setStep("coach", { state: "warn", detail: analysisError });
    }
    if (needsAi) {
      stages = analysis?.stages?.length ? detectStages(motion, mv, dur, input.avatar, analysis.stages) : evenStages(mv.stages, dur);
      const fromAi = !!analysis?.stages?.length;
      setStep("stages", { state: fromAi ? "done" : "warn", detail: fromAi ? "Located by the AI coach in your frames" : "Evenly spaced (stages couldn't be located)" });
      measureNow();
      setStep("angles", { state: motion && measures.length ? "done" : "skipped", detail: measures.length ? `${measures.length} measures` : motion ? "No angle measures defined for this movement yet" : "Skipped: no reliable body tracking" });
      setStep("ranges", { state: hasRanges && measures.length ? "done" : "skipped" });
    }

    const attempt = actions.addAttempt({
      skillId: mv.libraryId ?? mv.id,
      movementId: mv.id,
      sport: mv.sport,
      skillName: mv.name,
      motion: motion ? { ...motion, phases: stages } : undefined,
      stages,
      measures,
      frames: frames.map((f) => ({ t: f.t, src: f.thumb })),
      confidence: motion ? confidence || overallConfidence(motion) : 0,
      issues,
      footage: input.footage,
      analysis,
      analysisError,
      analyzedAt: analysis ? Date.now() : undefined,
      video: { key: videoKey, name: input.fileName, start: input.start, end: input.end, width: input.width, height: input.height },
    });
    set({ status: "done", attemptId: attempt.id });
  } catch (e) {
    const cancelled = signal.aborted || (e as Error).name === "AbortError";
    set({ status: cancelled ? "cancelled" : "error", error: cancelled ? undefined : (e as Error).message });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function clearJob() {
  job = null;
  emit();
}
