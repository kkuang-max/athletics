import { JOINTS, type JointName, type Vec3, boneLengths, DEFAULT_AVATAR, FOOT_Y } from "./skeleton";
import { type Keyframe, type Motion, type Phase, rng, sampleKeyframes } from "./motion";

/**
 * Curated movement library (MVP scope: one sport — tennis).
 *
 * Reference motions are hand-authored keyframes in design units for a
 * right-handed player facing the camera. They are "generated" motion and are
 * labelled as such in the UI; they are one way to perform each skill, not the
 * only correct one.
 */

export type Category = "Serve" | "Groundstrokes" | "Net play" | "Footwork";
export const CATEGORIES: Category[] = ["Serve", "Groundstrokes", "Net play", "Footwork"];

export type LibraryMovement = {
  id: string;
  name: string;
  category: Category;
  level: "Beginner" | "Intermediate" | "Advanced";
  premium: boolean;
  summary: string;
  cues: string[];
  /** The frame index used for still previews. */
  previewPhase: string;
  motion: Motion;
};

type PoseSpec = Partial<Record<JointName, [number, number, number?]>>;
function pose(base: Vec3[], spec: PoseSpec): Vec3[] {
  return JOINTS.map((j, i) => {
    const v = spec[j];
    return v ? [v[0], v[1], v[2] ?? 0] : ([...base[i]] as Vec3);
  });
}
function shift(p: Vec3[], dx: number, dy: number, dz = 0): Vec3[] {
  return p.map(([x, y, z]) => [x + dx, y + dy, z + dz]);
}

/**
 * Forward kinematics: build a pose from bone directions (lengths come from the
 * default avatar; retargeting re-applies each athlete's own lengths later).
 * Directions are in design units: x = person's left when facing the camera,
 * y = down, z = toward the camera.
 */
