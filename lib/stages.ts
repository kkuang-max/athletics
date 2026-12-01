import { J } from "./skeleton";
import type { Avatar } from "./skeleton";
import { type Motion, type Phase, duration, frameToPose } from "./motion";
import type { Movement } from "./catalog";
import { measureValue } from "./measures";
import { phasesFromReference } from "./ingest";
import { getLibraryMovement } from "./library";

const r2 = (t: number) => Math.round(t * 100) / 100;

/** Evenly spaced stages, the fallback when nothing better is available. */
export function evenStages(names: string[], dur: number): Phase[] {
  return names.map((name, i) => ({ name, t: r2((dur * i) / names.length) }));
}

/** Make stage times strictly increasing and inside the clip. */
function tidy(stages: Phase[], dur: number): Phase[] {
  let last = -1;
  return stages.map((s, i) => {
    const t = Math.min(dur - 0.01 * (stages.length - i), Math.max(last + 0.01, s.t));
    last = t;
    return { name: s.name, t: r2(Math.max(0, t)) };
  });
}

/** Serve stages from events: toss release, deepest knee bend (trophy) and contact (highest hitting hand). */
function serveStages(m: Motion, names: string[]): Phase[] {
  const n = m.frames.length;
  const dur = duration(m);
  const poses = m.frames.map(frameToPose);
  const hand = m.hand;
  const o = hand === "r" ? "l" : "r";
  const lo = Math.floor(n * 0.25);
  const hi = Math.max(lo + 1, Math.floor(n * 0.95));
  let contact = lo;
  for (let f = lo; f < hi; f++) if (poses[f][J[`${hand}Wr`]][1] < poses[contact][J[`${hand}Wr`]][1]) contact = f;
  let trophy = Math.floor(n * 0.1);
  for (let f = trophy; f < contact; f++)
    if (measureValue(poses[f], "frontKneeFlex", hand) > measureValue(poses[trophy], "frontKneeFlex", hand)) trophy = f;
  let release = -1;
  for (let f = 1; f < trophy; f++) {
    const p = poses[f];
    if (p[J[`${o}Wr`]][1] < p[J[`${o}Sh`]][1]) {
      release = f;
      break;
    }
  }
  const T = (f: number) => f / m.fps;
  const tc = T(contact);
  const tt = T(trophy);
  const tr = release > 0 ? T(release) : tt * 0.45;
  const times = [0, tr, tr + (tt - tr) * 0.3, tt, tt + (tc - tt) * 0.55, tc, tc + (dur - tc) * 0.08, tc + (dur - tc) * 0.45];
  return tidy(names.map((name, i) => ({ name, t: times[i] ?? dur })), dur);
}

/**
 * Split an attempt into the movement's stages, using the best evidence we have:
 * detected events (serves), time alignment with a 3D reference, or stage
 * times read from the frames by the AI coach.
 */
export function detectStages(m: Motion | undefined, mv: Movement, dur: number, avatar: Avatar, aiStages?: Phase[] | null): Phase[] {
  if (m && mv.variantOf === "serve" && mv.stages.length === 8) return serveStages(m, mv.stages);
  const lib = mv.libraryId ? getLibraryMovement(mv.libraryId) : undefined;
  if (m && lib && lib.motion.phases.every((p, i) => p.name === mv.stages[i])) {
    return tidy(phasesFromReference(m, lib.motion, avatar), duration(m));
  }
  if (aiStages && aiStages.length) {
    const byName = new Map(aiStages.map((s) => [s.name.toLowerCase(), s.t]));
    if (mv.stages.every((n) => byName.has(n.toLowerCase())))
      return tidy(mv.stages.map((name) => ({ name, t: byName.get(name.toLowerCase())! })), dur);
  }
  return evenStages(mv.stages, dur);
}
