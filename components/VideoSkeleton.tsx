"use client";

import { useEffect, useRef, useState } from "react";
import { LIMBS, J, type JointName } from "@/lib/skeleton";
import { getVideo } from "@/lib/videoStore";

/** Object URL for a video kept in IndexedDB (null while loading or when not kept). */
export function useStoredVideo(key: string | null | undefined) {
  const [state, setState] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    let url: string | null = null;
    let cancelled = false;
    getVideo(key).then((b) => {
      if (cancelled) return;
      url = b ? URL.createObjectURL(b) : null;
      setState({ key, url });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);
  if (!key) return { url: null, loading: false };
  return state?.key === key ? { url: state.url, loading: false } : { url: null, loading: true };
}

const SEGS: [JointName, JointName][] = [...LIMBS, ["neck", "rSh"], ["neck", "lSh"], ["rHip", "lHip"]];

/** Skeleton drawn over a video frame; `screen` is one frame of normalised joint positions. */
export function SkeletonOverlay({
  screen,
  aspect,
  highlight,
  fit = "cover",
  color = "#FF7A2F",
}: {
  screen: number[] | null | undefined;
  aspect: number;
  highlight?: JointName | null;
  fit?: "cover" | "contain";
  color?: string;
}) {
  if (!screen) return null;
  const W = aspect * 100;
  const p = (j: JointName) => ({ x: screen[J[j] * 2] * W, y: screen[J[j] * 2 + 1] * 100 });
  const pelvis = { x: (p("rHip").x + p("lHip").x) / 2, y: (p("rHip").y + p("lHip").y) / 2 };
  const neck = p("neck");
  const head = p("head");
  const hl = highlight ? p(highlight) : null;
  return (
    <svg
      viewBox={`0 0 ${W} 100`}
      preserveAspectRatio={fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      aria-hidden="true"
    >
      {SEGS.map(([a, b]) => {
        const A = p(a);
        const B = p(b);
        return <line key={a + b} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={color} strokeWidth={5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />;
      })}
      <line x1={neck.x} y1={neck.y} x2={pelvis.x} y2={pelvis.y} stroke={color} strokeWidth={5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      <circle cx={head.x} cy={head.y} r={3.4} fill="none" stroke={color} strokeWidth={5} vectorEffect="non-scaling-stroke" />
      {(["rSh", "lSh", "rEl", "lEl", "rWr", "lWr", "rHip", "lHip", "rKnee", "lKnee", "rAnk", "lAnk", "neck"] as JointName[]).map((j) => {
        const q = p(j);
        return <circle key={j} cx={q.x} cy={q.y} r={1.3} fill="#1C2A3A" stroke={color} strokeWidth={3} vectorEffect="non-scaling-stroke" />;
      })}
      {hl && <path d={`M ${hl.x - 3.5} ${hl.y + 2} A 4.5 4.5 0 0 0 ${hl.x + 3.5} ${hl.y + 2}`} fill="none" stroke="#FFD60A" strokeWidth={4} vectorEffect="non-scaling-stroke" strokeLinecap="round" />}
    </svg>
  );
}

/**
 * The athlete's own clip with the tracked skeleton on top. Time is owned by
 * the parent (`t`, seconds from the analysed start); the video follows it.
 */
export function VideoSkeleton({
  url,
  start,
  t,
  playing,
  speed,
  screen,
  fps,
  aspect,
  highlight,
  height = 500,
  children,
  showSkeleton = true,
}: {
  url: string | null;
  start: number;
  t: number;
  playing: boolean;
  speed: number;
  screen?: number[][];
  fps: number;
  aspect: number;
  highlight?: JointName | null;
  height?: number | string;
  children?: React.ReactNode;
  showSkeleton?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.playbackRate = speed;
    const target = start + t;
    if (playing) {
      if (Math.abs(v.currentTime - target) > 0.2) v.currentTime = target;
      if (v.paused) void v.play().catch(() => {});
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - target) > 0.01) v.currentTime = target;
    }
  }, [t, playing, speed, start]);
  const fi = screen ? Math.max(0, Math.min(screen.length - 1, Math.round(t * fps))) : 0;
  return (
    <div className="video-panel" style={{ height }}>
      {url ? (
        <video ref={ref} src={url} muted playsInline preload="auto" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      ) : null}
      {showSkeleton && <SkeletonOverlay screen={screen?.[fi]} aspect={aspect} highlight={highlight} />}
      {children}
    </div>
  );
}
