import type { Avatar } from "./skeleton";
import { type Motion, duration, poseAt, retargetMotion } from "./motion";
import { differences, warpTime } from "./analysis";
import { phasesFromReference } from "./ingest";

/** For each reference phase, the largest observable difference in this attempt (or null if close). */
export function keyPositionDiffs(attempt: Motion, ref: Motion, avatar: Avatar) {
  const Y = retargetMotion(attempt, avatar, { matchHand: false });
  const R = retargetMotion(ref, avatar, { matchHand: true });
  const same =
    attempt.phases.length === ref.phases.length && attempt.phases.every((p, i) => p.name === ref.phases[i].name);
  const yp = same ? attempt.phases : phasesFromReference(attempt, ref, avatar);
  return ref.phases.map((p) => {
    const ty = warpTime(p.t, ref.phases, yp, duration(ref), duration(attempt));
    const d = differences(poseAt(Y.poses, attempt.fps, ty), poseAt(R.poses, ref.fps, p.t), Y.hand, avatar.heightCm);
    return { phase: p.name, diff: d[0] ?? null };
  });
}
