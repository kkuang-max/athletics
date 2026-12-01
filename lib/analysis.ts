import { J, type Pose, type JointName, norm, sub, pelvisOf, jointAngles, type AngleKey, len, UNITS_PER_CM } from "./skeleton";
import type { Phase } from "./motion";

// ---------- temporal alignment ----------
const FEATURE_BONES: [JointName, JointName][] = [
  ["rSh", "rEl"],
  ["rEl", "rWr"],
  ["lSh", "lEl"],
  ["lEl", "lWr"],
  ["rHip", "rKnee"],
  ["rKnee", "rAnk"],
  ["lHip", "lKnee"],
  ["lKnee", "lAnk"],
];

function features(p: Pose): number[] {
  const f: number[] = [];
  for (const [a, b] of FEATURE_BONES) f.push(...norm(sub(p[J[b]], p[J[a]])));
  const trunk = norm(sub(p[J.neck], pelvisOf(p)));
  f.push(...trunk.map((v) => v * 2));
  return f;
}

/**
 * Dynamic time warping between two clips on bone-direction features.
 * Returns, for every frame of `a`, the matching (fractional) frame of `b`.
 */
export function dtwMap(a: Pose[], b: Pose[]): number[] {
  const step = Math.max(1, Math.ceil(Math.max(a.length, b.length) / 150));
  const ai = a.filter((_, i) => i % step === 0);
  const bi = b.filter((_, i) => i % step === 0);
  const fa = ai.map(features);
  const fb = bi.map(features);
  const n = fa.length;
  const m = fb.length;
  const dist = (i: number, j: number) => {
    let s = 0;
    for (let k = 0; k < fa[i].length; k++) {
      const d = fa[i][k] - fb[j][k];
      s += d * d;
    }
    return Math.sqrt(s);
  };
  const D = new Float64Array((n + 1) * (m + 1)).fill(Infinity);
  const idx = (i: number, j: number) => i * (m + 1) + j;
  D[idx(0, 0)] = 0;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      D[idx(i, j)] = dist(i - 1, j - 1) + Math.min(D[idx(i - 1, j)], D[idx(i, j - 1)], D[idx(i - 1, j - 1)]);
  // backtrack
  const matches: number[][] = Array.from({ length: n }, () => []);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    matches[i - 1].push(j - 1);
    const diag = D[idx(i - 1, j - 1)];
    const up = D[idx(i - 1, j)];
    const left = D[idx(i, j - 1)];
    if (diag <= up && diag <= left) {
      i--;
      j--;
    } else if (up < left) i--;
    else j--;
  }
  const coarse = matches.map((ms) => (ms.length ? ms.reduce((s, x) => s + x, 0) / ms.length : 0));
  // enforce monotonic and expand back to full resolution
  for (let k = 1; k < coarse.length; k++) coarse[k] = Math.max(coarse[k], coarse[k - 1]);
  return a.map((_, k) => {
    const c = k / step;
    const lo = Math.min(coarse.length - 1, Math.floor(c));
    const hi = Math.min(coarse.length - 1, lo + 1);
    const v = coarse[lo] + (coarse[hi] - coarse[lo]) * (c - lo);
    return Math.min(b.length - 1, v * step);
  });
}

/** Map reference phases onto another clip using a DTW frame map (ref frame -> other frame). */
export function mapPhases(refPhases: Phase[], refFps: number, map: number[], otherFps: number): Phase[] {
  return refPhases.map((p) => {
    const fi = Math.min(map.length - 1, Math.round(p.t * refFps));
    return { name: p.name, t: Math.round((map[fi] / otherFps) * 100) / 100 };
  });
}

/** Piecewise-linear time warp between matching phase lists. */
export function warpTime(t: number, from: Phase[], to: Phase[], fromDur: number, toDur: number) {
  const fs = [...from.map((p) => p.t), fromDur];
  const ts = [...to.map((p) => p.t), toDur];
  if (t <= fs[0]) return ts[0];
  for (let k = 0; k < fs.length - 1; k++) {
    if (t <= fs[k + 1]) {
      const span = fs[k + 1] - fs[k] || 1;
      return ts[k] + ((t - fs[k]) / span) * (ts[k + 1] - ts[k]);
    }
  }
  return toDur;
}

export function currentPhase(phases: Phase[], t: number) {
  let cur = phases[0];
  for (const p of phases) if (t + 1e-6 >= p.t) cur = p;
  return cur;
}

// ---------- differences ----------
export type Difference = {
  key: string;
  joint: JointName;
  magnitude: number; // normalised 0..∞ (1 = threshold)
  text: string;
  detail: string;
};

/**
 * Describe observable positioning differences between two retargeted poses of
 * the same avatar. Positions, not scores: we only say what is different.
 */
