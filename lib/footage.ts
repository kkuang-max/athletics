"use client";

import { FootageError, createAngleDetector, type AngleDetection, loadVideo, seek, toScreen } from "./pose";

export type CheckItem = { id: string; ok: boolean | null; title: string; detail: string };

type LM = { x: number; y: number; z: number; visibility?: number };

/** Estimate the frame rate by watching presented frames for ~0.6s. */
async function estimateFps(src: string): Promise<number | null> {
  const v = await loadVideo(src);
  type RVFC = (cb: (now: number, meta: { mediaTime: number }) => void) => number;
  const rvfc = (v as unknown as { requestVideoFrameCallback?: RVFC }).requestVideoFrameCallback?.bind(v);
  if (!rvfc) return null;
  const times: number[] = [];
  return new Promise((resolve) => {
    const done = () => {
      v.pause();
      if (times.length < 4) return resolve(null);
      const diffs = times.slice(1).map((t, i) => t - times[i]).filter((d) => d > 0.001);
      diffs.sort((a, b) => a - b);
      const med = diffs[Math.floor(diffs.length / 2)];
      resolve(med ? Math.round(1 / med) : null);
    };
    const cb = (_: number, meta: { mediaTime: number }) => {
      times.push(meta.mediaTime);
      if (times.length < 20) rvfc(cb);
      else done();
    };
    rvfc(cb);
    v.play().catch(() => resolve(null));
    setTimeout(done, 1500);
  });
}

const fmt = (t: number) => `0:${t.toFixed(1).padStart(4, "0")}`;

/**
 * Check a clip before analysis: is the whole body visible, is the camera
 * angle right for this movement, is the frame rate enough, and do any limbs
 * leave the frame? Problems are reported, not hidden.
 */
export async function checkFootage(src: string, start: number, end: number, cameraHint: string, hand: "r" | "l"): Promise<CheckItem[]> {
  const items: CheckItem[] = [];
  const detect = createAngleDetector();
  const video = await loadVideo(src);
  let hint: number | null = null;
  const step = Math.max(0.2, (end - start) / 24);
  type S = { t: number; img: LM[] | null };
  const samples: S[] = [];
  for (let t = start; t <= end + 1e-6; t += step) {
    await seek(video, t);
    const d: AngleDetection | null = await detect(video, hint);
    if (d) hint = d.angle;
    samples.push({ t, img: d?.img ?? null });
  }
  const found = samples.filter((s) => s.img);
  const vis = (s: S, idx: number[]) => idx.every((i) => (s.img![i].visibility ?? 0) > 0.5 && s.img![i].y < 1 && s.img![i].y > 0);
  if (found.length < samples.length * 0.3) {
    items.push({
      id: "body",
      ok: false,
      title: "Body not detected",
      detail: "The tracker couldn't find a person in most of the clip (common underwater). The AI coach will review your frames instead, without measured angles.",
    });
  } else {
    const whole = found.filter((s) => vis(s, [0, 27, 28]));
    const firstWhole = whole[0]?.t;
    items.push(
      whole.length >= found.length * 0.8
        ? { id: "body", ok: true, title: "Whole body in frame", detail: `Head to feet visible from ${fmt(Math.max(0, (firstWhole ?? start) - start))}` }
        : { id: "body", ok: false, title: "Body partly out of frame", detail: "Head or feet are cut off for part of the clip; leg or head angles there will be estimated." },
    );
    // camera angle: shoulder width relative to torso length in the image
    const ratios = found.map((s) => {
      const sc = toScreen(s.img!);
      const sw = Math.hypot(sc[4] - sc[6], sc[5] - sc[7]);
      const tl = Math.hypot((sc[4] + sc[6]) / 2 - (sc[16] + sc[18]) / 2, (sc[5] + sc[7]) / 2 - (sc[17] + sc[19]) / 2) || 1;
      return sw / tl;
    });
    ratios.sort((a, b) => a - b);
    const r = ratios[Math.floor(ratios.length / 2)];
    const view = r < 0.35 ? "Side-on" : r > 0.6 ? "Front-on or behind" : "Angled (about 45°)";
    const wantSide = /side/i.test(cameraHint);
    const wantFront = /front|behind|face/i.test(cameraHint);
    const match = (wantSide && view === "Side-on") || (wantFront && view !== "Side-on") || (!wantSide && !wantFront);
    items.push({
      id: "angle",
      ok: match ? true : null,
      title: `${view} camera angle`,
      detail: match ? `Matches what this movement needs (${cameraHint.toLowerCase()})` : `This movement is best filmed ${cameraHint.toLowerCase()}; some angles will be less accurate`,
    });
    // limbs leaving the frame
    const arms = [
      { name: "Hitting arm", idx: hand === "r" ? [12, 14, 16] : [11, 13, 15] },
      { name: hand === "r" ? "Left arm" : "Right arm", idx: hand === "r" ? [11, 13, 15] : [12, 14, 16] },
    ];
    for (const a of arms) {
      const out = found.filter((s) => !vis(s, a.idx));
      if (out.length >= 2) {
        const t0 = out[0].t - start;
        const t1 = out[out.length - 1].t - start;
        items.push({ id: `limb-${a.name}`, ok: null, title: `${a.name} leaves the frame`, detail: `${fmt(t0)}–${fmt(t1)} · those frames will be estimated and marked` });
      }
    }
  }
  const fps = await estimateFps(src).catch(() => null);
  items.splice(2, 0, {
    id: "fps",
    ok: fps === null ? null : fps >= 50 ? true : fps >= 24 ? null : false,
    title: "Frame rate",
    detail:
      fps === null
        ? "Couldn't read the frame rate in this browser"
        : fps >= 50
          ? `${fps} fps · enough to separate fast stages`
          : `${fps} fps · fast stages (like contact) may fall between frames; 60 fps works best`,
  });
  return items;
}

export { FootageError };
