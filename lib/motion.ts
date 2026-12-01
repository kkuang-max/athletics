import {
  JOINTS,
  JOINT_COUNT,
  type Pose,
  type Vec3,
  type Avatar,
  boneLengths,
  legLength,
  mirrorPose,
  retargetPose,
  lerp3,
} from "./skeleton";

export type MotionSource = "generated" | "estimated" | "recorded";

export type Phase = { name: string; t: number };

/** A movement clip. Frames are flat arrays: [x0,y0,z0,x1,y1,z1,...]. */
export type Motion = {
  fps: number;
  frames: number[][];
  /** Per-frame overall confidence 0..1. */
  conf: number[];
  /** Optional per-frame per-joint confidence. */
  jointConf?: number[][];
  phases: Phase[];
  source: MotionSource;
  /** Hand holding the implement in the source clip. */
  hand: "r" | "l";
  implement?: "racquet" | "club" | "bat";
  /** Per-frame 2D joint positions in the source video, normalised 0..1 (x0,y0,x1,y1,...). */
  screen?: number[][];
  /** Source video width / height. */
  aspect?: number;
};

export const duration = (m: Motion) => (m.frames.length - 1) / m.fps;

export function frameToPose(f: number[]): Pose {
  const p: Pose = new Array(JOINT_COUNT);
  for (let i = 0; i < JOINT_COUNT; i++) p[i] = [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]];
  return p;
}
export function poseToFrame(p: Pose): number[] {
  const f: number[] = [];
  for (const v of p) f.push(round1(v[0]), round1(v[1]), round1(v[2]));
  return f;
}
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Pose at time t (seconds), linearly interpolated between frames. */
export function poseAt(frames: Pose[], fps: number, t: number): Pose {
  const n = frames.length;
  const fi = Math.max(0, Math.min(n - 1, t * fps));
  const i = Math.floor(fi);
  const k = fi - i;
  if (i >= n - 1 || k < 1e-6) return frames[Math.min(i, n - 1)];
  const a = frames[i];
  const b = frames[i + 1];
  return a.map((v, j) => lerp3(v, b[j], k));
}

export function confAt(m: Motion, t: number) {
  const i = Math.round(Math.max(0, Math.min(m.conf.length - 1, t * m.fps)));
  return m.conf[i] ?? 1;
}

/** Retarget a whole motion onto the athlete's avatar (mirroring for handedness when asked). */
export function retargetMotion(m: Motion, avatar: Avatar, opts: { matchHand: boolean }): {
  poses: Pose[];
  hand: "r" | "l";
} {
  const bl = boneLengths(avatar);
  let poses = m.frames.map(frameToPose);
  let hand = m.hand;
  if (opts.matchHand && m.hand !== avatar.hand) {
    poses = poses.map(mirrorPose);
    hand = avatar.hand;
  }
  const srcLeg = poses.reduce((s, p) => s + legLength(p), 0) / poses.length;
  return { poses: poses.map((p) => retargetPose(p, bl, srcLeg)), hand };
}

// ---------- keyframe authoring ----------
export type Keyframe = { t: number; pose: Vec3[] };

/** Catmull–Rom sampling of keyframes into a fixed-fps clip. */
export function sampleKeyframes(keys: Keyframe[], fps: number): number[][] {
  const end = keys[keys.length - 1].t;
  const count = Math.round(end * fps) + 1;
  const out: number[][] = [];
  for (let f = 0; f < count; f++) {
    const t = f / fps;
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1].t <= t) k++;
    const k0 = keys[Math.max(0, k - 1)];
    const k1 = keys[k];
    const k2 = keys[Math.min(keys.length - 1, k + 1)];
    const k3 = keys[Math.min(keys.length - 1, k + 2)];
    const span = k2.t - k1.t || 1;
    const u = Math.max(0, Math.min(1, (t - k1.t) / span));
    const pose: Pose = k1.pose.map((_, j) => {
      const r: Vec3 = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const p0 = k0.pose[j][c];
        const p1 = k1.pose[j][c];
        const p2 = k2.pose[j][c];
        const p3 = k3.pose[j][c];
        const m1 = (p2 - p0) / 2;
        const m2 = (p3 - p1) / 2;
        const u2 = u * u;
        const u3 = u2 * u;
        r[c] =
          (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
      }
      return r;
    });
    out.push(poseToFrame(pose));
  }
  return out;
}

/** Deterministic pseudo-random generator so sample data is stable. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Per-frame certainty: the least-certain joint when per-joint data exists. */
export function frameCertainty(m: Motion): number[] {
  return m.jointConf ? m.jointConf.map((jc) => Math.min(...jc)) : m.conf;
}
export const LOW_CERTAINTY = 0.6;

/** Mirror a motion to the other hand (frames and per-joint confidence). */
export function mirrorMotion(m: Motion): Motion {
  const swap = (i: number) => {
    const n = JOINTS[i];
    const o = n.startsWith("r") ? "l" + n.slice(1) : n.startsWith("l") ? "r" + n.slice(1) : n;
    return JOINTS.indexOf(o as (typeof JOINTS)[number]);
  };
  return {
    ...m,
    hand: m.hand === "r" ? "l" : "r",
    frames: m.frames.map((f) => poseToFrame(mirrorPose(frameToPose(f)))),
    jointConf: m.jointConf?.map((jc) => jc.map((_, i) => jc[swap(i)])),
  };
}
