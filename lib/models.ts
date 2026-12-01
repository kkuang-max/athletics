/**
 * Illustrative 3D models for every catalog movement that has no curated
 * reference in lib/library.ts. They are hand-posed by joint angle from common
 * coaching descriptions of each movement (not from measured research) and are
 * labelled as illustrative in the UI.
 *
 * Pose language (degrees), in the athlete's own frame:
 *  - limbs: [upper/thigh angle, sideways, fore/shin angle, sideways]; angle 0 =
 *    hanging straight down, 90 = pointing forward, 180 = straight up, -90 = back.
 *    Sideways is outward from the body (negative = across the body).
 *  - t: trunk tilt forward from vertical (90 = horizontal, prone);
 *    ts: lean to the left; turn: upper-body rotation to the left; yaw: whole body.
 */
import { boneLengths, DEFAULT_AVATAR, FOOT_Y, GROUND_Y, type Vec3 } from "./skeleton";
import { sampleKeyframes, type Keyframe, type Motion } from "./motion";

type Limb = [number, number, number, number];
export type PoseSpec = {
  t?: number;
  ts?: number;
  turn?: number;
  yaw?: number;
  head?: number;
  ra?: Limb;
  la?: Limb;
  rl?: Limb;
  ll?: Limb;
  /** Lift the lowest foot off the floor. */
  air?: number;
  /** Ignore the floor: pelvis this many units above it (swimming, flight). */
  free?: number;
  /** Move along the facing direction. */
  fwd?: number;
};

type Model = {
  facing: "camera" | "side";
  implement?: Motion["implement"];
  times: number[];
  poses: PoseSpec[];
  end: number;
  endPose?: PoseSpec;
};

const BL = boneLengths(DEFAULT_AVATAR);
const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rotY = (v: Vec3, deg: number): Vec3 => {
  // rotate about the vertical axis; positive turns forward toward the left
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};
const UP: Vec3 = [0, -1, 0];

const DEF: Required<Pick<PoseSpec, "ra" | "la" | "rl" | "ll">> = {
  ra: [0, 10, 0, 8],
  la: [0, 10, 0, 8],
  rl: [0, 4, 0, 2],
  ll: [0, 4, 0, 2],
};

function build(sp: PoseSpec, facing: Model["facing"]): Vec3[] {
  // body frame: F forward, L the athlete's left
  let F: Vec3 = facing === "camera" ? [0, 0, 1] : [1, 0, 0];
  let L: Vec3 = facing === "camera" ? [1, 0, 0] : [0, 0, -1];
  if (sp.yaw) {
    F = rotY(F, sp.yaw);
    L = rotY(L, sp.yaw);
  }
  // to rotate "toward the left" we rotate F toward L
  const turnFrame = (deg: number): [Vec3, Vec3] => {
    const c = Math.cos(rad(deg));
    const s = Math.sin(rad(deg));
    return [norm(add(mul(F, c), mul(L, s))), norm(add(mul(L, c), mul(F, -s)))];
  };
  const [Ft, Lt] = turnFrame(sp.turn ?? 0);
  const limb = (l: Limb, side: 1 | -1, Fr: Vec3, Lr: Vec3): [Vec3, Vec3] => {
    const d = (a: number, s: number): Vec3 =>
      norm(add(add(mul(Fr, Math.sin(rad(a)) * Math.cos(rad(s))), mul(UP, -Math.cos(rad(a)) * Math.cos(rad(s)))), mul(Lr, side * Math.sin(rad(s)))));
    return [d(l[0], l[1]), d(l[2], l[3])];
  };
  const t = rad(sp.t ?? 0);
  const ts = rad(sp.ts ?? 0);
  const spine = norm(add(add(mul(Ft, Math.sin(t) * Math.cos(ts)), mul(UP, Math.cos(t) * Math.cos(ts))), mul(Lt, Math.sin(ts))));
  const Ls = norm(add(Lt, mul(spine, -dot(Lt, spine))));
  const headDir = norm(add(spine, mul(Ft, Math.sin(rad(sp.head ?? 0)))));

  const pelvis: Vec3 = add([100, 150, 0], mul(F, sp.fwd ?? 0));
  const rHip = add(pelvis, mul(L, -BL.hipHalf));
  const lHip = add(pelvis, mul(L, BL.hipHalf));
  const neck = add(pelvis, mul(spine, BL.spine));
  const head = add(neck, mul(headDir, BL.neckHead));
  const rSh = add(neck, mul(Ls, -BL.shoulderHalf));
  const lSh = add(neck, mul(Ls, BL.shoulderHalf));
  const [ru, rf] = limb(sp.ra ?? DEF.ra, -1, Ft, Lt);
  const [lu, lf] = limb(sp.la ?? DEF.la, 1, Ft, Lt);
  const [rt, rs] = limb(sp.rl ?? DEF.rl, -1, F, L);
  const [lt, ls] = limb(sp.ll ?? DEF.ll, 1, F, L);
  const rEl = add(rSh, mul(ru, BL.upperArm));
  const rWr = add(rEl, mul(rf, BL.forearm));
  const lEl = add(lSh, mul(lu, BL.upperArm));
  const lWr = add(lEl, mul(lf, BL.forearm));
  const rKnee = add(rHip, mul(rt, BL.thigh));
  const rAnk = add(rKnee, mul(rs, BL.shin));
  const lKnee = add(lHip, mul(lt, BL.thigh));
  const lAnk = add(lKnee, mul(ls, BL.shin));
  const p: Vec3[] = [head, neck, rSh, lSh, rEl, lEl, rWr, lWr, rHip, lHip, rKnee, lKnee, rAnk, lAnk];
  const dy = sp.free !== undefined ? GROUND_Y - sp.free - pelvis[1] : FOOT_Y - (sp.air ?? 0) - Math.max(rAnk[1], lAnk[1]);
  return p.map(([x, y, z]) => [x, y + dy, z]);
}

