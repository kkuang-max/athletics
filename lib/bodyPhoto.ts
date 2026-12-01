"use client";

import { getLandmarker, tick } from "./pose";
import type { Segments } from "./skeleton";

type LM = { x: number; y: number; z: number };
const d = (a: LM, b: LM) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const mid = (a: LM, b: LM): LM => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

/**
 * Estimate limb lengths from a full-body photo, scaled to the athlete's
 * stated height. MediaPipe's 3D landmarks give proportions; height sets scale.
 * The photo is processed on this device and not stored.
 */
export async function estimateSegments(file: File, heightCm: number): Promise<Segments> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const lm = await getLandmarker();
    const res = lm.detectForVideo(img, tick(1000));
    const w = res.worldLandmarks?.[0] as LM[] | undefined;
    if (!w) throw new Error("We couldn't find a person in that photo. Use a full-body photo, standing, facing the camera.");
    const avg = (a: number, b: number) => (a + b) / 2;
    const upper = avg(d(w[11], w[13]), d(w[12], w[14]));
    const fore = avg(d(w[13], w[15]), d(w[14], w[16]));
    const thigh = avg(d(w[23], w[25]), d(w[24], w[26]));
    const shin = avg(d(w[25], w[27]), d(w[26], w[28]));
    const shoulderW = d(w[11], w[12]);
    const trunk = d(mid(w[11], w[12]), mid(w[23], w[24]));
    const neckHead = d(mid(w[11], w[12]), mid(w[7], w[8]));
    // ankle → ear covers roughly 89% of standing height
    const est = shin + thigh + trunk + neckHead;
    const k = (heightCm * 0.89) / est;
    const hand = 0.108 * heightCm;
    const r = (v: number) => Math.round(v);
    return { upperArm: r(upper * k), forearm: r(fore * k), thigh: r(thigh * k), shin: r(shin * k), armSpan: r(shoulderW * k + 2 * (upper * k + fore * k + hand)) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
