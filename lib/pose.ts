"use client";

import { CENTER_X, FOOT_Y, JOINT_COUNT, type Pose, type Vec3 } from "./skeleton";
import { poseToFrame, type Motion } from "./motion";

/**
 * Pose estimation from video, entirely in the browser (MediaPipe Pose
 * Landmarker). The video file never leaves the device; only the extracted
 * joint positions are kept.
 */

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task";
const WASM_PATH = "/mediapipe/wasm";
const DU_PER_M = 150;

// Segments used to relate image pixels to metres: shoulder–hip, hip–knee,
// knee–ankle and upper arm on both sides (MediaPipe indices).
const SCALE_SEGS: [number, number][] = [[11, 23], [12, 24], [23, 25], [24, 26], [25, 27], [26, 28], [11, 13], [12, 14]];

/**
 * Where the body is in the frame: hip midpoint in pixels, and pixels per metre
 * from segment lengths in the image vs the (camera-aligned) world landmarks.
 */
function placement(world: LM[], img: LM[], w: number, h: number) {
  let px = 0;
  let m = 0;
  for (const [a, b] of SCALE_SEGS) {
    px += Math.hypot((img[a].x - img[b].x) * w, (img[a].y - img[b].y) * h);
    m += Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y);
  }
  return { hip: [((img[23].x + img[24].x) / 2) * w, ((img[23].y + img[24].y) / 2) * h] as [number, number], ppm: m > 1e-3 ? px / m : 0 };
}
const SAMPLE_FPS = 30;
export const MAX_CLIP_SECONDS = 20;
const LOW_CONF = 0.6;
/** Longest run of missing frames (~0.3 s) still treated as a fair guess. */
const MAX_GUESS_GAP = 9;

// our joint -> MediaPipe landmark index (head/neck are derived)
const MP: Record<number, number> = { 2: 12, 3: 11, 4: 14, 5: 13, 6: 16, 7: 15, 8: 24, 9: 23, 10: 26, 11: 25, 12: 28, 13: 27 };
const PARTS: { name: string; joints: number[] }[] = [
  { name: "right arm", joints: [2, 4, 6] },
  { name: "left arm", joints: [3, 5, 7] },
  { name: "right leg", joints: [8, 10, 12] },
  { name: "left leg", joints: [9, 11, 13] },
  { name: "head", joints: [0] },
];

export type ExtractResult = {
  motion: Motion;
  confidence: number;
  issues: string[];
};

export type CapturedFrame = { t: number; dataUrl: string; thumb: string };

/**
 * Grab `n` evenly spaced stills from the trimmed clip: a larger JPEG for the
 * AI coach (not stored) and a small thumbnail kept with the attempt.
 */
/**
 * Frames to send for a clip: every 0.25s for short clips, thinning out to
 * every 0.5s by 12s, always between 8 and 24.
 */
export const framesFor = (seconds: number) => Math.max(8, Math.min(24, Math.ceil(seconds / 0.25)));

/** Small evenly spaced thumbnails across the whole video, for the trim filmstrip. */
export async function filmstrip(src: string, n: number): Promise<{ t: number; src: string }[]> {
  const video = await loadVideo(src);
  const c = document.createElement("canvas");
  c.width = 120;
  c.height = Math.round((120 * (video.videoHeight || 9)) / (video.videoWidth || 16));
  const ctx = c.getContext("2d");
  const d = Number.isFinite(video.duration) ? video.duration : 0;
  const out: { t: number; src: string }[] = [];
  for (let i = 0; i < n; i++) {
    const t = (d * (i + 0.5)) / n;
    await seek(video, t);
    ctx?.drawImage(video, 0, 0, c.width, c.height);
    out.push({ t, src: c.toDataURL("image/jpeg", 0.5) });
  }
  return out;
}

