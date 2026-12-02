"use client";

import { useMemo } from "react";
import { useStore, type Attempt } from "@/lib/store";
import { movementFor, type Movement } from "@/lib/catalog";
import { computeMeasures, type MeasureResult } from "@/lib/measures";
import { evenStages } from "@/lib/stages";
import { duration, type Motion, type Phase } from "@/lib/motion";
import { getModel } from "@/lib/catalog";
import { sourcesFor } from "@/lib/research";

export type AttemptCtx = {
  attempt: Attempt;
  movement: Movement;
  stages: Phase[];
  measures: MeasureResult[];
  dur: number;
  fps: number;
  aspect: number;
  hrefs: Record<number, string>;
  libMotion: Motion | null;
  /** Curated reference (tennis) vs illustrative hand-posed model. */
  modelCurated: boolean;
  /** Published ranges back this movement's measures. */
  sourced: boolean;
  previous: Attempt | null;
};

/** Everything the attempt screens need, derived once (handles older attempts too). */
export function useAttempt(id: string) {
  const s = useStore();
  const ctx = useMemo<AttemptCtx | null>(() => {
    const attempt = s.attempts.find((a) => a.id === id);
    if (!attempt) return null;
    const movement =
      movementFor(attempt.movementId ?? attempt.skillId, attempt.sport, attempt.skillName) ??
      ({
        id: attempt.skillId,
        sport: attempt.sport ?? "tennis",
        name: attempt.skillName ?? "Movement",
        camera: "Side-on",
        model: "Phases",
        stages: ["Start", "Middle", "End"],
        measures: [],
      } as Movement);
    const fps = attempt.motion?.fps ?? 30;
    const dur = attempt.motion ? duration(attempt.motion) : attempt.video ? attempt.video.end - attempt.video.start : 2;
    const stages =
      attempt.stages && attempt.stages.length === movement.stages.length
        ? attempt.stages
        : attempt.motion && attempt.motion.phases.length === movement.stages.length
          ? attempt.motion.phases
          : evenStages(movement.stages, dur);
    const measures = attempt.measures ?? (attempt.motion ? computeMeasures(attempt.motion, movement, stages) : []);
    const base = `/movements/${attempt.id}`;
    const model = getModel(movement);
    const same = s.attempts
      .filter((a) => !!a.sample === !!attempt.sample && (a.movementId ?? a.skillId) === (attempt.movementId ?? attempt.skillId) && a.createdAt < attempt.createdAt)
      .sort((a, b) => b.createdAt - a.createdAt);
    return {
      attempt,
      movement,
      stages,
      measures,
      dur,
      fps,
      aspect: attempt.motion?.aspect ?? (attempt.video ? attempt.video.width / (attempt.video.height || 1) : 16 / 9),
      hrefs: { 0: `/analyze?movement=${movement.id}`, 1: `/analyze/video?movement=${movement.id}`, 2: base, 3: `${base}/technique`, 4: `${base}/compare`, 5: `${base}/report` },
      libMotion: model?.motion ?? null,
      modelCurated: !!model?.curated,
      sourced: sourcesFor(movement.id).length > 0,
      previous: same[0] ?? null,
    } as AttemptCtx;
  }, [s.attempts, id]);
  return { s, ctx };
}
