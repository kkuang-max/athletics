/**
 * Skeleton model shared by every movement in MotionMirror.
 *
 * Coordinates are "design units" (DU): x grows to the viewer's right, y grows
 * downward (SVG convention) with the floor at GROUND_Y, and z grows toward the
 * camera. A person facing the camera has their right side at smaller x.
 * 1 cm of body height ≈ UNITS_PER_CM design units.
 */

export const JOINTS = [
  "head",
  "neck",
  "rSh",
  "lSh",
  "rEl",
  "lEl",
  "rWr",
  "lWr",
  "rHip",
  "lHip",
  "rKnee",
  "lKnee",
  "rAnk",
  "lAnk",
] as const;

export type JointName = (typeof JOINTS)[number];
export const J: Record<JointName, number> = Object.fromEntries(
  JOINTS.map((n, i) => [n, i]),
) as Record<JointName, number>;
export const JOINT_COUNT = JOINTS.length;

export type Vec3 = [number, number, number];
/** A pose: one Vec3 per joint, in JOINTS order. */
export type Pose = Vec3[];

export const GROUND_Y = 284;
export const FOOT_Y = 278; // ankle height when standing
export const CENTER_X = 100;
export const UNITS_PER_CM = 1.5;

export const JOINT_LABELS: Record<JointName, string> = {
  head: "Head",
  neck: "Neck",
  rSh: "Right shoulder",
  lSh: "Left shoulder",
  rEl: "Right elbow",
  lEl: "Left elbow",
  rWr: "Right wrist",
  lWr: "Left wrist",
  rHip: "Right hip",
  lHip: "Left hip",
  rKnee: "Right knee",
  lKnee: "Left knee",
  rAnk: "Right ankle",
  lAnk: "Left ankle",
};

/** Limbs drawn as segments. */
export const LIMBS: [JointName, JointName][] = [
  ["rSh", "rEl"],
  ["rEl", "rWr"],
  ["lSh", "lEl"],
  ["lEl", "lWr"],
  ["rHip", "rKnee"],
  ["rKnee", "rAnk"],
  ["lHip", "lKnee"],
  ["lKnee", "lAnk"],
];

export type BodyPart = "full" | "arm" | "legs" | "trunk";

export function partOf(j: JointName, hand: "r" | "l"): BodyPart[] {
  const parts: BodyPart[] = ["full"];
  if (j === `${hand}Sh` || j === `${hand}El` || j === `${hand}Wr`) parts.push("arm");
  if (/Hip|Knee|Ank/.test(j)) parts.push("legs");
  if (/head|neck|Sh|Hip/.test(j)) parts.push("trunk");
  return parts;
}