export function differences(you: Pose, ref: Pose, hand: "r" | "l", heightCm: number): Difference[] {
  const o = hand === "r" ? "l" : "r";
  const side = hand === "r" ? "right" : "left";
  const offSide = hand === "r" ? "left" : "right";
  const ay = jointAngles(you, hand);
  const ar = jointAngles(ref, hand);
  const out: Difference[] = [];
  const H = heightCm * UNITS_PER_CM;

  // Elbow height relative to the shoulder line
  const elbowRel = (p: Pose) => (p[J[`${hand}El`]][1] - p[J[`${hand}Sh`]][1]) / H;
  const de = elbowRel(you) - elbowRel(ref);
  if (Math.abs(de) > 0.05) {
    const lower = de > 0;
    out.push({
      key: "elbow-height",
      joint: `${hand}El`,
      magnitude: Math.abs(de) / 0.05,
      text: lower
        ? `Your racquet elbow is lower than the reference's, closer to your ribs than to your shoulder line.`
        : `Your racquet elbow is higher than the reference's, above your shoulder line.`,
      detail: `${side} elbow about ${Math.round(Math.abs(de) * heightCm)} cm ${lower ? "lower" : "higher"} relative to the shoulder`,
    });
  }

  // Racquet-hand reach (height of the wrist above the head)
  const reach = (p: Pose) => (p[J.head][1] - p[J[`${hand}Wr`]][1]) / H;
  const dr = reach(ref) - reach(you);
  if (Math.abs(dr) > 0.06 && (reach(ref) > 0.05 || reach(you) > 0.05)) {
    out.push({
      key: "reach",
      joint: `${hand}Wr`,
      magnitude: Math.abs(dr) / 0.06,
      text:
        dr > 0
          ? `Your hitting hand is lower than the reference's at this point — you're not reaching as high above your head.`
          : `Your hitting hand is higher than the reference's at this point.`,
      detail: `${side} wrist ${Math.round(Math.abs(dr) * heightCm)} cm ${dr > 0 ? "lower" : "higher"}`,
    });
  }

  // Elbow bend
  const dEl = ay.elbow - ar.elbow;
  if (Math.abs(dEl) > 20)
    out.push({
      key: "elbow-angle",
      joint: `${hand}El`,
      magnitude: Math.abs(dEl) / 20,
      text:
        dEl < 0
          ? `Your hitting arm is more bent than the reference's (about ${Math.round(ay.elbow)}° vs ${Math.round(ar.elbow)}° at the elbow).`
          : `Your hitting arm is straighter than the reference's (about ${Math.round(ay.elbow)}° vs ${Math.round(ar.elbow)}° at the elbow).`,
      detail: `${side} elbow angle ${Math.round(Math.abs(dEl))}° apart`,
    });

  // Knees
  for (const [k, label, joint] of [
    ["frontKnee", "front knee", `${o}Knee`],
    ["backKnee", "back knee", `${hand}Knee`],
  ] as [AngleKey, string, JointName][]) {
    const d = ay[k] - ar[k];
    if (Math.abs(d) > 14)
      out.push({
        key: k,
        joint,
        magnitude: Math.abs(d) / 14,
        text:
          d > 0
            ? `Your ${label} is straighter than the reference's (about ${Math.round(ay[k])}° vs ${Math.round(ar[k])}°), so there's less leg drive loaded.`
            : `Your ${label} is more bent than the reference's (about ${Math.round(ay[k])}° vs ${Math.round(ar[k])}°).`,
        detail: `${label} ${Math.round(Math.abs(d))}° apart`,
      });
  }

  // Trunk
  const dT = ay.trunk - ar.trunk;
  if (Math.abs(dT) > 9)
    out.push({
      key: "trunk",
      joint: "neck",
      magnitude: Math.abs(dT) / 9,
      text:
        dT < 0
          ? `You're more upright than the reference here (trunk tilt about ${Math.round(ay.trunk)}° vs ${Math.round(ar.trunk)}°).`
          : `You're leaning more than the reference here (trunk tilt about ${Math.round(ay.trunk)}° vs ${Math.round(ar.trunk)}°).`,
      detail: `trunk tilt ${Math.round(Math.abs(dT))}° apart`,
    });

  // Off (toss / balance) arm height
  const offH = (p: Pose) => (p[J.head][1] - p[J[`${o}Wr`]][1]) / H;
  const dO = offH(ref) - offH(you);
  if (Math.abs(dO) > 0.08)
    out.push({
      key: "off-arm",
      joint: `${o}Wr`,
      magnitude: Math.abs(dO) / 0.08,
      text:
        dO > 0
          ? `Your ${offSide} (tossing/balance) hand is lower than the reference's.`
          : `Your ${offSide} (tossing/balance) hand is higher than the reference's.`,
      detail: `${offSide} wrist ${Math.round(Math.abs(dO) * heightCm)} cm ${dO > 0 ? "lower" : "higher"}`,
    });

  // Stance width
  const stance = (p: Pose) => len(sub(p[J.rAnk], p[J.lAnk])) / H;
  const dS = stance(you) - stance(ref);
  if (Math.abs(dS) > 0.06)
    out.push({
      key: "stance",
      joint: `${o}Ank`,
      magnitude: Math.abs(dS) / 0.06,
      text: dS < 0 ? `Your feet are closer together than the reference's.` : `Your stance is wider than the reference's.`,
      detail: `stance ${Math.round(Math.abs(dS) * heightCm)} cm ${dS < 0 ? "narrower" : "wider"}`,
    });

  return out.sort((a, b) => b.magnitude - a.magnitude);
}
