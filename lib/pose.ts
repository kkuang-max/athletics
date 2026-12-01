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
const SAMPLE_FPS = 30;
export const MAX_CLIP_SECONDS = 20;
const LOW_CONF = 0.6;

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
let landmarkerPromise: Promise<any> | null = null;
export async function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
      const opts = (delegate: "GPU" | "CPU") => ({
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: "VIDEO" as const,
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
    landmarkerPromise.catch(() => {
      landmarkerPromise = null;
    });
  }
  return landmarkerPromise;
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
  // stand on the floor: lowest ankle at foot height
  const low = Math.max(pose[12][1], pose[13][1]);
  const dy = FOOT_Y - low;
  for (const v of pose) v[1] += dy;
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
  const landmarker = await getLandmarker();
  const video = await loadVideo(src);
  const issues: string[] = [];
  if (Math.min(video.videoWidth, video.videoHeight) < 360)
    issues.push("The video resolution is low, so joint positions are less precise.");

  // Quick pre-scan (2 per second): bail out early when no body can be tracked,
  // e.g. underwater or horizontal swimming footage.
  {
    let hits = 0;
    let n = 0;
    for (let t = start; t <= end; t += 0.5, n++) {
      if (opts.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      await seek(video, t);
      if (landmarker.detectForVideo(video, tick(500)).landmarks?.[0]) hits++;
      opts.onProgress?.(0, "Looking for you in the video");
    }
    if (hits / Math.max(1, n) < 0.3)
      throw new FootageError(
        hits === 0
          ? "The body tracker couldn't find a person in this video (common with underwater or side-lying swimming footage)."
          : "The body tracker could only find you in a few moments of this video.",
      );
  }

  const count = Math.max(2, Math.round((end - start) * SAMPLE_FPS) + 1);
  const raw: ({ pose: Pose; vis: number[]; height: number; screen: number[] } | null)[] = [];
  for (let i = 0; i < count; i++) {
    if (opts.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    const t = Math.min(end, start + i / SAMPLE_FPS);
    await seek(video, t);
    const res = landmarker.detectForVideo(video, tick(34));
    if (res.worldLandmarks?.[0] && res.landmarks?.[0]) {
      const img = res.landmarks[0] as LM[];
      const ys = img.map((l) => l.y);
      raw.push({ ...toPose(res.worldLandmarks[0] as LM[], img), height: Math.max(...ys) - Math.min(...ys), screen: toScreen(img) });
    } else raw.push(null);
    opts.onFrame?.(i, count, raw[raw.length - 1]?.screen ?? null, video);
    opts.onProgress?.((i + 1) / count, "Detecting body landmarks");
  }

  const found = raw.filter(Boolean).length;
  if (found / count < 0.5)
    throw new FootageError(
      found === 0
        ? "We couldn't find a person in this video. Make sure your whole body is visible and well lit."
        : "We could only find you in a few frames. Keep your whole body in view for the entire movement.",
    );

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
    jointConf.push(new Array(JOINT_COUNT).fill(0.15));
    screens.push(a.screen.map((v, j) => Math.round((v + (b.screen[j] - v) * k) * 10000) / 10000));
  }
  const smoothed = smooth(poses);
  const conf = jointConf.map((jc) => jc.reduce((s, c) => s + c, 0) / jc.length);

  // footage checks
  const heights = raw.filter(Boolean).map((r) => r!.height).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)];
  if (medianH < 0.3) issues.push("You're small in the frame. Moving the camera closer gives a more accurate reconstruction.");
  const missing = count - found;
  if (missing > 0) issues.push(`You weren't detected in ${missing} of ${count} frames; those frames are interpolated.`);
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
  const mean = conf.reduce((s, c) => s + c, 0) / count;
  const worstMean = jointConf.reduce((s, jc) => s + Math.min(...jc), 0) / count;
  return { motion, confidence: Math.round(((mean + worstMean) / 2) * 100) / 100, issues };
}