type FKSpec = {
  spine: Vec3;
  head?: Vec3;
  rShoulder?: Vec3;
  lShoulder?: Vec3;
  rUpper: Vec3;
  rFore: Vec3;
  lUpper: Vec3;
  lFore: Vec3;
  rThigh: Vec3;
  rShin: Vec3;
  lThigh: Vec3;
  lShin: Vec3;
  /** Lift the lowest foot this many units off the floor (jumps). */
  air?: number;
  /** Shift sideways / toward the camera. */
  dx?: number;
  dz?: number;
};
const BL = boneLengths(DEFAULT_AVATAR);
function fk(sp: FKSpec): Vec3[] {
  const n = (v: Vec3, l: number): Vec3 => {
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    return [(v[0] / m) * l, (v[1] / m) * l, (v[2] / m) * l];
  };
  const a = (p: Vec3, v: Vec3, l: number): Vec3 => {
    const d = n(v, l);
    return [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
  };
  const pelvis: Vec3 = [100 + (sp.dx ?? 0), 150, sp.dz ?? 0];
  const up = n(sp.spine, 1);
  // shoulder line: perpendicular to the spine in the frontal plane unless given
  const side: Vec3 = [-up[1], up[0], 0];
  const rHip = a(pelvis, [-1, 0, 0], BL.hipHalf);
  const lHip = a(pelvis, [1, 0, 0], BL.hipHalf);
  const neck = a(pelvis, sp.spine, BL.spine);
  const head = a(neck, sp.head ?? sp.spine, BL.neckHead);
  const rSh = a(neck, sp.rShoulder ?? [-side[0], -side[1], -side[2]], BL.shoulderHalf);
  const lSh = a(neck, sp.lShoulder ?? side, BL.shoulderHalf);
  const rEl = a(rSh, sp.rUpper, BL.upperArm);
  const rWr = a(rEl, sp.rFore, BL.forearm);
  const lEl = a(lSh, sp.lUpper, BL.upperArm);
  const lWr = a(lEl, sp.lFore, BL.forearm);
  const rKnee = a(rHip, sp.rThigh, BL.thigh);
  const rAnk = a(rKnee, sp.rShin, BL.shin);
  const lKnee = a(lHip, sp.lThigh, BL.thigh);
  const lAnk = a(lKnee, sp.lShin, BL.shin);
  const p: Vec3[] = [head, neck, rSh, lSh, rEl, lEl, rWr, lWr, rHip, lHip, rKnee, lKnee, rAnk, lAnk];
  const dy = FOOT_Y - (sp.air ?? 0) - Math.max(rAnk[1], lAnk[1]);
  return p.map(([x, y, z]) => [x, y + dy, z]);
}

const STAND: Vec3[] = pose(
  JOINTS.map(() => [100, 150, 0] as Vec3),
  {
    head: [100, 40],
    neck: [100, 62],
    rSh: [84, 70],
    lSh: [116, 70],
    rEl: [80, 104, 8],
    lEl: [120, 104, 8],
    rWr: [94, 128, 22],
    lWr: [106, 128, 22],
    rHip: [90, 152],
    lHip: [110, 152],
    rKnee: [88, 214, 4],
    lKnee: [114, 214, 4],
    rAnk: [86, 278],
    lAnk: [118, 278],
  },
);

// ---------------- Flat serve ----------------
const SERVE_READY = STAND;
// Key positions posed by joint angle so the model sits inside the published
// ranges (lib/research.ts): trophy front-knee flexion ~65°, trunk ~25°;
// impact shoulder elevation ~110°, elbow flexion ~30°.
const SPEC_TOSS: FKSpec = {
  spine: [-0.05, -1, -0.12],
  rUpper: [-0.3, 1, -0.45],
  rFore: [-0.1, 1, -0.6],
  lUpper: [0.2, -1, 0.35],
  lFore: [0.12, -1, 0.3],
  rThigh: [-0.06, 1, 0.22],
  rShin: [-0.02, 1, -0.18],
  lThigh: [0.08, 1, 0.3],
  lShin: [0.06, 1, -0.22],
};
const SERVE_TOSS = fk(SPEC_TOSS);
const SPEC_TROPHY: FKSpec = {
  spine: [-0.15, -1, -0.44],
  head: [0.1, -1, -0.1],
  rShoulder: [-1, 0.22, -0.15],
  lShoulder: [1, -0.22, 0.15],
  rUpper: [-0.85, -0.05, -0.5],
  rFore: [-0.05, -1, -0.25],
  lUpper: [0.3, -1, 0.2],
  lFore: [0.1, -1, 0.15],
  rThigh: [-0.1, 1, 0.55],
  rShin: [0, 1, -0.45],
  lThigh: [0.12, 1, 0.7],
  lShin: [0.05, 1, -0.55],
};
const SERVE_TROPHY = fk(SPEC_TROPHY);
const SERVE_COCKING = fk({
  spine: [0.15, -1, -0.15],
  rUpper: [-0.95, -0.45, -0.3],
  rFore: [0.15, 0.8, -0.85],
  lUpper: [0.5, -0.2, 0.45],
  lFore: [0.2, 0.7, 0.5],
  rThigh: [-0.08, 1, 0.3],
  rShin: [-0.02, 1, -0.25],
  lThigh: [0.1, 1, 0.35],
  lShin: [0.05, 1, -0.28],
});
const SERVE_ACCEL = fk({
  spine: [0.45, -1, 0.15],
  rUpper: [-0.7, -1, 0.05],
  rFore: [-0.25, -1, -0.5],
  lUpper: [0.4, 1, 0.4],
  lFore: [-0.3, 0.2, 0.7],
  rThigh: [-0.05, 1, 0.2],
  rShin: [-0.03, 1, 0.1],
  lThigh: [0.06, 1, 0.18],
  lShin: [0.03, 1, -0.05],
  air: 3,
});
const SPEC_CONTACT: FKSpec = {
  spine: [0.62, -1, 0.25],
  head: [0.3, -1, 0.2],
  rUpper: [-0.6, -1, 0.15],
  rFore: [-0.1, -1, 0.3],
  lUpper: [0.35, 1, 0.4],
  lFore: [-0.6, -0.3, 0.6],
  rThigh: [-0.05, 1, 0.2],
  rShin: [-0.05, 1, 0.35],
  lThigh: [0.05, 1, 0.15],
  lShin: [0, 1, -0.05],
  air: 6,
  dz: 6,
};
const SERVE_CONTACT = fk(SPEC_CONTACT);
const SERVE_FINISH = pose(STAND, {
  head: [110, 50, 12],
  neck: [106, 72, 8],
  rSh: [92, 80, 6],
  lSh: [122, 80],
  rEl: [112, 112, 22],
  lEl: [134, 110, -4],
  rWr: [134, 138, 16],
  lWr: [128, 132, -10],
  rHip: [94, 156],
  lHip: [114, 156],
  rKnee: [94, 212, 14],
  lKnee: [122, 214],
  rAnk: [96, 278, 16],
  lAnk: [124, 278],
});
const SERVE_KEYS: Keyframe[] = [
  { t: 0, pose: SERVE_READY },
  { t: 0.42, pose: SERVE_TOSS },
  { t: 0.98, pose: SERVE_TROPHY },
  { t: 1.16, pose: SERVE_COCKING },
  { t: 1.28, pose: SERVE_ACCEL },
  { t: 1.36, pose: SERVE_CONTACT },
  { t: 1.8, pose: SERVE_FINISH },
  { t: 2.0, pose: shift(SERVE_FINISH, 0, 2) },
];
// Kovacs & Ellenbecker's 8-stage serve model.
const SERVE_PHASES: Phase[] = [
  { name: "Start", t: 0 },
  { name: "Release", t: 0.42 },
  { name: "Loading", t: 0.62 },
  { name: "Cocking", t: 0.98 },
  { name: "Acceleration", t: 1.22 },
  { name: "Contact", t: 1.36 },
  { name: "Deceleration", t: 1.46 },
  { name: "Finish", t: 1.72 },
];

// ---------------- Kick serve (variation) ----------------
const KICK_KEYS: Keyframe[] = [
  { t: 0, pose: SERVE_READY },
  { t: 0.44, pose: fk({ ...SPEC_TOSS, lUpper: [0.05, -1, 0.1], lFore: [0, -1, 0.05] }) },
  { t: 1.02, pose: fk({ ...SPEC_TROPHY, spine: [-0.25, -1, -0.42], head: [-0.05, -1, -0.25], lUpper: [0.05, -1, 0.05] }) },
  { t: 1.2, pose: SERVE_COCKING },
  { t: 1.32, pose: SERVE_ACCEL },
  { t: 1.4, pose: fk({ ...SPEC_CONTACT, spine: [0.5, -1, 0.1], rUpper: [-0.5, -1, 0.05], rFore: [-0.15, -1, 0.15] }) },
  { t: 1.84, pose: SERVE_FINISH },
  { t: 2.04, pose: shift(SERVE_FINISH, 0, 2) },
];

// ---------------- Forehand ----------------
const GROUND_READY = pose(STAND, {
  head: [100, 46],
  neck: [100, 68],
  rSh: [84, 76],
  lSh: [116, 76],
  rEl: [82, 108, 14],
  lEl: [118, 108, 14],
  rWr: [94, 124, 30],
  lWr: [106, 124, 30],
  rHip: [89, 156],
  lHip: [111, 156],
  rKnee: [82, 212, 12],
  lKnee: [118, 212, 12],
  rAnk: [78, 278],
  lAnk: [122, 278],
});
const FH_TURN = pose(GROUND_READY, {
  rSh: [90, 76, -14],
  lSh: [110, 76, 14],
  rEl: [76, 100, -26],
  rWr: [68, 94, -46],
  lEl: [104, 100, 24],
  lWr: [92, 104, 34],
  rHip: [92, 156, -6],
  lHip: [108, 156, 6],
  rKnee: [80, 214, 6],
  lKnee: [116, 212, 16],
  rAnk: [76, 278, -4],
  lAnk: [124, 278, 6],
});
const FH_DROP = pose(FH_TURN, { rEl: [78, 112, -24], rWr: [74, 140, -32] });
const FH_CONTACT = pose(GROUND_READY, {
  rSh: [84, 76, 4],
  lSh: [116, 76, -4],
  rEl: [76, 112, 22],
  rWr: [80, 126, 46],
  lEl: [126, 104, -10],
  lWr: [132, 120, -4],
  rKnee: [84, 210, 8],
  lKnee: [118, 212, 6],
});
const FH_FINISH = pose(GROUND_READY, {
  head: [101, 44],
  neck: [101, 66],
  rSh: [94, 76, 14],
  lSh: [108, 76, -14],
  rEl: [112, 74, 26],
  rWr: [124, 56, 8],
  lEl: [124, 98, -18],
  lWr: [118, 116, -26],
  rHip: [94, 156, 6],
  lHip: [108, 156, -6],
  rKnee: [86, 212, 10],
  rAnk: [80, 274, -2],
});
const FH_KEYS: Keyframe[] = [
  { t: 0, pose: GROUND_READY },
  { t: 0.35, pose: FH_TURN },
  { t: 0.7, pose: FH_DROP },
  { t: 0.95, pose: FH_CONTACT },
  { t: 1.3, pose: FH_FINISH },
  { t: 1.6, pose: shift(FH_FINISH, 0, 1) },
];

// ---------------- One-handed backhand ----------------
const BH_TURN = pose(GROUND_READY, {
  rSh: [94, 76, 14],
  lSh: [106, 76, -14],
  rEl: [108, 104, 10],
  rWr: [124, 110, -20],
  lEl: [112, 100, 0],
  lWr: [122, 106, -14],
  rHip: [92, 156, 6],
  lHip: [108, 156, -6],
  rKnee: [84, 212, 16],
  lKnee: [120, 214, 6],
  rAnk: [80, 278, 6],
});
const BH_BACK = pose(BH_TURN, { rWr: [130, 96, -40], rEl: [114, 100, -6], lWr: [126, 100, -30], lEl: [116, 98, -12] });
const BH_CONTACT = pose(GROUND_READY, {
  rSh: [90, 76, 10],
  lSh: [110, 76, -10],
  rEl: [86, 106, 26],
  rWr: [80, 126, 48],
  lEl: [124, 92, -24],
  lWr: [134, 104, -40],
  rKnee: [84, 210, 14],
});
const BH_FINISH = pose(GROUND_READY, {
  head: [99, 44],
  neck: [99, 66],
  rSh: [86, 76, 4],
  lSh: [114, 76, -4],
  rEl: [72, 70, 20],
  rWr: [60, 44, 6],
  lEl: [128, 96, -26],
  lWr: [138, 110, -36],
  rKnee: [84, 212, 12],
});
const BH_KEYS: Keyframe[] = [
  { t: 0, pose: GROUND_READY },
  { t: 0.4, pose: BH_TURN },
  { t: 0.75, pose: BH_BACK },
  { t: 1.0, pose: BH_CONTACT },
  { t: 1.35, pose: BH_FINISH },
  { t: 1.6, pose: shift(BH_FINISH, 0, 1) },
];

// ---------------- Forehand volley ----------------
const VOLLEY_READY = pose(GROUND_READY, { rWr: [96, 106, 34], lWr: [104, 108, 34], rEl: [82, 104, 16], lEl: [118, 104, 16] });
const VOLLEY_SET = pose(VOLLEY_READY, {
  rSh: [86, 76, -6],
  lSh: [114, 76, 6],
  rEl: [74, 96, 0],
  rWr: [70, 80, -6],
  lWr: [102, 104, 30],
});
const VOLLEY_CONTACT = pose(VOLLEY_SET, {
  rEl: [78, 98, 22],
  rWr: [80, 90, 46],
  lEl: [120, 102, 10],
  lWr: [120, 116, 16],
  lKnee: [116, 208, 24],
  lAnk: [118, 278, 28],
});
const VOLLEY_KEYS: Keyframe[] = [
  { t: 0, pose: VOLLEY_READY },
  { t: 0.3, pose: VOLLEY_SET },
  { t: 0.55, pose: VOLLEY_CONTACT },
  { t: 0.85, pose: pose(VOLLEY_CONTACT, { rWr: [82, 94, 40] }) },
  { t: 1.1, pose: VOLLEY_READY },
];

// ---------------- Overhead smash ----------------
const SMASH_SET = pose(SERVE_TROPHY, { lWr: [124, 4, 18], lEl: [126, 36, 12] });
const SMASH_KEYS: Keyframe[] = [
  { t: 0, pose: GROUND_READY },
  { t: 0.35, pose: pose(SMASH_SET, { rKnee: [80, 210, 8], lKnee: [120, 210, 8] }) },
  { t: 0.75, pose: SMASH_SET },
  { t: 1.05, pose: SERVE_CONTACT },
  { t: 1.4, pose: SERVE_FINISH },
  { t: 1.6, pose: shift(SERVE_FINISH, 0, 2) },
];

// ---------------- Split step ----------------
const SPLIT_WALK = pose(STAND, {
  rAnk: [88, 278],
  lAnk: [112, 278],
  rKnee: [88, 214, 4],
  lKnee: [112, 214, 4],
});
const SPLIT_HOP = shift(pose(SPLIT_WALK, { rKnee: [86, 212, 8], lKnee: [114, 212, 8] }), 0, -10);
const SPLIT_LAND = pose(GROUND_READY, {
  head: [100, 52],
  neck: [100, 74],
  rSh: [84, 82],
  lSh: [116, 82],
  rEl: [76, 112, 14],
  lEl: [124, 112, 14],
  rWr: [92, 128, 30],
  lWr: [108, 128, 30],
  rHip: [89, 162],
  lHip: [111, 162],
  rKnee: [76, 218, 12],
  lKnee: [124, 218, 12],
  rAnk: [70, 278],
  lAnk: [130, 278],
});
const SPLIT_PUSH = shift(pose(SPLIT_LAND, { lKnee: [128, 216, 8], lAnk: [140, 278], rKnee: [80, 216, 12] }), -8, -2);
const SPLIT_KEYS: Keyframe[] = [
  { t: 0, pose: SPLIT_WALK },
  { t: 0.35, pose: SPLIT_HOP },
  { t: 0.55, pose: SPLIT_LAND },
  { t: 0.85, pose: SPLIT_PUSH },
  { t: 1.2, pose: shift(SPLIT_PUSH, -10, 0) },
];

function generated(keys: Keyframe[], phases: Phase[], racquet = true): Motion {
  const frames = sampleKeyframes(keys, 60);
  return {
    fps: 60,
    frames,
    conf: frames.map(() => 1),
    phases,
    source: "generated",
    hand: "r",
    implement: racquet ? "racquet" : undefined,
  };
}

export const LIBRARY: LibraryMovement[] = [
  {
    id: "flat-serve",
    name: "Flat serve",
    category: "Serve",
    level: "Intermediate",
    premium: false,
    summary: "A first serve hit with little spin: toss in front, reach up through contact.",
    cues: ["Toss slightly in front of the hitting shoulder", "Elbow at shoulder height in the trophy position", "Reach up and out through contact"],
    previewPhase: "Loading",
    motion: generated(SERVE_KEYS, SERVE_PHASES),
  },
  {
    id: "kick-serve",
    name: "Kick serve",
    category: "Serve",
    level: "Advanced",
    premium: true,
    summary: "A topspin second serve: toss over the head, back arches, brush up the ball.",
    cues: ["Toss above or slightly behind the head", "Keep the back arched longer", "Swing up and out to the side"],
    previewPhase: "Loading",
    motion: generated(KICK_KEYS, [
      { name: "Start", t: 0 },
      { name: "Release", t: 0.44 },
      { name: "Loading", t: 0.64 },
      { name: "Cocking", t: 1.02 },
      { name: "Acceleration", t: 1.26 },
      { name: "Contact", t: 1.4 },
      { name: "Deceleration", t: 1.5 },
      { name: "Finish", t: 1.76 },
    ]),
  },
  {
    id: "forehand",
    name: "Topspin forehand",
    category: "Groundstrokes",
    level: "Beginner",
    premium: false,
    summary: "The modern forehand: unit turn, racquet drop, low-to-high swing.",
    cues: ["Turn shoulders and hips together", "Let the racquet drop below the ball", "Finish over the opposite shoulder"],
    previewPhase: "Contact",
    motion: generated(FH_KEYS, [
      { name: "Ready", t: 0 },
      { name: "Unit turn", t: 0.35 },
      { name: "Backswing", t: 0.55 },
      { name: "Forward swing", t: 0.78 },
      { name: "Contact", t: 0.95 },
      { name: "Follow-through", t: 1.1 },
    ]),
  },
  {
    id: "one-hand-backhand",
    name: "One-handed backhand",
    category: "Groundstrokes",
    level: "Advanced",
    premium: true,
    summary: "Shoulder turn with the off hand on the throat, then extend through contact.",
    cues: ["Off hand guides the racquet back", "Contact out in front of the front foot", "Arms separate at contact for balance"],
    previewPhase: "Contact",
    motion: generated(BH_KEYS, [
      { name: "Ready", t: 0 },
      { name: "Unit turn", t: 0.4 },
      { name: "Backswing", t: 0.62 },
      { name: "Forward swing", t: 0.85 },
      { name: "Contact", t: 1.0 },
      { name: "Follow-through", t: 1.15 },
    ]),
  },
  {
    id: "forehand-volley",
    name: "Forehand volley",
    category: "Net play",
    level: "Beginner",
    premium: false,
    summary: "A compact punch at the net with a step toward the ball.",
    cues: ["Racquet head stays above the wrist", "Short backswing", "Step in with the opposite foot"],
    previewPhase: "Contact",
    motion: generated(VOLLEY_KEYS, [
      { name: "Ready", t: 0 },
      { name: "Set", t: 0.3 },
      { name: "Contact", t: 0.55 },
      { name: "Recover", t: 0.85 },
    ]),
  },
  {
    id: "overhead-smash",
    name: "Overhead smash",
    category: "Net play",
    level: "Intermediate",
    premium: true,
    summary: "Turn sideways, point at the ball, then hit down from full reach.",
    cues: ["Turn and point at the ball early", "Racquet set behind the head", "Hit at full reach"],
    previewPhase: "Set",
    motion: generated(SMASH_KEYS, [
      { name: "Ready", t: 0 },
      { name: "Turn", t: 0.35 },
      { name: "Set", t: 0.75 },
      { name: "Contact", t: 1.05 },
      { name: "Finish", t: 1.4 },
    ]),
  },
  {
    id: "split-step",
    name: "Split step",
    category: "Footwork",
    level: "Beginner",
    premium: false,
    summary: "A small hop timed with the opponent's contact so you land ready to move.",
    cues: ["Small hop, not a jump", "Land on the balls of the feet, wide", "Push off toward the ball"],
    previewPhase: "Land",
    motion: generated(SPLIT_KEYS, [
      { name: "Approach", t: 0 },
      { name: "Hop", t: 0.35 },
      { name: "Land", t: 0.55 },
      { name: "Push off", t: 0.85 },
    ], false),
  },
];

export const getLibraryMovement = (id: string) => LIBRARY.find((m) => m.id === id);

/** Slice serve: the flat serve with contact out to the hitting side (illustrative). */
export const SLICE_SERVE_MOTION: Motion = generated(
  SERVE_KEYS.map((k, i) => (i === 5 ? { t: k.t, pose: fk({ ...SPEC_CONTACT, spine: [0.5, -1, 0.2], rUpper: [-0.8, -1, 0.2], rFore: [-0.45, -1, 0.3] }) } : k)),
  SERVE_PHASES,
);

// ---------------- Sample attempts ----------------
// "Your" flat serve: racquet elbow drops at trophy, less knee bend, lower contact.
// "Your" serve: shallow knee bend and a low hitting elbow at the trophy
// position, arm still bent at impact.
const YOU_TROPHY = fk({
  ...SPEC_TROPHY,
  spine: [-0.1, -1, -0.3],
  rUpper: [-0.75, 0.45, -0.4],
  rFore: [0, -1, -0.2],
  lUpper: [0.25, -1, 0.15],
  rThigh: [-0.08, 1, 0.32],
  rShin: [0, 1, -0.25],
  lThigh: [0.1, 1, 0.4],
  lShin: [0.05, 1, -0.3],
});
const YOU_TOSS = fk({ ...SPEC_TOSS, lUpper: [0.3, -1, 0.3], lFore: [0.25, -0.8, 0.3] });
const YOU_CONTACT = fk({ ...SPEC_CONTACT, rUpper: [-0.75, -1, 0.2], rFore: [0.15, -1, 0.55], air: 2 });

function blendPose(a: Vec3[], b: Vec3[], w: number): Vec3[] {
  return a.map((v, i) => [v[0] + (b[i][0] - v[0]) * w, v[1] + (b[i][1] - v[1]) * w, v[2] + (b[i][2] - v[2]) * w]);
}

/**
 * Build a sample "estimated from video" serve attempt. `w` scales how far the
 * attempt departs from the reference (1 = the design's Attempt 3).
 */
export function sampleServeAttempt(w: number, seed: number, uncertain: [number, number] | null): Motion {
  const keys: Keyframe[] = [
    { t: 0, pose: SERVE_READY },
    { t: 0.38, pose: blendPose(SERVE_TOSS, YOU_TOSS, w) },
    { t: 1.03, pose: blendPose(SERVE_TROPHY, YOU_TROPHY, w) },
    { t: 1.42, pose: blendPose(SERVE_CONTACT, YOU_CONTACT, w) },
    { t: 1.84, pose: SERVE_FINISH },
    { t: 2.0, pose: shift(SERVE_FINISH, 0, 2) },
  ];
  const frames = sampleKeyframes(keys, 60);
  const rand = rng(seed);
  const conf: number[] = [];
  const jointConf: number[][] = [];
  frames.forEach((f, i) => {
    const low = uncertain && i >= uncertain[0] && i <= uncertain[1];
    const jc = Array.from({ length: f.length / 3 }, (_, j) => {
      const isLeftArm = j === 3 || j === 5 || j === 7;
      if (low && isLeftArm) return 0.35 + rand() * 0.15;
      return 0.9 + rand() * 0.08;
    });
    // small tracking jitter
    for (let k = 0; k < f.length; k++) f[k] = Math.round((f[k] + (rand() - 0.5) * (low ? 2.4 : 0.8)) * 10) / 10;
    jointConf.push(jc.map((c) => Math.round(c * 100) / 100));
    conf.push(Math.round((jc.reduce((s, c) => s + c, 0) / jc.length) * 100) / 100);
  });
  return {
    fps: 60,
    frames,
    conf,
    jointConf,
    phases: [
      { name: "Start", t: 0 },
      { name: "Release", t: 0.38 },
      { name: "Loading", t: 0.62 },
      { name: "Cocking", t: 1.03 },
      { name: "Acceleration", t: 1.28 },
      { name: "Contact", t: 1.42 },
      { name: "Deceleration", t: 1.52 },
      { name: "Finish", t: 1.76 },
    ],
    source: "estimated",
    hand: "r",
    implement: "racquet",
  };
}

/**
 * A simulated "estimated from video" attempt for any reference, for trying the
 * app without footage. Applies a few common deviations (lower hitting arm,
 * straighter legs, later timing) plus tracking noise and a hidden-limb stretch.
 */
export function simulateAttempt(ref: Motion, seed: number): Motion {
  const rand = rng(seed);
  const hand = ref.hand;
  const o = hand === "r" ? "l" : "r";
  const idx = (n: string) => JOINTS.indexOf(n as JointName);
  const el = idx(`${hand}El`);
  const wr = idx(`${hand}Wr`);
  const kneeA = idx(`${o}Knee`);
  const kneeB = idx(`${hand}Knee`);
  const hipA = idx(`${o}Hip`);
  const hipB = idx(`${hand}Hip`);
  const ankA = idx(`${o}Ank`);
  const ankB = idx(`${hand}Ank`);
  const stretch = 1.06;
  const n = ref.frames.length;
  const outN = Math.round(n * stretch);
  const frames: number[][] = [];
  const conf: number[] = [];
  const jointConf: number[][] = [];
  const hideStart = Math.floor(outN * (0.3 + rand() * 0.2));
  const hideEnd = hideStart + Math.floor(outN * 0.12);
  const hidden = [idx(`${o}El`), idx(`${o}Wr`)];
  for (let i = 0; i < outN; i++) {
    const src = ref.frames[Math.min(n - 1, Math.round(i / stretch))].slice();
    const u = i / (outN - 1);
    const bump = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.2) / 0.6)));
    src[el * 3 + 1] += 14 * bump;
    src[wr * 3 + 1] += 10 * bump;
    for (const [k, h, a] of [
      [kneeA, hipA, ankA],
      [kneeB, hipB, ankB],
    ]) {
      // straighten knees: pull the knee toward the hip–ankle line
      for (let c = 0; c < 3; c++) {
        const line = (src[h * 3 + c] + src[a * 3 + c]) / 2;
        src[k * 3 + c] += (line - src[k * 3 + c]) * 0.45;
      }
    }
    const low = i >= hideStart && i <= hideEnd;
    for (let k = 0; k < src.length; k++) src[k] = Math.round((src[k] + (rand() - 0.5) * (low ? 2.4 : 0.8)) * 10) / 10;
    const jc = JOINTS.map((_, j) => (low && hidden.includes(j) ? 0.35 + rand() * 0.15 : 0.9 + rand() * 0.08));
    frames.push(src);
    jointConf.push(jc.map((c) => Math.round(c * 100) / 100));
    conf.push(Math.round((jc.reduce((s, c) => s + c, 0) / jc.length) * 100) / 100);
  }
  return {
    ...ref,
    frames,
    conf,
    jointConf,
    phases: [{ name: "Start", t: 0 }],
    source: "estimated",
  };
}
