import type { Attempt } from "./store";
import { movementFor, type Movement } from "./catalog";
import { computeMeasures } from "./measures";
import { duration } from "./motion";
import { evenStages } from "./stages";

export function attemptsFor(attempts: Attempt[], movement: Movement) {
  const matching = attempts
    .filter(
      (a) =>
        (movementFor(a.movementId ?? a.skillId, a.sport, a.skillName)?.id ??
          a.movementId) === movement.id,
    )
    .sort((a, b) => a.createdAt - b.createdAt);
  return matching.some((a) => !a.sample)
    ? matching.filter((a) => !a.sample)
    : matching;
}

export function measuresFor(a: Attempt, movement: Movement) {
  if (a.measures) return a.measures;
  if (!a.motion) return [];
  const stages =
    a.stages ??
    (a.motion.phases.length === movement.stages.length
      ? a.motion.phases
      : evenStages(movement.stages, duration(a.motion)));
  return computeMeasures(a.motion, movement, stages);
}

export function rangeDistance(
  value: number,
  range: { lo: number; hi: number },
) {
  return Math.max(range.lo - value, value - range.hi, 0);
}