// ---------- vector helpers ----------
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mid = (a: Vec3, b: Vec3): Vec3 => mul(add(a, b), 0.5);
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export function norm(a: Vec3): Vec3 {
  const l = len(a);
  return l < 1e-9 ? [0, 1, 0] : mul(a, 1 / l);
}
export function angleBetween(a: Vec3, b: Vec3) {
  const c = dot(norm(a), norm(b));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

export const pelvisOf = (p: Pose) => mid(p[J.rHip], p[J.lHip]);

// ---------- avatar ----------
export type Avatar = {
  name: string;
  heightCm: number;
  /** Multipliers around average proportions (1 = average). */
  shoulders: number;
  hips: number;
  arms: number;
  legs: number;
  torso: number;
  build: number; // limb thickness multiplier
  color: string;
  hand: "r" | "l";
  /** Measured segment lengths in cm (Profile → Your body). */
  segments?: Segments;
};

export type Segments = { armSpan: number; upperArm: number; forearm: number; thigh: number; shin: number };

/** Typical segment lengths for a height, used until the athlete enters their own. */
export function defaultSegments(heightCm: number): Segments {
  const r = (v: number) => Math.round(v);
  return { armSpan: r(heightCm * 1.017), upperArm: r(heightCm * 0.19), forearm: r(heightCm * 0.152), thigh: r(heightCm * 0.258), shin: r(heightCm * 0.242) };
}

export const DEFAULT_AVATAR: Avatar = {
  name: "You",
  heightCm: 175,
  shoulders: 1,
  hips: 1,
  arms: 1,
  legs: 1,
  torso: 1,
  build: 1,
  color: "#E9E4F7",
  hand: "r",
};

export type BoneLengths = {
  hipHalf: number;
  shoulderHalf: number;
  spine: number; // pelvis -> neck
  neckHead: number; // neck -> head centre
  upperArm: number;
  forearm: number;
  thigh: number;
  shin: number;
  headR: number;
  height: number;
};

/** Stylised anthropometric proportions (fractions of standing height). */
export function boneLengths(a: Avatar): BoneLengths {
  const H = a.heightCm * UNITS_PER_CM;
  if (a.segments) {
    const s = a.segments;
    const U = UNITS_PER_CM;
    const hand = 0.108 * a.heightCm;
    const shoulderHalfCm = Math.max(0.045 * a.heightCm, s.armSpan / 2 - s.upperArm - s.forearm - hand);
    return {
      height: H,
      hipHalf: 0.042 * H * a.hips,
      shoulderHalf: shoulderHalfCm * U * a.shoulders,
      spine: 0.33 * H * a.torso,
      neckHead: 0.083 * H,
      upperArm: s.upperArm * U,
      forearm: s.forearm * U,
      thigh: s.thigh * U,
      shin: s.shin * U,
      headR: 0.053 * H,
    };
  }
  return {
    height: H,
    hipHalf: 0.042 * H * a.hips,
    shoulderHalf: 0.064 * H * a.shoulders,
    spine: 0.33 * H * a.torso,
    neckHead: 0.083 * H,
    upperArm: 0.15 * H * a.arms,
    forearm: 0.14 * H * a.arms,
    thigh: 0.235 * H * a.legs,
    shin: 0.245 * H * a.legs,
    headR: 0.053 * H,
  };
}

export function legLength(p: Pose) {
  return (
    (len(sub(p[J.rHip], p[J.rKnee])) +
      len(sub(p[J.rKnee], p[J.rAnk])) +
      len(sub(p[J.lHip], p[J.lKnee])) +
      len(sub(p[J.lKnee], p[J.lAnk]))) /
    2
  );
}

/** Mirror a pose left<->right (used to show right-handed references to left-handed athletes). */
export function mirrorPose(p: Pose): Pose {
  const out: Pose = new Array(JOINT_COUNT);
  JOINTS.forEach((name, i) => {
    const other = name.startsWith("r")
      ? (("l" + name.slice(1)) as JointName)
      : name.startsWith("l")
        ? (("r" + name.slice(1)) as JointName)
        : name;
    const v = p[J[other]];
    out[i] = [2 * CENTER_X - v[0], v[1], v[2]];
  });
  return out;
}

/**
 * Retarget a pose onto an avatar: keep every bone's direction from the source,
 * replace its length with the avatar's. The pelvis trajectory is scaled by the
 * leg-length ratio so jumps and weight shifts carry over, and feet that were
 * planted in the source stay planted.
 */
export function retargetPose(src: Pose, bl: BoneLengths, srcLeg: number): Pose {
  const out: Pose = new Array(JOINT_COUNT);
  const s = (bl.thigh + bl.shin) / (srcLeg || 1);
  const sp = pelvisOf(src);
  const pelvis: Vec3 = [CENTER_X + (sp[0] - CENTER_X) * s, GROUND_Y - (GROUND_Y - sp[1]) * s, sp[2] * s];

  const dir = (a: JointName | Vec3, b: JointName) =>
    norm(sub(src[J[b]], Array.isArray(a) ? a : src[J[a]]));

  out[J.rHip] = add(pelvis, mul(dir(sp, "rHip"), bl.hipHalf));
  out[J.lHip] = add(pelvis, mul(dir(sp, "lHip"), bl.hipHalf));
  const neck = add(pelvis, mul(dir(sp, "neck"), bl.spine));
  out[J.neck] = neck;
  out[J.head] = add(neck, mul(dir("neck", "head"), bl.neckHead));
  for (const side of ["r", "l"] as const) {
    const sh = add(neck, mul(dir("neck", `${side}Sh`), bl.shoulderHalf));
    const el = add(sh, mul(dir(`${side}Sh`, `${side}El`), bl.upperArm));
    const wr = add(el, mul(dir(`${side}El`, `${side}Wr`), bl.forearm));
    const hip = out[J[`${side}Hip`]];
    const kn = add(hip, mul(dir(`${side}Hip`, `${side}Knee`), bl.thigh));
    const an = add(kn, mul(dir(`${side}Knee`, `${side}Ank`), bl.shin));
    out[J[`${side}Sh`]] = sh;
    out[J[`${side}El`]] = el;
    out[J[`${side}Wr`]] = wr;
    out[J[`${side}Knee`]] = kn;
    out[J[`${side}Ank`]] = an;
  }
  // Ground contact: if a source foot was planted, plant the retargeted one.
  const srcLow = Math.max(src[J.rAnk][1], src[J.lAnk][1]);
  const outLow = Math.max(out[J.rAnk][1], out[J.lAnk][1]);
  let dy = 0;
  if (srcLow >= FOOT_Y - 3) dy = FOOT_Y - outLow;
  else if (outLow > FOOT_Y) dy = FOOT_Y - outLow;
  if (dy) for (const v of out) v[1] += dy;
  return out;
}

/**
 * Move a pose so its pelvis sits over another pose's pelvis (horizontal and
 * depth only, heights kept), for overlaying two motions that travel
 * differently across the floor or pool.
 */
export function alignPelvis(p: Pose, to: Pose): Pose {
  const a = pelvisOf(p);
  const b = pelvisOf(to);
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  return p.map((v) => [v[0] + dx, v[1], v[2] + dz] as Vec3);
}

// ---------- angles ----------
export type AngleKey = "elbow" | "shoulder" | "frontKnee" | "backKnee" | "trunk" | "offElbow";

export function jointAngles(p: Pose, hand: "r" | "l") {
  const o = hand === "r" ? "l" : "r";
  const pelvis = pelvisOf(p);
  const ang = (a: JointName, b: JointName, c: JointName) =>
    angleBetween(sub(p[J[a]], p[J[b]]), sub(p[J[c]], p[J[b]]));
  const trunkVec = sub(p[J.neck], pelvis);
  return {
    elbow: ang(`${hand}Sh`, `${hand}El`, `${hand}Wr`),
    offElbow: ang(`${o}Sh`, `${o}El`, `${o}Wr`),
    // shoulder abduction/flexion: angle between trunk-down and upper arm
    shoulder: angleBetween(mul(trunkVec, -1), sub(p[J[`${hand}El`]], p[J[`${hand}Sh`]])),
    frontKnee: ang(`${o}Hip`, `${o}Knee`, `${o}Ank`),
    backKnee: ang(`${hand}Hip`, `${hand}Knee`, `${hand}Ank`),
    trunk: angleBetween(trunkVec, [0, -1, 0]),
  } satisfies Record<AngleKey, number>;
}

export function angleLabel(k: AngleKey, hand: "r" | "l") {
  const side = hand === "r" ? "Right" : "Left";
  const off = hand === "r" ? "Left" : "Right";
  switch (k) {
    case "elbow":
      return `${side} elbow`;
    case "offElbow":
      return `${off} elbow`;
    case "shoulder":
      return `${side} shoulder`;
    case "frontKnee":
      return "Front knee";
    case "backKnee":
      return "Back knee";
    case "trunk":
      return "Trunk tilt";
  }
}

// ---------- camera / projection ----------
/**
 * yaw: turn about the vertical axis (degrees). pitch: tilt of the viewpoint,
 * +90 looking straight down from above, −90 straight up from below.
 */
export type Camera = { yaw: number; pitch?: number; zoom: number; panX: number; panY: number };
export const DEFAULT_CAMERA: Camera = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 };

