"use client";

import { useRef } from "react";
import { type Camera, DEFAULT_CAMERA, GROUND_Y } from "@/lib/skeleton";
import { Ground } from "./Figure";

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
  ground?: "rings" | "shadow";
};

/**
 * The dark 3D viewport. Drag to rotate, shift-drag (or two fingers) to pan,
 * wheel / pinch to zoom. Arrow keys rotate, +/- zoom, 0 resets when focused.
 */
export function Stage({ camera, onCamera, avatarHeight, height = 580, ariaLabel, children, overlay, style, ground = "rings" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cam: Camera; pan: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  const top = GROUND_Y - avatarHeight * 1.32;
  const vbH = GROUND_Y + 18 - top;
  const vbW = 240;
  const clampZoom = (z: number) => Math.max(0.6, Math.min(3.5, z));

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: camera.zoom };
      drag.current = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, cam: camera, pan: true };
    } else {
      drag.current = { x: e.clientX, y: e.clientY, cam: camera, pan: e.shiftKey || e.button === 1 || e.button === 2 };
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
    if (d.pan) onCamera({ ...d.cam, panX: d.cam.panX + (dx * scale) / d.cam.zoom, panY: d.cam.panY + (dy * scale) / d.cam.zoom });
    else onCamera({ ...d.cam, yaw: d.cam.yaw + dx * 0.6 });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    onCamera({ ...camera, zoom: clampZoom(camera.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)) });
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const map: Record<string, () => Camera> = {
      ArrowLeft: () => ({ ...camera, yaw: camera.yaw - 15 }),
      ArrowRight: () => ({ ...camera, yaw: camera.yaw + 15 }),
      ArrowUp: () => ({ ...camera, panY: camera.panY + 10 }),
      ArrowDown: () => ({ ...camera, panY: camera.panY - 10 }),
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
  const cx = 100;
  const cy = GROUND_Y - avatarHeight * 0.5;
  const t = `translate(${camera.panX} ${camera.panY}) translate(${cx} ${cy}) scale(${camera.zoom}) translate(${-cx} ${-cy})`;

  return (
    <div
      ref={ref}
      className="stage"
      style={{ height, ...style }}
      tabIndex={0}
      role="group"
      aria-roledescription="3D viewer"
      aria-label={`${ariaLabel}. Drag or use arrow keys to rotate, plus and minus to zoom, 0 to reset.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        viewBox={`${100 - vbW / 2} ${top} ${vbW} ${vbH}`}
        preserveAspectRatio="xMidYMax meet"
        style={{ position: "absolute", left: 0, right: 0, bottom: 14, width: "100%", height: "calc(100% - 14px)", cursor: "grab" }}
        role="img"
        aria-label={ariaLabel}
      >
        <g transform={t}>
          {ground === "rings" ? <Ground /> : <ellipse cx="100" cy="284" rx="44" ry="6" fill="#000" opacity="0.18" />}
          {children}
        </g>
      </svg>
      {overlay}
    </div>
  );
}