function toMotion(m: Model, stages: string[]): Motion {
  const keys: Keyframe[] = m.poses.map((p, i) => ({ t: m.times[i], pose: build(p, m.facing) }));
  keys.push({ t: m.end, pose: build(m.endPose ?? m.poses[m.poses.length - 1], m.facing) });
  const frames = sampleKeyframes(keys, 60);
  return {
    fps: 60,
    frames,
    conf: frames.map(() => 1),
    phases: stages.map((name, i) => ({ name, t: m.times[i] })),
    source: "generated",
    hand: "r",
    implement: m.implement,
  };
}

// ---------------- shared pieces ----------------
const run = {
  contact: { t: 6, rl: [28, 3, 8, 2], ll: [-12, 3, -75, 2], ra: [-30, 8, 45, 5], la: [30, 8, 110, 5] } as PoseSpec,
  mid: { t: 6, rl: [5, 3, -12, 2], ll: [12, 3, -85, 2], ra: [-5, 8, 75, 5], la: [5, 8, 85, 5] } as PoseSpec,
  toeoff: { t: 8, rl: [-22, 3, -45, 2], ll: [45, 3, 5, 2], ra: [25, 8, 105, 5], la: [-30, 8, 45, 5], air: 3 } as PoseSpec,
  swing: { t: 6, rl: [-5, 3, -95, 2], ll: [30, 3, 15, 2], ra: [10, 8, 90, 5], la: [-15, 8, 60, 5], air: 9 } as PoseSpec,
};
const swap = (p: PoseSpec): PoseSpec => ({ ...p, rl: p.ll, ll: p.rl, ra: p.la, la: p.ra });
const scale = (p: PoseSpec, k: number): PoseSpec => {
  const s = (l?: Limb): Limb | undefined => (l ? [l[0] * k, l[1], l[2] * k, l[3]] : l);
  return { ...p, rl: s(p.rl), ll: s(p.ll), ra: s(p.ra), la: s(p.la) };
};
const stand: PoseSpec = {};
const prone = (p: PoseSpec): PoseSpec => ({ t: 88, free: 120, rl: [-90, 3, -92, 2], ll: [-86, 3, -88, 2], ...p });

const squatArms: Limb = [-40, 50, 170, 10];
const rack: Limb = [85, 15, 165, 5];

const golf = (small: number, finish: PoseSpec): Pick<Model, "times" | "poses" | "end"> => ({
  times: [0, 0.6, 1.0, 1.3, 1.45, 1.9],
  end: 2.2,
  poses: [
    { t: 30, rl: [14, 7, -8, 5], ll: [14, 7, -8, 5], ra: [18, -14, 18, -14], la: [18, -16, 18, -16] },
    { t: 30, turn: -45 * small, rl: [14, 7, -8, 5], ll: [16, 4, -12, 5], ra: [50, 30, 100, 20], la: [60, -40, 70, -30] },
    { t: 28, turn: -90 * small, rl: [12, 7, -8, 5], ll: [18, 2, -14, 5], ra: [100 * small, 40, 170 * small, 30], la: [100 * small, -60, 140 * small, -40] },
    { t: 28, turn: -40 * small, rl: [14, 7, -10, 5], ll: [10, 7, -6, 5], ra: [40, 10, 80 * small, -10], la: [50, -30, 50, -25] },
    { t: 28, turn: 10 * small, rl: [16, 5, -10, 5], ll: [4, 8, -4, 5], ra: [20, -14, 22, -14], la: [20, -16, 22, -16] },
    finish,
  ],
});

