"use client";

import { useRef } from "react";
import {
  type Camera,
  DEFAULT_CAMERA,
  GROUND_Y,
  CENTER_X,
} from "@/lib/skeleton";
import { Ground } from "./Figure";
import { TiltContext } from "./viewTilt";

/** Quick viewpoints. yaw/pitch in degrees; "Camera" is where the video was filmed from. */
const VIEWS: { label: string; yaw: number; pitch: number }[] = [
  { label: "Camera", yaw: 0, pitch: 0 },
  { label: "Side", yaw: 90, pitch: 0 },
  { label: "Above", yaw: 0, pitch: 90 },
  { label: "Below", yaw: 0, pitch: -90 },
];
const clampPitch = (p: number) => Math.max(-90, Math.min(90, p));

type Props = {
  camera: Camera;
  onCamera: (c: Camera) => void;
  avatarHeight: number; // DU
  height?: number | string;
  ariaLabel: string;
  /** Rendered inside the camera transform (SVG). */
  children: React.ReactNode;
  /** Rendered as HTML overlay on top of the stage. */
  overlay?: React.ReactNode;
  style?: React.CSSProperties;
  ground?: "rings" | "shadow" | "none";
  /** Frame this box instead of the default standing-figure box (e.g. a horizontal swimmer). */
  fit?: Fit;
  /** Show the viewpoint buttons (Camera / Side / Above / Below). */
  views?: boolean;
};

export type Fit = { minX: number; maxX: number; minY: number; maxY: number };

/** A box that contains every frame of a motion, or undefined when the default framing works. */
export function fitFor(
  poses: [number, number, number][][],
  avatarHeight: number,
): Fit | undefined {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of poses)
    for (const v of p) {
      const r = Math.hypot(v[0] - CENTER_X, v[2]); // any yaw
      minX = Math.min(minX, CENTER_X - r);
      maxX = Math.max(maxX, CENTER_X + r);
      minY = Math.min(minY, v[1]);
      maxY = Math.max(maxY, v[1]);
    }
  const top = GROUND_Y - avatarHeight * 1.32;
  if (minX >= -10 && maxX <= 210 && minY >= top && maxY <= GROUND_Y + 10)
    return undefined;
  const pad = 30;
  return {
    minX: minX - pad,
    maxX: maxX + pad,
    minY: minY - pad - 20,
    maxY: Math.max(maxY + pad, GROUND_Y + 18),
  };
}

/**
 * The dark 3D viewport. Drag to rotate, shift-drag (or two fingers) to pan,
 * wheel / pinch to zoom. Arrow keys rotate, +/- zoom, 0 resets when focused.
 */