/** Where the viewpoint tilts around: a height in the scene (DU). */
export type Tilt = { pitch: number; pivotY: number };
export const NO_TILT: Tilt = { pitch: 0, pivotY: 0 };

/**
 * Orthographic projection: turn about the vertical axis through the centre,
 * then tilt the viewpoint up or down about a horizontal axis at `tilt.pivotY`.
 * `d` is depth toward the viewer (for draw order).
 */
export function project(v: Vec3, yawDeg: number, tilt: Tilt = NO_TILT): { x: number; y: number; d: number } {
  const t = (yawDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const x = v[0] - CENTER_X;
  const sx = CENTER_X + x * c + v[2] * s;
  const d = -x * s + v[2] * c;
  if (!tilt.pitch) return { x: sx, y: v[1], d };
  const p = (tilt.pitch * Math.PI) / 180;
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const dy = v[1] - tilt.pivotY;
  // from above (p > 0), nearer points sit lower on screen and the head comes toward you
  return { x: sx, y: tilt.pivotY + dy * cp + d * sp, d: -dy * sp + d * cp };
}

// ---------- racquet ----------
export function racquetOf(p: Pose, hand: "r" | "l", bl: { height: number }) {
  const el = p[J[`${hand}El`]];
  const wr = p[J[`${hand}Wr`]];
  const d = norm(sub(wr, el));
  const handle = 0.085 * bl.height;
  const headR = 0.07 * bl.height;
  const throat = add(wr, mul(d, handle));
  const center = add(wr, mul(d, handle + headR));
  return { grip: wr, throat, center, dir: d, rx: headR, ry: headR * 0.66 };
}
