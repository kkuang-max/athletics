import { J, type Pose, angleBetween, sub, jointAngles } from "./skeleton";
import type { Phase, Motion } from "./motion";
import { frameToPose, duration } from "./motion";
import type { MeasureDef, MeasureKey, Movement } from "./catalog";
import { rangeFor, type ReferenceRange } from "./research";

export type MeasureStatus = "below" | "within" | "above" | "none";

export type MeasureResult = {
  key: MeasureKey;
  label: string;
  sub: string;
  stage: string;
  value: number;
  t: number;
  conf: number;
  range: { lo: number; hi: number } | null;
  status: MeasureStatus;
};

const ang = (p: Pose, a: number, b: number, c: number) => angleBetween(sub(p[a], p[b]), sub(p[c], p[b]));

/** Joint angle in the convention the research uses (flexion = 0° when straight). */
export function measureValue(p: Pose, key: MeasureKey, hand: "r" | "l"): number {
  const o = hand === "r" ? "l" : "r";
  const a = jointAngles(p, hand);
  switch (key) {
    case "frontKneeFlex":
      return 180 - ang(p, J[`${o}Hip`], J[`${o}Knee`], J[`${o}Ank`]);
    case "backKneeFlex":
      return 180 - ang(p, J[`${hand}Hip`], J[`${hand}Knee`], J[`${hand}Ank`]);
    case "elbowFlex":
      return 180 - ang(p, J[`${hand}Sh`], J[`${hand}El`], J[`${hand}Wr`]);
    case "offElbowFlex":
      return 180 - ang(p, J[`${o}Sh`], J[`${o}El`], J[`${o}Wr`]);
    case "trunkIncl":
      return a.trunk;
    case "shoulderElev":
      return a.shoulder;
  }
}

const JOINTS_OF: Record<MeasureKey, (h: "r" | "l") => string[]> = {
  frontKneeFlex: (h) => [`${h === "r" ? "l" : "r"}Hip`, `${h === "r" ? "l" : "r"}Knee`, `${h === "r" ? "l" : "r"}Ank`],
  backKneeFlex: (h) => [`${h}Hip`, `${h}Knee`, `${h}Ank`],
  elbowFlex: (h) => [`${h}Sh`, `${h}El`, `${h}Wr`],
  offElbowFlex: (h) => [`${h === "r" ? "l" : "r"}Sh`, `${h === "r" ? "l" : "r"}El`, `${h === "r" ? "l" : "r"}Wr`],
  trunkIncl: () => ["neck", "rHip", "lHip"],
  shoulderElev: (h) => [`${h}Sh`, `${h}El`, "neck"],
};

export function stageWindow(stages: Phase[], name: string, end: number): [number, number] | null {
  const i = stages.findIndex((s) => s.name === name);
  if (i < 0) return null;
  return [stages[i].t, stages[i + 1]?.t ?? end];
}

export function statusOf(v: number, r: ReferenceRange | { lo: number; hi: number } | null): MeasureStatus {
  if (!r) return "none";
  return v < r.lo ? "below" : v > r.hi ? "above" : "within";
}

/** Compute a movement's measures from a motion whose phases are the movement's stages. */
export function computeMeasures(m: Motion, movement: Movement, stages: Phase[]): MeasureResult[] {
  const d = duration(m);
  const out: MeasureResult[] = [];
  for (const def of movement.measures) {
    const win = stageWindow(stages, def.stage, d);
    if (!win) continue;
    const r = pick(m, def, win);
    if (!r) continue;
    const range = rangeFor(movement.id, def.key);
    out.push({
      key: def.key,
      label: def.label,
      sub: def.sub,
      stage: def.stage,
      value: Math.round(r.value),
      t: Math.round(r.t * 100) / 100,
      conf: Math.round(r.conf * 100) / 100,
      range: range ? { lo: range.lo, hi: range.hi } : null,
      status: statusOf(Math.round(r.value), range),
    });
  }
  return out;
}

/** Below this, a joint was guessed rather than seen. */
const MIN_PICK_CONF = 0.2;

function pick(m: Motion, def: MeasureDef, [t0, t1]: [number, number]) {
  const f0 = Math.max(0, Math.round(t0 * m.fps));
  const f1 = Math.min(m.frames.length - 1, Math.max(f0, Math.round(t1 * m.fps) - 1));
  const at = (f: number) => {
    const p = frameToPose(m.frames[f]);
    const jc = m.jointConf?.[f];
    const conf = jc ? Math.min(...JOINTS_OF[def.key](m.hand).map((j) => jc[J[j as keyof typeof J]] ?? 1)) : m.conf[f] ?? 1;
    return { value: measureValue(p, def.key, m.hand), t: f / m.fps, conf };
  };
  // Only use frames where the joints were actually seen (not guessed across a
  // long gap, e.g. while under water), when the stage has any.
  const all = Array.from({ length: f1 - f0 + 1 }, (_, i) => at(f0 + i));
  const seen = all.filter((c) => c.conf >= MIN_PICK_CONF);
  const pool = seen.length ? seen : all;
  if (def.pick === "start") return pool[0];
  if (def.pick === "end") return pool[pool.length - 1];
  let best = pool[0];
  for (const c of pool) if (def.pick === "max" ? c.value > best.value : c.value < best.value) best = c;
  return best;
}
