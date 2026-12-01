"use client";

import { useRef } from "react";
import type { Phase } from "@/lib/motion";

type Props = {
  duration: number;
  t: number;
  fps: number;
  onSeek: (t: number) => void;
  /** Low-confidence spans in seconds. */
  uncertain?: [number, number][];
  phases?: Phase[];
  fill?: "ink" | "orange" | "blue";
  thumb?: boolean;
  height?: number;
  label: string;
  phaseName?: string;
  loop?: [number, number] | null;
};

export function Timeline({
  duration,
  t,
  fps,
  onSeek,
  uncertain = [],
  phases = [],
  fill = "ink",
  thumb = true,
  height = 8,
  label,
  phaseName,
  loop,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const pct = (x: number) => `${(Math.max(0, Math.min(duration, x)) / (duration || 1)) * 100}%`;
  const seekFromEvent = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    onSeek(((clientX - r.left) / r.width) * duration);
  };
  const fillBg =
    fill === "orange"
      ? "#FF7A2F"
      : fill === "blue"
        ? "repeating-linear-gradient(90deg, #6EA8FF 0 8px, transparent 8px 12px)"
        : "#140B2B";
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Number(duration.toFixed(2))}
      aria-valuenow={Number(t.toFixed(2))}
      aria-valuetext={`${t.toFixed(2)} seconds${phaseName ? `, ${phaseName} phase` : ""}`}
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        seekFromEvent(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons) seekFromEvent(e.clientX);
      }}
      onKeyDown={(e) => {
        const f = 1 / fps;
        const map: Record<string, number> = {
          ArrowRight: t + f,
          ArrowUp: t + f,
          ArrowLeft: t - f,
          ArrowDown: t - f,
          PageUp: t + 0.25,
          PageDown: t - 0.25,
          Home: 0,
          End: duration,
        };
        if (e.key in map) {
          e.preventDefault();
          onSeek(map[e.key]);
        }
      }}
      style={{
        flex: "1 1 300px",
        position: "relative",
        height,
        borderRadius: height / 2,
        background: "#E6E2EF",
        cursor: "pointer",
        touchAction: "none",
        margin: thumb ? "8px 0" : 0,
      }}
    >
      {/* generous hit area */}
      <span style={{ position: "absolute", left: 0, right: 0, top: -14, bottom: -14 }} />
      {loop && (
        <span
          style={{
            position: "absolute",
            left: pct(loop[0]),
            width: `calc(${pct(loop[1])} - ${pct(loop[0])})`,
            top: -4,
            bottom: -4,
            borderRadius: 6,
            border: "2px solid #6EA8FF",
          }}
          aria-hidden="true"
        />
      )}
      {uncertain.map(([a, b], i) => (
        <span
          key={i}
          aria-hidden="true"
          title="Less certain"
          style={{
            position: "absolute",
            left: pct(a),
            width: `calc(${pct(b)} - ${pct(a)})`,
            top: 0,
            bottom: 0,
            background: "repeating-linear-gradient(90deg, rgba(255,122,47,0.55) 0 3px, transparent 3px 6px)",
          }}
        />
      ))}
      <span
        aria-hidden="true"
        style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: pct(t), borderRadius: height / 2, background: fillBg }}
      />
      {phases.slice(1).map((p) => (
        <span
          key={p.name}
          aria-hidden="true"
          title={p.name}
          style={{ position: "absolute", left: pct(p.t), top: 0, bottom: 0, width: 2, background: "rgba(20,11,43,0.25)" }}
        />
      ))}
      {thumb && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            left: pct(t),
            top: height / 2 - 12,
            width: 24,
            height: 24,
            marginLeft: -12,
            borderRadius: 12,
            background: "#FFD60A",
            border: "3px solid #140B2B",
            boxSizing: "border-box",
          }}
        />
      )}
    </div>
  );
}

export function uncertainSpans(conf: number[], fps: number, threshold = 0.6): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  conf.forEach((c, i) => {
    if (c < threshold && start < 0) start = i;
    if (c >= threshold && start >= 0) {
      out.push([start / fps, (i - 1) / fps]);
      start = -1;
    }
  });
  if (start >= 0) out.push([start / fps, (conf.length - 1) / fps]);
  return out.filter(([a, b]) => b - a > 1 / fps);
}

export function uncertainFrameRanges(conf: number[], threshold = 0.6): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  conf.forEach((c, i) => {
    if (c < threshold && start < 0) start = i;
    if (c >= threshold && start >= 0) {
      out.push([start, i - 1]);
      start = -1;
    }
  });
  if (start >= 0) out.push([start, conf.length - 1]);
  return out.filter(([a, b]) => b - a >= 2);
}