export async function captureFrames(src: string, start: number, end: number, n = 8): Promise<CapturedFrame[]> {
  const video = await loadVideo(src);
  const big = document.createElement("canvas");
  const small = document.createElement("canvas");
  const ar = (video.videoHeight || 9) / (video.videoWidth || 16);
  const bw = Math.min(512, video.videoWidth || 512);
  big.width = bw;
  big.height = Math.round(bw * ar);
  small.width = 200;
  small.height = Math.round(200 * ar);
  const bctx = big.getContext("2d");
  const sctx = small.getContext("2d");
  const out: CapturedFrame[] = [];
  for (let i = 0; i < n; i++) {
    const t = start + ((end - start) * (i + 0.5)) / n;
    await seek(video, t);
    bctx?.drawImage(video, 0, 0, big.width, big.height);
    sctx?.drawImage(video, 0, 0, small.width, small.height);
    out.push({ t: t - start, dataUrl: big.toDataURL("image/jpeg", 0.72), thumb: small.toDataURL("image/jpeg", 0.55) });
  }
  return out;
}

export class FootageError extends Error {}

type LM = { x: number; y: number; z: number; visibility?: number };

/** VIDEO-mode timestamps must increase across every call on the shared landmarker. */
let clock = 0;
export const tick = (ms: number) => (clock += ms);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const landmarkerPromises: Partial<Record<"VIDEO" | "IMAGE", Promise<any>>> = {};
/**
 * Shared pose landmarker. VIDEO mode tracks across calls (timestamps must
 * increase, see `tick`); IMAGE mode treats every call independently, which is
 * what the any-angle detector needs since it feeds rotated copies of frames.
 */