export function Stage({
  camera,
  onCamera,
  avatarHeight,
  height = 580,
  ariaLabel,
  children,
  overlay,
  style,
  ground = "rings",
  fit,
  views = true,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    cam: Camera;
    pan: boolean;
  } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  const pitch = camera.pitch ?? 0;
  const top0 = fit ? fit.minY : GROUND_Y - avatarHeight * 1.32;
  const vbH0 = fit ? fit.maxY - fit.minY : GROUND_Y + 18 - top0;
  const vbW = fit ? Math.max(240, fit.maxX - fit.minX) : 240;
  const vbX = fit ? (fit.minX + fit.maxX) / 2 - vbW / 2 : 100 - vbW / 2;
  // Tilt about the middle of the framed scene. Tilted, the frame has to hold
  // depth as well as height (limbs and implements reach out in depth too).
  const pivotY = top0 + vbH0 / 2;
  const pr = (pitch * Math.PI) / 180;
  const vbH = pitch
    ? Math.abs(Math.cos(pr)) * vbH0 + Math.abs(Math.sin(pr)) * Math.max(vbW, vbH0)
    : vbH0;
  const top = pitch ? pivotY - vbH / 2 : top0;
  const clampZoom = (z: number) => Math.max(0.6, Math.min(3.5, z));

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        zoom: camera.zoom,
      };
      drag.current = {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        cam: camera,
        pan: true,
      };
    } else {
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        cam: camera,
        pan: e.shiftKey || e.button === 1 || e.button === 2,
      };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = drag.current;
    if (!d) return;
    const rect = ref.current?.getBoundingClientRect();
    const scale = rect ? vbH / rect.height : 1;
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      onCamera({
        ...d.cam,
        zoom: clampZoom((pinch.current.zoom * dist) / pinch.current.d),
        panX: d.cam.panX + ((cx - d.x) * scale) / d.cam.zoom,
        panY: d.cam.panY + ((cy - d.y) * scale) / d.cam.zoom,
      });
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (d.pan)
      onCamera({
        ...d.cam,
        panX: d.cam.panX + (dx * scale) / d.cam.zoom,
        panY: d.cam.panY + (dy * scale) / d.cam.zoom,
      });
    // drag sideways to turn around, up/down to look from above or below
    else
      onCamera({
        ...d.cam,
        yaw: d.cam.yaw + dx * 0.6,
        pitch: clampPitch((d.cam.pitch ?? 0) + dy * 0.5),
      });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    onCamera({
      ...camera,
      zoom: clampZoom(camera.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)),
    });
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const map: Record<string, () => Camera> = {
      ArrowLeft: () => ({ ...camera, yaw: camera.yaw - 15 }),
      ArrowRight: () => ({ ...camera, yaw: camera.yaw + 15 }),
      ArrowUp: () =>
        e.shiftKey
          ? { ...camera, panY: camera.panY + 10 }
          : { ...camera, pitch: clampPitch((camera.pitch ?? 0) + 15) },
      ArrowDown: () =>
        e.shiftKey
          ? { ...camera, panY: camera.panY - 10 }
          : { ...camera, pitch: clampPitch((camera.pitch ?? 0) - 15) },
      "+": () => ({ ...camera, zoom: clampZoom(camera.zoom * 1.2) }),
      "=": () => ({ ...camera, zoom: clampZoom(camera.zoom * 1.2) }),
      "-": () => ({ ...camera, zoom: clampZoom(camera.zoom / 1.2) }),
      "0": () => DEFAULT_CAMERA,
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      e.stopPropagation();
      onCamera(fn());
    }
  };

  // zoom around the figure's centre of mass (roughly hip height)
  const cx = fit ? (fit.minX + fit.maxX) / 2 : 100;
  const cy = pitch
    ? pivotY
    : fit
      ? (fit.minY + fit.maxY) / 2
      : GROUND_Y - avatarHeight * 0.5;
  const t = `translate(${camera.panX} ${camera.panY}) translate(${cx} ${cy}) scale(${camera.zoom}) translate(${-cx} ${-cy})`;

  return (
    <div
      ref={ref}
      className="stage"
      style={{ height, ...style }}
      tabIndex={0}
      role="group"
      aria-roledescription="3D viewer"
      aria-label={`${ariaLabel}. Drag or use arrow keys to turn and tilt the view, plus and minus to zoom, 0 to reset.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        viewBox={`${vbX} ${top} ${vbW} ${vbH}`}
        preserveAspectRatio={fit || pitch ? "xMidYMid meet" : "xMidYMax meet"}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 14,
          width: "100%",
          height: "calc(100% - 14px)",
          cursor: "grab",
        }}
        role="img"
        aria-label={ariaLabel}
      >
        <g transform={t}>
          <TiltContext.Provider value={{ pitch, pivotY }}>
            {ground === "rings" ? (
              <Ground />
            ) : ground === "shadow" && !pitch ? (
              <ellipse
                cx="100"
                cy="284"
                rx="44"
                ry="6"
                fill="#000"
                opacity="0.18"
              />
            ) : null}
            {children}
          </TiltContext.Provider>
        </g>
      </svg>
      {overlay}
      {views && (
        <div
          role="toolbar"
          aria-label="Viewpoint"
          style={{
            position: "absolute",
            right: 10,
            bottom: 10,
            display: "flex",
            gap: 4,
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {VIEWS.map((v) => {
            const on =
              Math.abs((((camera.yaw - v.yaw) % 360) + 360) % 360) < 1 &&
              Math.abs(pitch - v.pitch) < 1;
            return (
              <button
                key={v.label}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onCamera({ ...camera, yaw: v.yaw, pitch: v.pitch })
                }
                style={{
                  font: "inherit",
                  fontSize: 12,
                  fontWeight: 600,
                  padding: "5px 10px",
                  minHeight: 28,
                  borderRadius: 999,
                  border: "1px solid rgba(255,255,255,0.28)",
                  background: on ? "#fff" : "rgba(20,11,43,0.55)",
                  color: on ? "#140B2B" : "#fff",
                  cursor: "pointer",
                }}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
