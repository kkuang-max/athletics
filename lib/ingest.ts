import type { Avatar } from "./skeleton";
import { type Motion, duration, retargetMotion, type Phase } from "./motion";
import { dtwMap, mapPhases } from "./analysis";
import { J } from "./skeleton";

/** Detect an attempt's phases by aligning it to the reference (DTW). */
export function phasesFromReference(attempt: Motion, ref: Motion, avatar: Avatar): Phase[] {
  const R = retargetMotion(ref, { ...avatar, hand: attempt.hand }, { matchHand: true }).poses;
  const A = retargetMotion(attempt, { ...avatar, hand: attempt.hand }, { matchHand: false }).poses;
  const map = dtwMap(R, A);
  return mapPhases(ref.phases, ref.fps, map, attempt.fps);
}

/** Generic phases for an uploaded reference: start, peak hand speed, finish. */
export function autoPhases(m: Motion): Phase[] {
  const w = J[`${m.hand}Wr`] * 3;
  let best = 0;
  let bestV = -1;
  for (let i = 1; i < m.frames.length; i++) {
    const a = m.frames[i - 1];
    const b = m.frames[i];
    const v = Math.hypot(b[w] - a[w], b[w + 1] - a[w + 1], b[w + 2] - a[w + 2]);
    if (v > bestV) {
      bestV = v;
      best = i;
    }
  }
  const d = duration(m);
  const peak = best / m.fps;
  const phases: Phase[] = [{ name: "Start", t: 0 }];
  if (peak > 0.15 * d) phases.push({ name: "Load", t: Math.round(peak * 0.55 * 100) / 100 });
  phases.push({ name: "Peak speed", t: Math.round(peak * 100) / 100 });
  if (d - peak > 0.2) phases.push({ name: "Finish", t: Math.round((peak + (d - peak) * 0.5) * 100) / 100 });
  return phases;
}