// ---------------- the models ----------------
const MODELS: Record<string, Model> = {
  // Tennis (strokes without a curated reference)
  "tennis:two-handed-backhand": {
    facing: "camera",
    implement: "racquet",
    times: [0, 0.35, 0.6, 0.82, 0.98, 1.15],
    end: 1.5,
    poses: [
      { t: 15, rl: [18, 10, -12, 6], ll: [18, 10, -12, 6], ra: [25, -5, 70, -20], la: [25, -10, 70, -25] },
      { t: 15, turn: 55, rl: [14, 10, -16, 6], ll: [22, 8, -12, 6], ra: [35, -40, 50, -30], la: [30, 20, 45, 5] },
      { t: 18, turn: 80, rl: [10, 10, -18, 6], ll: [25, 8, -12, 6], ra: [40, -50, 20, -40], la: [35, 30, 15, 20] },
      { t: 15, turn: 40, rl: [16, 10, -10, 6], ll: [22, 8, -14, 6], ra: [35, -30, 30, -20], la: [30, 10, 30, 0] },
      { t: 12, turn: 0, rl: [20, 8, -8, 6], ll: [20, 10, -14, 6], ra: [45, -10, 60, -15], la: [45, -25, 60, -25] },
      { t: 8, turn: -50, rl: [18, 8, -10, 6], ll: [15, 10, -15, 6], ra: [120, -20, 160, -10], la: [125, -40, 165, -30] },
    ],
  },
  // Golf (face-on)
  "golf:driver-swing": {
    facing: "camera",
    implement: "club",
    ...golf(1, { t: 2, turn: 90, rl: [-5, 10, -40, 8], ll: [2, 8, -2, 5], ra: [130, -30, 175, -20], la: [120, 40, 170, 20] }),
  },
  "golf:iron-swing": {
    facing: "camera",
    implement: "club",
    ...golf(0.9, { t: 4, turn: 80, rl: [-5, 10, -35, 8], ll: [2, 8, -2, 5], ra: [120, -30, 170, -20], la: [110, 40, 165, 20] }),
  },
  "golf:chip-shot": {
    facing: "camera",
    implement: "club",
    times: [0, 0.45, 0.8, 1.0],
    end: 1.4,
    poses: [
      { t: 32, ts: 4, rl: [12, 5, -6, 3], ll: [12, 5, -6, 3], ra: [16, -14, 16, -14], la: [16, -16, 16, -16] },
      { t: 32, ts: 4, turn: -20, ra: [30, 15, 50, 5], la: [35, -25, 40, -20], rl: [12, 5, -6, 3], ll: [12, 5, -6, 3] },
      { t: 32, ts: 4, turn: 2, ra: [16, -14, 18, -14], la: [16, -16, 18, -16], rl: [12, 5, -6, 3], ll: [12, 5, -6, 3] },
      { t: 30, ts: 4, turn: 20, ra: [35, -30, 40, -25], la: [30, 10, 45, 10], rl: [12, 5, -6, 3], ll: [10, 5, -4, 3] },
    ],
  },
  "golf:putting-stroke": {
    facing: "camera",
    implement: "club",
    times: [0, 0.5, 0.9, 1.1],
    end: 1.6,
    poses: [
      { t: 40, rl: [10, 6, -6, 4], ll: [10, 6, -6, 4], ra: [20, -16, 22, -16], la: [20, -18, 22, -18] },
      { t: 40, turn: -8, rl: [10, 6, -6, 4], ll: [10, 6, -6, 4], ra: [22, -10, 24, -10], la: [22, -14, 24, -14] },
      { t: 40, turn: 0, rl: [10, 6, -6, 4], ll: [10, 6, -6, 4], ra: [20, -16, 22, -16], la: [20, -18, 22, -18] },
      { t: 40, turn: 9, rl: [10, 6, -6, 4], ll: [10, 6, -6, 4], ra: [22, -22, 24, -22], la: [22, -22, 24, -22] },
    ],
  },
  // Running & sprinting (side-on)
  "running:distance-stride": { facing: "side", times: [0, 0.12, 0.28, 0.42], end: 0.72, poses: [run.contact, run.mid, run.toeoff, run.swing], endPose: swap(run.contact) },
  "running:uphill-running": {
    facing: "side",
    times: [0, 0.14, 0.3, 0.46],
    end: 0.8,
    poses: [run.contact, run.mid, run.toeoff, run.swing].map((p) => ({ ...p, t: 16 })),
    endPose: { ...swap(run.contact), t: 16 },
  },
  "sprinting:block-start": {
    facing: "side",
    times: [0, 0.2, 0.45, 0.75],
    end: 1.05,
    poses: [
      { t: 72, rl: [40, 4, -30, 2], ll: [75, 4, -25, 2], ra: [5, 8, 5, 5], la: [5, 8, 5, 5] },
      { t: 55, rl: [-5, 4, -30, 2], ll: [60, 4, -30, 2], ra: [60, 8, 130, 5], la: [-40, 8, 10, 5] },
      { t: 45, rl: [70, 4, 5, 2], ll: [-25, 4, -40, 2], ra: [-40, 8, 20, 5], la: [60, 8, 130, 5], air: 3 },
      { t: 40, rl: [-25, 4, -35, 2], ll: [65, 4, 0, 2], ra: [55, 8, 130, 5], la: [-45, 8, 20, 5] },
    ],
    endPose: { t: 35, rl: [60, 4, 0, 2], ll: [-25, 4, -40, 2], ra: [-45, 8, 20, 5], la: [55, 8, 130, 5], air: 4 },
  },
  "sprinting:acceleration": {
    facing: "side",
    times: [0, 0.14, 0.3],
    end: 0.56,
    poses: [{ ...scale(run.contact, 1.25), t: 28 }, { ...scale(run.toeoff, 1.3), t: 30 }, { ...scale(run.swing, 1.2), t: 26 }],
    endPose: { ...swap(scale(run.contact, 1.25)), t: 28 },
  },
  "sprinting:max-velocity-stride": {
    facing: "side",
    times: [0, 0.12, 0.26],
    end: 0.5,
    poses: [{ ...scale(run.contact, 1.35), t: 4 }, { ...scale(run.toeoff, 1.4), t: 6 }, { ...scale(run.swing, 1.3), t: 4, air: 14 }],
    endPose: { ...swap(scale(run.contact, 1.35)), t: 4 },
  },
  // Basketball (side-on)
  "basketball:jump-shot": {
    facing: "side",
    times: [0, 0.3, 0.5, 0.75, 1.0],
    end: 1.35,
    poses: [
      { t: 15, rl: [38, 5, -30, 3], ll: [38, 5, -30, 3], ra: [20, 10, 120, 0], la: [25, -10, 115, 0] },
      { t: 6, rl: [15, 5, -10, 3], ll: [15, 5, -10, 3], ra: [90, 8, 165, 0], la: [80, -5, 150, 0] },
      { t: 2, air: 6, rl: [8, 4, -6, 2], ll: [8, 4, -6, 2], ra: [145, 8, 235, 0], la: [130, -20, 175, 0] },
      { t: 2, air: 12, rl: [10, 4, -10, 2], ll: [10, 4, -10, 2], ra: [160, 8, 175, 0], la: [130, -20, 160, 0] },
      { t: 6, air: 2, rl: [14, 4, -16, 2], ll: [14, 4, -16, 2], ra: [155, 8, 160, 0], la: [100, -10, 120, 0] },
    ],
    endPose: { t: 4, ra: [30, 8, 60, 0], la: [30, 8, 60, 0] },
  },
  "basketball:free-throw": {
    facing: "side",
    times: [0, 0.35, 0.6, 0.85, 1.1],
    end: 1.5,
    poses: [
      { t: 12, rl: [30, 5, -22, 3], ll: [30, 5, -22, 3], ra: [20, 10, 120, 0], la: [25, -10, 115, 0] },
      { t: 6, rl: [14, 5, -10, 3], ll: [14, 5, -10, 3], ra: [90, 8, 165, 0], la: [80, -5, 150, 0] },
      { t: 2, rl: [4, 4, -3, 2], ll: [4, 4, -3, 2], ra: [145, 8, 235, 0], la: [130, -20, 175, 0] },
      { t: 2, air: 2, rl: [2, 4, -2, 2], ll: [2, 4, -2, 2], ra: [160, 8, 175, 0], la: [130, -20, 160, 0] },
      { t: 4, rl: [6, 4, -6, 2], ll: [6, 4, -6, 2], ra: [155, 8, 160, 0], la: [100, -10, 120, 0] },
    ],
  },
  "basketball:layup": {
    facing: "side",
    times: [0, 0.35, 0.65, 1.0],
    end: 1.35,
    poses: [
      { ...run.contact, ra: [40, 10, 110, 0], la: [40, -10, 110, 0] },
      { t: 0, ll: [-10, 4, -20, 2], rl: [80, 4, -5, 2], ra: [110, 8, 160, 0], la: [90, -10, 130, 0], air: 2 },
      { t: 2, air: 28, ll: [10, 4, -20, 2], rl: [75, 4, -10, 2], ra: [165, 8, 172, 0], la: [80, -10, 100, 0] },
      { t: 12, rl: [30, 6, -30, 3], ll: [30, 6, -30, 3], ra: [60, 10, 80, 0], la: [40, 10, 60, 0] },
    ],
  },
  // Soccer (side-on, kicking leg = dominant)
  "soccer:instep-shot": {
    facing: "side",
    times: [0, 0.35, 0.55, 0.75, 0.95],
    end: 1.3,
    poses: [
      run.contact,
      { t: 5, ts: -10, ll: [5, 6, -10, 3], rl: [-20, 3, -50, 2], la: [40, 40, 60, 30], ra: [10, 30, 30, 20] },
      { t: 0, ts: -8, ll: [10, 6, -15, 3], rl: [-35, 3, -120, 2], la: [60, 60, 80, 50], ra: [-20, 40, 0, 30] },
      { t: 10, ts: -6, ll: [5, 6, -20, 3], rl: [30, 3, 10, 2], la: [40, 70, 60, 60], ra: [-20, 30, 0, 20] },
      { t: 15, ll: [0, 6, -10, 3], rl: [80, 3, 70, 2], la: [30, 50, 50, 40], ra: [10, 30, 20, 20], air: 2 },
    ],
    endPose: { t: 8, rl: [20, 4, 0, 2], ll: [0, 4, -5, 2] },
  },
  "soccer:side-foot-pass": {
    facing: "side",
    times: [0, 0.35, 0.6, 0.8],
    end: 1.1,
    poses: [
      run.mid,
      { t: 5, ll: [5, 6, -10, 3], rl: [-25, 10, -40, 10], la: [20, 30, 40, 20], ra: [10, 25, 20, 15] },
      { t: 8, ll: [5, 6, -15, 3], rl: [20, -30, 15, -30], la: [20, 35, 40, 25], ra: [-10, 25, 10, 15] },
      { t: 6, ll: [0, 6, -10, 3], rl: [40, -20, 30, -20], la: [15, 30, 30, 20], ra: [0, 20, 10, 15] },
    ],
  },
  "soccer:header": {
    facing: "side",
    times: [0, 0.35, 0.6, 0.9],
    end: 1.2,
    poses: [
      run.contact,
      { t: 0, rl: [30, 5, -40, 3], ll: [25, 5, -30, 3], ra: [-40, 20, 20, 10], la: [-40, 20, 20, 10] },
      { t: -15, head: -10, air: 25, rl: [-10, 5, -60, 3], ll: [0, 5, -40, 3], ra: [60, 40, 90, 20], la: [60, 40, 90, 20] },
      { t: 25, head: 20, air: 30, rl: [20, 5, -20, 3], ll: [20, 5, -20, 3], ra: [30, 40, 60, 20], la: [30, 40, 60, 20] },
    ],
    endPose: { t: 15, rl: [30, 6, -30, 3], ll: [30, 6, -30, 3], ra: [20, 30, 40, 10], la: [20, 30, 40, 10] },
  },
  // Volleyball
  "volleyball:spike-approach": {
    facing: "side",
    times: [0, 0.5, 0.85, 1.15, 1.45],
    end: 1.8,
    poses: [
      run.contact,
      { t: 35, rl: [45, 5, -25, 3], ll: [40, 5, -25, 3], ra: [-60, 12, -50, 8], la: [-60, 12, -50, 8] },
      { t: 5, air: 3, rl: [12, 5, -5, 3], ll: [12, 5, -5, 3], ra: [150, 10, 150, 5], la: [150, 10, 150, 5] },
      { t: 10, air: 42, rl: [15, 5, -35, 3], ll: [10, 5, -30, 3], ra: [170, 8, 175, 0], la: [90, -10, 100, 0] },
      { t: 15, rl: [30, 6, -30, 3], ll: [30, 6, -30, 3], ra: [40, 10, 60, 5], la: [40, 10, 60, 5] },
    ],
    endPose: { t: 5 },
  },
  "volleyball:jump-serve": {
    facing: "side",
    times: [0, 0.45, 0.85, 1.15, 1.45],
    end: 1.8,
    poses: [
      { t: 5, ra: [80, 10, 120, 5], la: [70, 10, 100, 5] },
      { ...run.toeoff, ra: [-40, 12, -20, 8], la: [-40, 12, -20, 8] },
      { t: 8, air: 3, rl: [14, 5, -5, 3], ll: [14, 5, -5, 3], ra: [150, 10, 150, 5], la: [150, 10, 150, 5] },
      { t: 10, air: 40, rl: [15, 5, -35, 3], ll: [10, 5, -30, 3], ra: [170, 8, 175, 0], la: [80, -10, 90, 0] },
      { t: 15, rl: [30, 6, -30, 3], ll: [30, 6, -30, 3], ra: [40, 10, 60, 5], la: [40, 10, 60, 5] },
    ],
  },
  "volleyball:forearm-pass": {
    facing: "camera",
    times: [0, 0.35, 0.6, 0.85],
    end: 1.2,
    poses: [
      { t: 25, rl: [30, 12, -20, 8], ll: [30, 12, -20, 8], ra: [30, 5, 40, 0], la: [30, 5, 40, 0] },
      { t: 28, rl: [40, 12, -25, 8], ll: [40, 12, -25, 8], ra: [45, -12, 45, -12], la: [45, -12, 45, -12] },
      { t: 22, rl: [28, 12, -18, 8], ll: [28, 12, -18, 8], ra: [50, -12, 50, -12], la: [50, -12, 50, -12] },
      { t: 15, rl: [18, 12, -12, 8], ll: [18, 12, -12, 8], ra: [70, -12, 70, -12], la: [70, -12, 70, -12] },
    ],
  },
  // Baseball & softball
  "baseball:overhand-pitch": {
    facing: "side",
    times: [0, 0.5, 0.8, 0.95, 1.05, 1.3],
    end: 1.7,
    poses: [
      { t: 0, ll: [80, 3, -10, 2], rl: [0, 4, -3, 2], ra: [30, 0, 110, 0], la: [30, 0, 110, 0] },
      { t: 0, turn: -30, ll: [45, 5, 10, 3], rl: [-25, 4, -40, 2], la: [80, 10, 85, 5], ra: [-60, 30, -10, 30] },
      { t: -5, turn: -40, ll: [40, 5, 15, 3], rl: [-30, 4, -45, 2], la: [80, 15, 90, 5], ra: [90, 70, 180, 60] },
      { t: 15, turn: 0, ll: [35, 5, 20, 3], rl: [-35, 4, -55, 2], la: [30, 20, 60, 10], ra: [120, 40, 150, 20] },
      { t: 30, turn: 30, ll: [30, 5, 25, 3], rl: [-35, 4, -65, 2], la: [-10, 30, 40, 20], ra: [100, 10, 100, 0] },
      { t: 45, turn: 40, ll: [35, 5, 20, 3], rl: [10, 4, -60, 2], la: [-20, 30, 20, 20], ra: [-20, -30, 20, -30] },
    ],
  },
  "baseball:batting-swing": {
    facing: "camera",
    implement: "bat",
    times: [0, 0.35, 0.55, 0.75, 0.85, 1.0],
    end: 1.4,
    poses: [
      { t: 15, turn: -20, rl: [12, 10, -13, 6], ll: [12, 10, -13, 6], ra: [70, 10, 170, 0], la: [60, -35, 150, -10] },
      { t: 15, turn: -35, rl: [16, 10, -14, 6], ll: [10, 8, -10, 6], ra: [75, 20, 175, 5], la: [70, -45, 160, -20] },
      { t: 15, turn: -35, rl: [18, 10, -15, 6], ll: [10, 25, -5, 20], ra: [75, 20, 175, 5], la: [70, -45, 160, -20] },
      { t: 15, turn: 0, rl: [18, 10, -18, 6], ll: [6, 20, -4, 18], ra: [70, -20, 80, -10], la: [80, -40, 85, -30] },
      { t: 15, turn: 25, rl: [15, 10, -20, 6], ll: [4, 20, -4, 18], ra: [80, -50, 85, -50], la: [85, -70, 90, -70] },
      { t: 10, turn: 70, rl: [10, 10, -30, 6], ll: [4, 20, -4, 18], ra: [110, -80, 160, -60], la: [120, -60, 170, -40] },
    ],
  },
  "baseball:infield-throw": {
    facing: "side",
    times: [0, 0.35, 0.6, 0.85],
    end: 1.2,
    poses: [
      { t: 30, rl: [35, 8, -25, 5], ll: [35, 8, -25, 5], ra: [30, 10, 60, 5], la: [30, 10, 60, 5] },
      { t: -5, turn: -40, ll: [35, 5, 10, 3], rl: [-10, 4, -30, 2], la: [80, 10, 85, 5], ra: [90, 70, 180, 60] },
      { t: 25, turn: 25, ll: [30, 5, 20, 3], rl: [-30, 4, -60, 2], la: [-10, 30, 40, 20], ra: [100, 10, 100, 0] },
      { t: 35, turn: 35, ll: [30, 5, 15, 3], rl: [10, 4, -55, 2], la: [-20, 30, 20, 20], ra: [-20, -30, 20, -30] },
    ],
  },
  "softball:windmill-pitch": {
    facing: "side",
    times: [0, 0.35, 0.65, 0.85, 1.05],
    end: 1.45,
    poses: [
      { t: 8, ra: [60, 0, 80, 0], la: [60, 0, 80, 0] },
      { t: 5, ll: [35, 5, 0, 3], ra: [180, 8, 180, 0], la: [80, 10, 90, 5] },
      { t: 0, ll: [45, 5, 15, 3], rl: [-25, 4, -40, 2], ra: [250, 8, 250, 0], la: [90, 15, 95, 5] },
      { t: 8, ll: [35, 5, 20, 3], rl: [-35, 4, -55, 2], ra: [5, 8, 15, 0], la: [20, 20, 40, 10] },
      { t: 12, ll: [30, 5, 20, 3], rl: [-10, 4, -50, 2], ra: [80, 8, 140, 0], la: [10, 20, 30, 10] },
    ],
  },
  // Swimming (side-on, in the water)
  "swimming:freestyle-stroke": {
    facing: "side",
    times: [0, 0.3, 0.6, 0.85, 1.1],
    end: 1.4,
    poses: [
      prone({ ts: 0, ra: [95, 5, 95, 5], la: [-75, 5, -85, 5] }),
      prone({ ts: 15, ra: [60, 5, 10, 5], la: [-150, 25, -100, 20], rl: [-84, 3, -96, 2], ll: [-92, 3, -86, 2] }),
      prone({ ts: 0, ra: [10, 5, -10, 5], la: [160, 20, 120, 10] }),
      prone({ ts: -15, ra: [-70, 5, -85, 5], la: [100, 5, 95, 5], rl: [-92, 3, -86, 2], ll: [-84, 3, -96, 2] }),
      prone({ ts: -10, ra: [-150, 25, -100, 20], la: [60, 5, 10, 5] }),
    ],
    endPose: prone({ ra: [95, 5, 95, 5], la: [-75, 5, -85, 5] }),
  },
  "swimming:backstroke": {
    facing: "side",
    times: [0, 0.3, 0.6, 0.85, 1.1],
    end: 1.4,
    poses: [
      prone({ t: 92, head: -10, ra: [100, 5, 100, 5], la: [-85, 5, -90, 5] }),
      prone({ t: 92, ts: -15, head: -10, ra: [80, 25, 60, 20], la: [-180, 10, -180, 5] }),
      prone({ t: 92, head: -10, ra: [20, 25, 70, 15], la: [170, 5, 170, 5] }),
      prone({ t: 92, ts: 15, head: -10, ra: [-80, 5, -90, 5], la: [110, 5, 110, 5] }),
      prone({ t: 92, head: -10, ra: [-175, 5, -175, 5], la: [80, 25, 60, 20] }),
    ],
    endPose: prone({ t: 92, head: -10, ra: [100, 5, 100, 5], la: [-85, 5, -90, 5] }),
  },
  "swimming:breaststroke": {
    facing: "side",
    times: [0, 0.3, 0.55, 0.8, 1.05],
    end: 1.5,
    poses: [
      prone({ ra: [92, 8, 92, 8], la: [92, 8, 92, 8] }),
      prone({ t: 80, ra: [85, 45, 85, 45], la: [85, 45, 85, 45] }),
      prone({ t: 65, head: -15, ra: [40, 30, 100, -30], la: [40, 30, 100, -30], rl: [-80, 6, -95, 4], ll: [-80, 6, -95, 4] }),
      prone({ t: 75, ra: [88, 6, 90, 6], la: [88, 6, 90, 6], rl: [-40, 15, -150, 15], ll: [-40, 15, -150, 15] }),
      prone({ t: 86, ra: [92, 8, 92, 8], la: [92, 8, 92, 8], rl: [-80, 25, -90, 25], ll: [-80, 25, -90, 25] }),
    ],
    endPose: prone({ ra: [92, 8, 92, 8], la: [92, 8, 92, 8] }),
  },
  "swimming:butterfly": {
    facing: "side",
    times: [0, 0.3, 0.55, 0.8, 1.05],
    end: 1.35,
    poses: [
      prone({ t: 95, ra: [95, 15, 95, 15], la: [95, 15, 95, 15], rl: [-70, 3, -110, 2], ll: [-70, 3, -110, 2] }),
      prone({ t: 85, ra: [60, 20, 10, 10], la: [60, 20, 10, 10], rl: [-95, 3, -85, 2], ll: [-95, 3, -85, 2] }),
      prone({ t: 80, ra: [10, 15, -10, 10], la: [10, 15, -10, 10] }),
      prone({ t: 75, head: -15, ra: [-75, 10, -85, 10], la: [-75, 10, -85, 10], rl: [-75, 3, -105, 2], ll: [-75, 3, -105, 2] }),
      prone({ t: 85, ra: [-160, 40, -120, 30], la: [-160, 40, -120, 30], rl: [-95, 3, -85, 2], ll: [-95, 3, -85, 2] }),
    ],
    endPose: prone({ t: 95, ra: [95, 15, 95, 15], la: [95, 15, 95, 15] }),
  },
  "swimming:flip-turn": {
    facing: "side",
    times: [0, 0.4, 0.75, 1.1, 1.4, 1.75],
    end: 2.2,
    poses: [
      prone({ ra: [-80, 5, -88, 5], la: [-80, 5, -88, 5] }),
      prone({ t: 140, head: 30, ra: [-60, 10, -40, 10], la: [-60, 10, -40, 10], rl: [-30, 4, -120, 3], ll: [-30, 4, -120, 3] }),
      prone({ t: 210, head: 30, ra: [-20, 15, 20, 10], la: [-20, 15, 20, 10], rl: [60, 4, -60, 3], ll: [60, 4, -60, 3], fwd: 10 }),
      prone({ t: 268, ra: [-100, 10, -120, 5], la: [-100, 10, -120, 5], rl: [40, 4, 130, 3], ll: [40, 4, 130, 3], fwd: 20 }),
      prone({ t: 270, ra: [-90, 5, -90, 5], la: [-90, 5, -90, 5], rl: [80, 4, 90, 3], ll: [80, 4, 90, 3], fwd: 0 }),
      prone({ t: 268, ra: [-92, 3, -92, 3], la: [-92, 3, -92, 3], rl: [90, 3, 92, 2], ll: [90, 3, 92, 2], fwd: -25 }),
    ],
  },
  "swimming:dive-start": {
    facing: "side",
    times: [0, 0.35, 0.65, 1.0, 1.3],
    end: 1.7,
    poses: [
      { t: 100, rl: [55, 5, -20, 3], ll: [60, 5, -25, 3], ra: [10, 8, 10, 5], la: [10, 8, 10, 5] },
      { t: 60, rl: [10, 5, -20, 3], ll: [20, 5, -15, 3], ra: [90, 8, 92, 5], la: [90, 8, 92, 5] },
      { t: 95, free: 150, fwd: 30, ra: [100, 5, 100, 5], la: [100, 5, 100, 5], rl: [-80, 3, -85, 2], ll: [-80, 3, -85, 2] },
      { t: 130, free: 90, fwd: 55, ra: [135, 5, 135, 5], la: [135, 5, 135, 5], rl: [-50, 3, -50, 2], ll: [-50, 3, -50, 2] },
      prone({ fwd: 70, free: 60, ra: [90, 3, 90, 3], la: [90, 3, 90, 3] }),
    ],
  },
  // Weightlifting (side-on)
  "weightlifting:back-squat": {
    facing: "side",
    times: [0, 0.6, 1.1, 1.6, 2.1],
    end: 2.5,
    poses: [
      { t: 4, ra: squatArms, la: squatArms, rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
      { t: 22, ra: squatArms, la: squatArms, rl: [40, 10, -25, 6], ll: [40, 10, -25, 6] },
      { t: 38, ra: squatArms, la: squatArms, rl: [82, 12, -34, 6], ll: [82, 12, -34, 6] },
      { t: 26, ra: squatArms, la: squatArms, rl: [45, 10, -25, 6], ll: [45, 10, -25, 6] },
      { t: 4, ra: squatArms, la: squatArms, rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
    ],
  },
  "weightlifting:deadlift": {
    facing: "side",
    times: [0, 0.5, 1.0, 1.5],
    end: 2.2,
    poses: [
      { t: 58, rl: [62, 8, -12, 5], ll: [62, 8, -12, 5], ra: [5, 10, 5, 8], la: [5, 10, 5, 8] },
      { t: 52, rl: [40, 8, -8, 5], ll: [40, 8, -8, 5], ra: [0, 10, 0, 8], la: [0, 10, 0, 8] },
      { t: 32, rl: [18, 8, -4, 5], ll: [18, 8, -4, 5], ra: [-5, 10, -5, 8], la: [-5, 10, -5, 8] },
      { t: 0, rl: [0, 8, 0, 5], ll: [0, 8, 0, 5], ra: [0, 10, 0, 8], la: [0, 10, 0, 8] },
    ],
  },
  "weightlifting:overhead-press": {
    facing: "side",
    times: [0, 0.5, 1.0, 1.5],
    end: 2.0,
    poses: [
      { t: 0, ra: rack, la: rack, rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
      { t: -8, ra: [110, 20, 165, 5], la: [110, 20, 165, 5], rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
      { t: 0, ra: [175, 12, 180, 5], la: [175, 12, 180, 5], rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
      { t: -4, ra: [120, 18, 165, 5], la: [120, 18, 165, 5], rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
    ],
    endPose: { t: 0, ra: rack, la: rack, rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
  },
  "weightlifting:clean": {
    facing: "side",
    times: [0, 0.4, 0.75, 1.0, 1.5],
    end: 2.2,
    poses: [
      { t: 55, rl: [62, 8, -14, 5], ll: [62, 8, -14, 5], ra: [5, 10, 5, 8], la: [5, 10, 5, 8] },
      { t: 35, rl: [22, 8, -6, 5], ll: [22, 8, -6, 5], ra: [0, 10, 0, 8], la: [0, 10, 0, 8] },
      { t: -8, air: 4, rl: [-4, 8, -10, 5], ll: [-4, 8, -10, 5], ra: [10, 25, 60, 15], la: [10, 25, 60, 15] },
      { t: 15, ra: rack, la: rack, rl: [85, 12, -30, 6], ll: [85, 12, -30, 6] },
      { t: 2, ra: rack, la: rack, rl: [0, 8, 0, 5], ll: [0, 8, 0, 5] },
    ],
  },
  "weightlifting:snatch": {
    facing: "side",
    times: [0, 0.4, 0.75, 1.0, 1.5],
    end: 2.2,
    poses: [
      { t: 58, rl: [62, 10, -14, 5], ll: [62, 10, -14, 5], ra: [5, 25, 5, 20], la: [5, 25, 5, 20] },
      { t: 38, rl: [22, 10, -6, 5], ll: [22, 10, -6, 5], ra: [0, 25, 0, 20], la: [0, 25, 0, 20] },
      { t: -8, air: 4, rl: [-4, 10, -10, 5], ll: [-4, 10, -10, 5], ra: [60, 35, 120, 25], la: [60, 35, 120, 25] },
      { t: 18, ra: [175, 30, 180, 30], la: [175, 30, 180, 30], rl: [88, 14, -32, 6], ll: [88, 14, -32, 6] },
      { t: 2, ra: [178, 28, 180, 28], la: [178, 28, 180, 28], rl: [0, 10, 0, 5], ll: [0, 10, 0, 5] },
    ],
  },
  // Jumps & throws (side-on)
  "long-jump:long-jump": {
    facing: "side",
    times: [0, 0.4, 0.7, 1.1, 1.5],
    end: 1.9,
    poses: [
      run.toeoff,
      { t: -4, rl: [30, 4, -30, 2], ll: [-20, 4, -50, 2], ra: [-30, 8, 40, 5], la: [40, 8, 110, 5] },
      { t: 0, air: 6, ll: [-15, 4, -20, 2], rl: [80, 4, 0, 2], ra: [120, 8, 150, 5], la: [-40, 8, 20, 5] },
      { t: 10, air: 50, rl: [60, 4, -30, 2], ll: [50, 4, -40, 2], ra: [160, 10, 160, 5], la: [160, 10, 160, 5] },
      { t: 40, rl: [85, 5, 80, 5], ll: [85, 5, 80, 5], ra: [60, 10, 70, 5], la: [60, 10, 70, 5] },
    ],
  },
  "high-jump:fosbury-flop": {
    facing: "side",
    times: [0, 0.4, 0.7, 1.05, 1.45],
    end: 1.9,
    poses: [
      run.contact,
      { ...run.toeoff, ts: 18 },
      { t: -10, ll: [-10, 4, -15, 2], rl: [85, 4, -10, 2], ra: [140, 10, 160, 5], la: [130, 10, 150, 5], air: 6 },
      { t: -100, free: 170, rl: [-40, 6, -60, 3], ll: [-40, 6, -60, 3], ra: [-90, 10, -95, 5], la: [-90, 10, -95, 5] },
      { t: -90, free: 30, rl: [60, 6, 70, 3], ll: [60, 6, 70, 3], ra: [-80, 30, -60, 20], la: [-80, 30, -60, 20] },
    ],
  },
  "javelin:javelin-throw": {
    facing: "side",
    times: [0, 0.45, 0.95, 1.15, 1.35],
    end: 1.8,
    poses: [
      { ...run.contact, ra: [100, 25, 175, 5] },
      { t: -15, turn: -40, rl: [-10, 4, -30, 2], ll: [35, 5, 10, 3], ra: [-80, 20, -80, 15], la: [80, 15, 85, 5] },
      { t: -20, turn: -30, ll: [40, 5, 30, 3], rl: [-25, 4, -50, 2], ra: [-75, 25, -60, 20], la: [70, 20, 80, 10] },
      { t: 15, turn: 20, ll: [38, 5, 30, 3], rl: [-30, 4, -60, 2], ra: [150, 15, 165, 5], la: [-20, 30, 30, 20] },
      { t: 40, turn: 30, ll: [35, 5, 20, 3], rl: [40, 4, -10, 2], ra: [60, -20, 40, -30], la: [-20, 30, 10, 20] },
    ],
  },
  // Boxing (front-on, orthodox: left lead)
  "boxing:jab": {
    facing: "camera",
    times: [0, 0.25, 0.4, 0.6],
    end: 0.9,
    poses: [
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
      { t: 10, turn: -5, ll: [18, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [75, 0, 80, -5] },
      { t: 10, turn: 0, ll: [18, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [88, -5, 90, -8] },
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
    ],
  },
  "boxing:cross": {
    facing: "camera",
    times: [0, 0.2, 0.35, 0.5, 0.7],
    end: 1.0,
    poses: [
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
      { t: 10, turn: -25, ll: [20, 8, -10, 6], rl: [-12, 10, -30, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
      { t: 12, turn: 20, ll: [20, 8, -10, 6], rl: [-10, 10, -40, 8], ra: [75, -5, 80, -10], la: [35, 15, 150, -20] },
      { t: 12, turn: 40, ll: [20, 8, -10, 6], rl: [-8, 10, -45, 8], ra: [88, -10, 90, -12], la: [35, 15, 150, -20] },
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
    ],
  },
  "boxing:lead-hook": {
    facing: "camera",
    times: [0, 0.2, 0.35, 0.5, 0.7],
    end: 1.0,
    poses: [
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
      { t: 10, turn: 15, ll: [18, 8, -12, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [50, 60, 90, 40] },
      { t: 10, turn: -10, ll: [16, 8, -12, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [60, 70, 90, -20] },
      { t: 10, turn: -35, ll: [14, 8, -12, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [65, 70, 90, -60] },
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
    ],
  },
  "boxing:uppercut": {
    facing: "camera",
    times: [0, 0.2, 0.35, 0.5, 0.7],
    end: 1.0,
    poses: [
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
      { t: 16, turn: -25, ll: [28, 8, -20, 6], rl: [-5, 10, -40, 8], ra: [10, 15, 90, -10], la: [35, 15, 150, -20] },
      { t: 8, turn: 5, ll: [18, 8, -10, 6], rl: [-10, 10, -35, 8], ra: [35, -5, 150, -10], la: [35, 15, 150, -20] },
      { t: 4, turn: 30, ll: [14, 8, -6, 6], rl: [-10, 10, -40, 8], ra: [60, -10, 175, -10], la: [35, 15, 150, -20] },
      { t: 8, turn: -15, ll: [15, 8, -5, 6], rl: [-15, 10, -25, 8], ra: [30, 15, 160, -25], la: [35, 15, 150, -20] },
    ],
  },
};
// Softball batting uses the baseball swing.
MODELS["softball:batting-swing"] = MODELS["baseball:batting-swing"];

const cache = new Map<string, Motion | null>();
/** Illustrative model for a catalog movement id, or null if none is defined. */
export function illustrativeModel(id: string, stages: string[]): Motion | null {
  if (cache.has(id)) return cache.get(id)!;
  const m = MODELS[id];
  const motion = m && m.poses.length === stages.length ? toMotion(m, stages) : null;
  cache.set(id, motion);
  return motion;
}
export const ILLUSTRATIVE_IDS = Object.keys(MODELS);
export { stand };
