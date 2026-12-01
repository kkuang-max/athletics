"use client";

import { useState } from "react";
import { type Avatar, type Camera, DEFAULT_CAMERA, boneLengths } from "@/lib/skeleton";
import { LIBRARY } from "@/lib/library";
import { poseAt, retargetMotion } from "@/lib/motion";
import { Figure } from "./Figure";
import { Stage } from "./Stage";

const COLORS = ["#E9E4F7", "#FFD9C2", "#C9F0E0", "#CFE3FF", "#FFE98A", "#F5C7DD"];

/** AV-01/02/04/06: build the avatar from basic measurements with a live preview. */
export function AvatarEditor({ value, onChange }: { value: Avatar; onChange: (a: Avatar) => void }) {
  const [camera, setCamera] = useState<Camera>({ ...DEFAULT_CAMERA, yaw: -25 });
  const [units, setUnits] = useState<"cm" | "in">("cm");
  const bl = boneLengths(value);
  const ready = LIBRARY.find((m) => m.id === "flat-serve")!.motion;
  const { poses, hand } = retargetMotion(ready, value, { matchHand: true });
  const pose = poseAt(poses, ready.fps, 0);
  const set = (p: Partial<Avatar>) => onChange({ ...value, ...p });
  const slider = (key: keyof Avatar, label: string, min: number, max: number, lo: string, hi: string) => (
    <label className="field">
      <span style={{ display: "flex", justifyContent: "space-between", fontSize: 14, fontWeight: 600 }}>
        {label}
        <span className="muted" style={{ fontWeight: 500 }}>
          {Math.round((value[key] as number) * 100)}%
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={value[key] as number}
        onChange={(e) => set({ [key]: +e.target.value })}
        aria-valuetext={`${Math.round((value[key] as number) * 100)} percent of average`}
      />
      <span className="muted" style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
        <span>{lo}</span>
        <span>{hi}</span>
      </span>
    </label>
  );
  const inches = value.heightCm / 2.54;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
      <div style={{ flex: "1 1 320px", minWidth: 0 }}>
        <Stage camera={camera} onCamera={setCamera} avatarHeight={bl.height} height={480} ariaLabel="Avatar preview">
          <Figure pose={pose} hand={hand} height={bl.height} yaw={camera.yaw} color={value.color} build={value.build} racquet />
        </Stage>
        <p className="muted" style={{ fontSize: 12 }}>
          Drag to rotate. Proportions are approximate — the avatar represents your shape, not your capability.
        </p>
      </div>
      <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 18 }}>
        <label className="field">
          <span className="label">Name</span>
          <input className="input" value={value.name} onChange={(e) => set({ name: e.target.value })} maxLength={24} />
        </label>
        <div className="field">
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label htmlFor="height" className="label">
              Height
            </label>
            <span style={{ display: "flex", gap: 4 }}>
              {(["cm", "in"] as const).map((u) => (
                <button key={u} type="button" className="pill" style={{ height: 30, padding: "0 10px" }} aria-pressed={units === u} onClick={() => setUnits(u)}>
                  {u}
                </button>
              ))}
            </span>
          </span>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <input
              id="height"
              type="range"
              min={130}
              max={215}
              step={1}
              value={value.heightCm}
              onChange={(e) => set({ heightCm: +e.target.value })}
              aria-valuetext={units === "cm" ? `${value.heightCm} centimetres` : `${Math.floor(inches / 12)} feet ${Math.round(inches % 12)} inches`}
            />
            <span className="e-n" style={{ fontSize: 28, minWidth: 90, textAlign: "right" }}>
              {units === "cm" ? `${value.heightCm} cm` : `${Math.floor(inches / 12)}′${Math.round(inches % 12)}″`}
            </span>
          </div>
        </div>
        {slider("shoulders", "Shoulder width", 0.8, 1.25, "Narrow", "Broad")}
        {slider("hips", "Hip width", 0.8, 1.3, "Narrow", "Wide")}
        {slider("torso", "Torso length", 0.88, 1.12, "Short", "Long")}
        {slider("arms", "Arm length", 0.88, 1.12, "Short", "Long")}
        {slider("legs", "Leg length", 0.88, 1.12, "Short", "Long")}
        {slider("build", "Build", 0.8, 1.35, "Slim", "Solid")}
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 8 }}>
            Dominant hand
          </legend>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className="pill" aria-pressed={value.hand === "r"} onClick={() => set({ hand: "r" })}>
              Right-handed
            </button>
            <button type="button" className="pill" aria-pressed={value.hand === "l"} onClick={() => set({ hand: "l" })}>
              Left-handed
            </button>
          </div>
          <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
            Reference movements are mirrored to match.
          </p>
        </fieldset>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 8 }}>
            Colour
          </legend>
          <div style={{ display: "flex", gap: 8 }}>
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={value.color === c}
                onClick={() => set({ color: c })}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  background: c,
                  border: value.color === c ? "3px solid var(--ink)" : "2px solid var(--line)",
                }}
              />
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}