export async function getLandmarker(mode: "VIDEO" | "IMAGE" = "VIDEO") {
  if (!landmarkerPromises[mode]) {
    const p = (async () => {
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
      const opts = (delegate: "GPU" | "CPU") => ({
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: mode,
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      try {
        return await vision.PoseLandmarker.createFromOptions(fileset, opts("GPU"));
      } catch {
        return await vision.PoseLandmarker.createFromOptions(fileset, opts("CPU"));
      }
    })();
    landmarkerPromises[mode] = p;
    p.catch(() => {
      delete landmarkerPromises[mode];
    });
  }
  return landmarkerPromises[mode]!;
}

/* ------------------------------------------------------------------ */
/* Any-angle detection                                                 */
/* ------------------------------------------------------------------ */

// Shoulders, elbows, wrists, hips, knees, ankles (MediaPipe indices).
const CORE_LM = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
/** Good enough to stop trying other rotations. */
const ACCEPT_SCORE = 0.72;
/** Largest side of the rotated canvas; the model works at 256px anyway. */
const ROT_MAX = 720;

export type AngleDetection = {
  /** Image landmarks, normalised to the original (unrotated) frame. */
  img: LM[];
  /** World landmarks (metres), rotated back to the original frame's axes. */
  world: LM[];
  /** Rotation (degrees, clockwise) the frame was turned to find the body. */
  angle: number;
  score: number;
  /** Region of the frame the body was found in. */
  crop: { cx: number; cy: number; size: number };
};

const norm360 = (a: number) => ((Math.round(a) % 360) + 360) % 360;
const angDist = (a: number, b: number) => {
  const d = Math.abs(norm360(a) - norm360(b));
  return Math.min(d, 360 - d);
};

const scoreOf = (img: LM[]) => CORE_LM.reduce((s, i) => s + (img[i].visibility ?? 0), 0) / CORE_LM.length;

/**
 * Rotation (degrees clockwise) that turns the body upright, from the torso
 * direction in a detection (hips → shoulders should point up the image).
 */
function uprightAngle(img: LM[], w: number, h: number): number {
  const ux = ((img[11].x + img[12].x) / 2 - (img[23].x + img[24].x) / 2) * w;
  const uy = ((img[11].y + img[12].y) / 2 - (img[23].y + img[24].y) / 2) * h;
  if (Math.hypot(ux, uy) < 1e-6) return 0;
  const phi = (Math.atan2(uy, ux) * 180) / Math.PI;
  return norm360(-90 - phi);
}

type Src = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;
/** Square region of the source frame, in source pixels. */
type Crop = { cx: number; cy: number; size: number };

/** Canvas side for zoomed crops; the model works at 256px internally. */
const CROP_PX = 512;
/** Frames a lost body is still searched for around its last position. */
const TRACK_FRAMES = 20;
/** Largest jump from the previous frame, in body lengths, still the same body. */
const CONTINUITY_JUMP = 0.35;
/** Zoomed tiles searched per call while the body is lost. */
const TILES_PER_CALL = 3;

export type AngleDetector = ((
  src: Src,
  hint?: number | null,
  /** `consecutive`: frames follow each other closely (≤ 1/30 s), so each must match the last. */
  opts?: { sweep?: boolean; consecutive?: boolean },
) => Promise<AngleDetection | null>) & {
  reset: () => void;
};

/**
 * Pose detection that works whatever way up the athlete is (upside down in a
 * flip turn or handstand, horizontal while swimming, mid-somersault) and
 * however small they are in the frame (a swimmer across the pool).
 *
 * - Rotation: the pose model only reliably finds upright people, so the frame
 *   is rotated on a canvas until the body is upright, detected there, and the
 *   landmarks are rotated back. The rotation follows the torso frame to frame.
 * - Zoom: the model shrinks the whole frame to 256px, where a distant swimmer
 *   is a few pixels tall. Once found, the body is followed with a zoomed crop
 *   around its last position; while lost, zoomed tiles of the frame are
 *   searched a few per frame until it reappears.
 *
 * Stateful: use one detector per pass through a clip, or call `reset()`.
 */
export function createAngleDetector(): AngleDetector {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let track: { crop: Crop; angle: number; rawAngle: number; spin: number; img: LM[]; lost: number } | null = null;
  let tileCursor = 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const detectAt = (landmarker: any, src: Src, w: number, h: number, angle: number, crop: Crop): AngleDetection | null => {
    if (!ctx || !w || !h) return null;
    const S = Math.max(64, Math.ceil(Math.min(crop.size, crop.size >= Math.hypot(w, h) - 1 ? ROT_MAX : CROP_PX)));
    if (canvas.width !== S) {
      canvas.width = S;
      canvas.height = S;
    }
    const zoom = S / crop.size;
    const th = (angle * Math.PI) / 180;
    // canvas = S/2 + R(th) · zoom · (source − crop centre)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, S, S);
    ctx.translate(S / 2, S / 2);
    ctx.rotate(th);
    ctx.scale(zoom, zoom);
    ctx.translate(-crop.cx, -crop.cy);
    ctx.drawImage(src, 0, 0, w, h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const res = landmarker.detect(canvas);
    const rImg = res.landmarks?.[0] as LM[] | undefined;
    const rWorld = res.worldLandmarks?.[0] as LM[] | undefined;
    if (!rImg || !rWorld) return null;
    const c = Math.cos(-th);
    const s = Math.sin(-th);
    const img = rImg.map((l) => {
      const qx = (l.x * S - S / 2) / zoom;
      const qy = (l.y * S - S / 2) / zoom;
      return {
        x: (c * qx - s * qy + crop.cx) / w,
        y: (s * qx + c * qy + crop.cy) / h,
        z: (l.z * S) / (zoom * w),
        visibility: l.visibility,
      };
    });
    const world = rWorld.map((l) => ({ x: c * l.x - s * l.y, y: s * l.x + c * l.y, z: l.z, visibility: l.visibility }));
    return { img, world, angle: norm360(angle), score: scoreOf(rImg), crop };
  };

  /** Square crop around a detected body, with room for it to move. */
  const cropAround = (img: LM[], w: number, h: number, grow = 1): Crop => {
    const idx = [0, ...CORE_LM];
    const xs = idx.map((i) => img[i].x * w);
    const ys = idx.map((i) => img[i].y * h);
    const bw = Math.max(...xs) - Math.min(...xs);
    const bh = Math.max(...ys) - Math.min(...ys);
    const size = Math.min(Math.hypot(w, h), Math.max(0.18 * Math.min(w, h), Math.max(bw, bh) * 2.2 * grow));
    return { cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, size };
  };

  /** Overlapping zoomed tiles covering the frame, for finding a small, lost body. */
  const tileGrid = (w: number, h: number, size: number): Crop[] => {
    const step = size * 0.7;
    const nx = Math.max(1, Math.ceil((w - size) / step) + 1);
    const ny = Math.max(1, Math.ceil((h - size) / step) + 1);
    const out: Crop[] = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        out.push({
          cx: nx === 1 ? w / 2 : size / 2 + ((w - size) * i) / (nx - 1),
          cy: ny === 1 ? h / 2 : size / 2 + ((h - size) * j) / (ny - 1),
          size,
        });
    return out;
  };
  // coarse tiles first, then fine ones for very distant bodies
  const tilesFor = (w: number, h: number): Crop[] => [
    ...tileGrid(w, h, Math.max(0.45 * Math.min(w, h), Math.max(w, h) / 4)),
    ...tileGrid(w, h, 0.25 * Math.min(w, h)),
  ];

  /**
   * How far a candidate is from the previous frame's body, in body lengths
   * (mean core-joint jump). A head-for-feet mix-up puts the shoulders where
   * the hips were, about half a body length or more; real motion between
   * consecutive frames is a small fraction of that.
   */
  const jumpFrom = (prev: LM[], cand: LM[], w: number, h: number) => {
    const P = (l: LM) => [l.x * w, l.y * h];
    const mid = (l: LM[], i: number, j: number) => [((l[i].x + l[j].x) / 2) * w, ((l[i].y + l[j].y) / 2) * h];
    const bodyLen =
      Math.hypot(mid(prev, 11, 12)[0] - mid(prev, 23, 24)[0], mid(prev, 11, 12)[1] - mid(prev, 23, 24)[1]) +
      Math.hypot(mid(prev, 23, 24)[0] - mid(prev, 27, 28)[0], mid(prev, 23, 24)[1] - mid(prev, 27, 28)[1]);
    if (bodyLen < 1) return 0;
    let d = 0;
    for (const i of CORE_LM) {
      const [ax, ay] = P(prev[i]);
      const [bx, by] = P(cand[i]);
      d += Math.hypot(ax - bx, ay - by);
    }
    return d / CORE_LM.length / bodyLen;
  };
  /** Signed shortest turn from a to b, degrees. */
  const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

  const detect = async function detect(src: Src, hint: number | null = null, opts: { sweep?: boolean; consecutive?: boolean } = {}): Promise<AngleDetection | null> {
    const landmarker = await getLandmarker("IMAGE");
    const w = src instanceof HTMLVideoElement ? src.videoWidth : src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const h = src instanceof HTMLVideoElement ? src.videoHeight : src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    if (!w || !h) return null;
    const full: Crop = { cx: w / 2, cy: h / 2, size: Math.hypot(w, h) };

    // Continuity with the previous frame (only for consecutive video frames,
    // seen recently). A flip turn rotates the body ~20° a frame, so the
    // rotation is predicted from its recent speed rather than repeated.
    const recent = opts.consecutive && track && track.lost <= MAX_GUESS_GAP ? track : null;
    const predicted = recent ? norm360(recent.rawAngle + recent.spin * (recent.lost + 1)) : null;
    const base = predicted ?? hint ?? track?.angle ?? null;
    // jump allowed grows with the frames missed since the last sighting
    const maxJump = recent ? CONTINUITY_JUMP * (1 + 0.5 * recent.lost) : Infinity;
    const jumpOf = (d: AngleDetection) => (recent ? jumpFrom(recent.img, d.img, w, h) : 0);
    // visibility, minus a penalty for jumping away from the previous frame
    const rank = (d: AngleDetection) => d.score - (recent ? Math.min(1.5, jumpOf(d)) : 0);
    const consistent = (d: AngleDetection) => jumpOf(d) <= maxJump;

    let best: AngleDetection | null = null;
    const good = () => !!best && best.score >= ACCEPT_SCORE && consistent(best);
    const consider = (d: AngleDetection | null) => {
      if (d && (!best || rank(d) > rank(best))) best = d;
    };

    const search = (crop: Crop, angles: number[]) => {
      const tried: number[] = [];
      for (const a0 of angles) {
        if (good()) return;
        const a = norm360(a0);
        if (tried.some((t) => angDist(t, a) < 20)) continue;
        tried.push(a);
        consider(detectAt(landmarker, src, w, h, a, crop));
      }
    };
    const around = (a: number | null) => (a === null ? [0, 180, 90, 270] : [a, a + 180, a + 90, a - 90]);

    // 1. follow the body with a zoomed crop around where it was last seen
    if (track && track.lost <= TRACK_FRAMES) {
      const grow = 1 + 0.08 * track.lost;
      const crop = { ...track.crop, size: Math.min(full.size, track.crop.size * grow) };
      search(crop, around(base));
    }
    // 2. the whole frame
    if (!good()) search(full, [...(base !== null ? [base] : []), 0, 180, 90, 270]);
    // 3. lost: sweep zoomed tiles, a few per call (or all of them when
    //    `sweep`), flipping orientation each sweep
    if (!best) {
      const tiles = tilesFor(w, h);
      const budget = opts.sweep ? tiles.length : TILES_PER_CALL;
      for (let n = 0; n < budget && !best; n++, tileCursor++) {
        const sweep = Math.floor(tileCursor / tiles.length);
        const a = (base ?? 0) + (sweep % 2) * 180;
        search(tiles[tileCursor % tiles.length], [a]);
      }
    }

    let found = best as AngleDetection | null;
    // Nothing matches the previous frame: most often the model has fitted the
    // body head-for-feet in the tuck. Better to leave the frame out (it gets
    // filled in from its neighbours) than follow a mix-up into the next ones.
    if (found && !consistent(found)) found = null;
    if (!found) {
      if (track) track.lost++;
      return null;
    }
    // 4. re-detect zoomed on the body and turned upright: the landmark model
    //    is most accurate on a large, upright body, so that version wins
    //    unless it is clearly less certain or jumps further from the last frame.
    const up = norm360(Math.round(uprightAngle(found.img, w, h) / 15) * 15);
    const tight = cropAround(found.img, w, h);
    if (angDist(up, found.angle) >= 25 || tight.size < found.crop.size * 0.6) {
      const d = detectAt(landmarker, src, w, h, up, tight);
      if (d && consistent(d) && rank(d) >= rank(found) - 0.05) found = d;
    }
    const rawAngle = uprightAngle(found.img, w, h);
    const spin = recent ? Math.max(-60, Math.min(60, turn(recent.rawAngle, rawAngle) / (recent.lost + 1))) : 0;
    const angle = norm360(Math.round(rawAngle / 15) * 15);
    track = { crop: cropAround(found.img, w, h), angle, rawAngle, spin: recent ? spin * 0.7 + recent.spin * 0.3 : 0, img: found.img, lost: 0 };
    return { ...found, angle };
  } as AngleDetector;
  detect.reset = () => {
    track = null;
    tileCursor = 0;
  };
  return detect;
}

export function seek(video: HTMLVideoElement, t: number) {
  return new Promise<void>((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = t;
  });
}

export function loadVideo(src: string) {
  return new Promise<HTMLVideoElement>((resolve, reject) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.crossOrigin = "anonymous";
    v.onloadeddata = () => resolve(v);
    v.onerror = () => reject(new FootageError("This video format can't be read by your browser. Try MP4 (H.264) or WebM."));
    v.src = src;
  });
}

/** 2D positions of our 14 joints in the image (normalised), same order as JOINTS. */
export function toScreen(img: LM[]): number[] {
  const out: number[] = new Array(28).fill(0);
  for (const [ours, theirs] of Object.entries(MP)) {
    out[+ours * 2] = img[theirs].x;
    out[+ours * 2 + 1] = img[theirs].y;
  }
  const hx = (img[7].x + img[8].x) / 2;
  const hy = (img[7].y + img[8].y) / 2;
  const sx = (img[11].x + img[12].x) / 2;
  const sy = (img[11].y + img[12].y) / 2;
  out[0] = hx;
  out[1] = hy;
  out[2] = sx + (hx - sx) * 0.25;
  out[3] = sy + (hy - sy) * 0.25;
  return out.map((v) => Math.round(v * 10000) / 10000);
}

function toPose(world: LM[], img: LM[]): { pose: Pose; vis: number[] } {
  const vis: number[] = new Array(JOINT_COUNT).fill(0);
  const pose: Pose = new Array(JOINT_COUNT);
  const conv = (l: LM): Vec3 => [CENTER_X + l.x * DU_PER_M, l.y * DU_PER_M, -l.z * DU_PER_M];
  for (const [ours, theirs] of Object.entries(MP)) {
    pose[+ours] = conv(world[theirs]);
    vis[+ours] = img[theirs].visibility ?? 0;
  }
  const earMid: Vec3 = conv({
    x: (world[7].x + world[8].x) / 2,
    y: (world[7].y + world[8].y) / 2,
    z: (world[7].z + world[8].z) / 2,
  });
  const shMid: Vec3 = [(pose[2][0] + pose[3][0]) / 2, (pose[2][1] + pose[3][1]) / 2, (pose[2][2] + pose[3][2]) / 2];
  pose[0] = earMid;
  pose[1] = [shMid[0] + (earMid[0] - shMid[0]) * 0.25, shMid[1] + (earMid[1] - shMid[1]) * 0.25, shMid[2] + (earMid[2] - shMid[2]) * 0.25];
  vis[0] = ((img[0].visibility ?? 0) + (img[7].visibility ?? 0) + (img[8].visibility ?? 0)) / 3;
  vis[1] = (vis[2] + vis[3]) / 2;
  return { pose, vis };
}

function smooth(poses: Pose[]): Pose[] {
  const w = [1, 2, 3, 2, 1];
  return poses.map((_, i) =>
    poses[i].map((_, j) => {
      const acc: Vec3 = [0, 0, 0];
      let ws = 0;
      for (let k = -2; k <= 2; k++) {
        const p = poses[i + k];
        if (!p) continue;
        const wk = w[k + 2];
        acc[0] += p[j][0] * wk;
        acc[1] += p[j][1] * wk;
        acc[2] += p[j][2] * wk;
        ws += wk;
      }
      return [acc[0] / ws, acc[1] / ws, acc[2] / ws] as Vec3;
    }),
  );
}

function ranges(flags: boolean[]): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  flags.forEach((f, i) => {
    if (f && start < 0) start = i;
    if (!f && start >= 0) {
      out.push([start, i - 1]);
      start = -1;
    }
  });
  if (start >= 0) out.push([start, flags.length - 1]);
  return out.filter(([a, b]) => b - a >= 2);
}

export async function extractMotion(
  src: string,
  opts: {
    start: number;
    end: number;
    hand: "r" | "l";
    implement?: "racquet" | "club" | "bat";
    onProgress?: (p: number, stage: string) => void;
    /** Called for every analysed frame (for live previews). */
    onFrame?: (i: number, count: number, screen: number[] | null, video: HTMLVideoElement) => void;
    signal?: AbortSignal;
  },
): Promise<ExtractResult> {
  const { start, end } = opts;
  if (end - start < 0.5) throw new FootageError("The clip is shorter than half a second. Include the whole movement.");
  if (end - start > MAX_CLIP_SECONDS + 0.01)
    throw new FootageError(`Trim the clip to ${MAX_CLIP_SECONDS} seconds or less — one repetition works best.`);

  opts.onProgress?.(0, "Loading pose model");
  const detect = createAngleDetector();
  await getLandmarker("IMAGE");
  const video = await loadVideo(src);
  const issues: string[] = [];
  if (Math.min(video.videoWidth, video.videoHeight) < 360)
    issues.push("The video resolution is low, so joint positions are less precise.");

  // Quick pre-scan (2 per second): bail out early when no body can be found
  // at any angle. Also seeds the rotation for the first frame.
  let hint: number | null = null;
  {
    let hits = 0;
    let n = 0;
    for (let t = start; t <= end; t += 0.5, n++) {
      if (opts.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      await seek(video, t);
      // full zoomed sweep until the body is first found (capped: it's slow)
      const d: AngleDetection | null = await detect(video, hint, { sweep: hits === 0 && n < 6 });
      if (d) {
        hits++;
        if (hint === null) hint = d.angle;
      }
      opts.onProgress?.(0, "Looking for you in the video");
    }
    if (hits / Math.max(1, n) < 0.15)
      throw new FootageError(
        hits === 0
          ? "The body tracker couldn't find a person in this video (common with murky underwater footage or when the swimmer is very small in frame)."
          : "The body tracker could only find you in a few moments of this video.",
      );
  }

  detect.reset();
  const count = Math.max(2, Math.round((end - start) * SAMPLE_FPS) + 1);
  const raw: ({ pose: Pose; vis: number[]; height: number; screen: number[]; hip: [number, number]; ppm: number } | null)[] = [];
  for (let i = 0; i < count; i++) {
    if (opts.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    const t = Math.min(end, start + i / SAMPLE_FPS);
    await seek(video, t);
    // sweep the whole frame on the first frame so tracking starts right away
    const d: AngleDetection | null = await detect(video, hint, { sweep: i === 0, consecutive: true });
    if (d) {
      hint = d.angle;
      const xs = d.img.map((l) => l.x);
      const ys = d.img.map((l) => l.y);
      // body size in frame, whatever its orientation
      const size = Math.max(Math.max(...ys) - Math.min(...ys), Math.max(...xs) - Math.min(...xs));
      raw.push({ ...toPose(d.world, d.img), height: size, screen: toScreen(d.img), ...placement(d.world, d.img, video.videoWidth, video.videoHeight) });
    } else raw.push(null);
    opts.onFrame?.(i, count, raw[raw.length - 1]?.screen ?? null, video);
    opts.onProgress?.((i + 1) / count, "Detecting body landmarks");
  }

  const found = raw.filter(Boolean).length;
  // A body that's out of sight for part of the clip (under water, behind a
  // lane rope) is fine: angles come from the frames where it was seen.
  if (found / count < 0.2)
    throw new FootageError(
      found === 0
        ? "We couldn't find a person in this video. Make sure your whole body is visible and well lit."
        : "We could only find you in a few frames. Keep your whole body in view for the entire movement.",
    );

  // Put the body where it is in the frame. The 3D landmarks are always centred
  // on the hips, so on their own the athlete never travels or leaves the
  // ground. The hip path in the image, converted to metres with one clip-wide
  // scale, restores the travel along the pool, the run-up, the jump height.
  // (Assumes a camera that doesn't pan; depth travel isn't recovered.)
  {
    const seen = raw.filter((r): r is NonNullable<typeof r> => !!r);
    const ppms = seen.map((r) => r.ppm).filter((v) => v > 0).sort((a, b) => a - b);
    const ppm = ppms[Math.floor(ppms.length / 2)] || 0;
    if (ppm > 0) {
      const mx = seen.reduce((s, r) => s + r.hip[0], 0) / seen.length;
      for (const r of seen) {
        const dx = ((r.hip[0] - mx) / ppm) * DU_PER_M;
        const dy = (r.hip[1] / ppm) * DU_PER_M;
        for (const v of r.pose) {
          v[0] += dx;
          v[1] += dy;
        }
      }
    }
    // One floor for the whole clip: the lowest point the body reaches (robust
    // to a few bad frames) rests at foot height, so jumps stay in the air.
    const lows = seen.map((r) => Math.max(...r.pose.map((v) => v[1]))).sort((a, b) => a - b);
    const floor = lows[Math.min(lows.length - 1, Math.floor(lows.length * 0.95))];
    for (const r of seen) for (const v of r.pose) v[1] += FOOT_Y - floor;
  }

  // fill gaps by interpolation
  opts.onProgress?.(1, "Reconstructing movement");
  const idxs = raw.map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
  const poses: Pose[] = [];
  const jointConf: number[][] = [];
  const screens: number[][] = [];
  for (let i = 0; i < count; i++) {
    const r = raw[i];
    if (r) {
      poses.push(r.pose);
      jointConf.push(r.vis);
      screens.push(r.screen);
      continue;
    }
    const prev = [...idxs].reverse().find((k) => k < i);
    const next = idxs.find((k) => k > i);
    const a = raw[prev ?? next!]!;
    const b = raw[next ?? prev!]!;
    const k = prev !== undefined && next !== undefined ? (i - prev) / (next - prev) : 0;
    poses.push(a.pose.map((v, j) => [v[0] + (b.pose[j][0] - v[0]) * k, v[1] + (b.pose[j][1] - v[1]) * k, v[2] + (b.pose[j][2] - v[2]) * k]));
    // short gaps are a fair guess; long ones (or before the first / after the
    // last sighting) are not, and get no confidence so nothing is measured there
    const gap = prev !== undefined && next !== undefined ? next - prev - 1 : Infinity;
    jointConf.push(new Array(JOINT_COUNT).fill(gap <= MAX_GUESS_GAP ? 0.15 : 0));
    screens.push(a.screen.map((v, j) => Math.round((v + (b.screen[j] - v) * k) * 10000) / 10000));
  }
  const smoothed = smooth(poses);
  const conf = jointConf.map((jc) => jc.reduce((s, c) => s + c, 0) / jc.length);

  // footage checks
  const heights = raw.filter(Boolean).map((r) => r!.height).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)];
  if (medianH < 0.3) issues.push("You're small in the frame. Moving the camera closer gives a more accurate reconstruction.");
  const missing = count - found;
  if (missing > 0)
    issues.push(
      missing / count > 0.3
        ? `You were out of sight (e.g. under water) in ${missing} of ${count} frames. Angles are only measured where you were seen.`
        : `You weren't detected in ${missing} of ${count} frames; those frames are interpolated.`,
    );
  const lowRanges = ranges(conf.map((c) => c < LOW_CONF));
  for (const [a, b] of lowRanges.slice(0, 3)) {
    let worst = PARTS[0];
    let worstV = Infinity;
    for (const p of PARTS) {
      let s = 0;
      for (let i = a; i <= b; i++) for (const j of p.joints) s += jointConf[i][j];
      const v = s / ((b - a + 1) * p.joints.length);
      if (v < worstV) {
        worstV = v;
        worst = p;
      }
    }
    issues.push(`Frames ${a + 1}–${b + 1}: your ${worst.name} is hidden or leaves the camera frame, so those positions are estimated.`);
  }
  // part-level: legs often cut off
  const ankleVis = jointConf.reduce((s, jc) => s + (jc[12] + jc[13]) / 2, 0) / count;
  if (ankleVis < 0.5) issues.push("Your feet are often out of frame, so leg positions are estimated. Include your whole body in the shot.");

  const motion: Motion = {
    fps: SAMPLE_FPS,
    frames: smoothed.map(poseToFrame),
    conf: conf.map((c) => Math.round(c * 100) / 100),
    jointConf: jointConf.map((jc) => jc.map((c) => Math.round(c * 100) / 100)),
    phases: [{ name: "Start", t: 0 }],
    source: "estimated",
    hand: opts.hand,
    implement: opts.implement,
    screen: screens,
    aspect: (video.videoWidth || 16) / (video.videoHeight || 9),
  };
  // Tracking quality, independent of camera angle and body orientation: for
  // each left/right pair use the side facing the camera (filmed side-on, as
  // swim turns, dives and vaults are, the far limbs are hidden nearly all the
  // time). The head is left out: it's often under water or tucked. Measures on
  // hidden limbs still carry their own low confidence.
  const PAIRS: [number, number][] = [[2, 3], [4, 5], [6, 7], [8, 9], [10, 11], [12, 13]];
  // Judged on the frames where the body was found; coverage is gated above.
  const seen = raw.flatMap((r) => (r ? [PAIRS.reduce((s, [a, b]) => s + Math.max(r.vis[a], r.vis[b]), 0) / PAIRS.length] : []));
  const seenMean = seen.reduce((s, c) => s + c, 0) / (seen.length || 1);
  return { motion, confidence: Math.round(seenMean * 100) / 100, issues };
}
