"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { actions, useStore } from "@/lib/store";
import { getLibraryMovement } from "@/lib/library";
import {
  boneLengths,
  defaultSegments,
  DEFAULT_CAMERA,
  type Avatar,
  type Camera,
  type Segments,
} from "@/lib/skeleton";
import { poseAt, retargetMotion } from "@/lib/motion";
import { estimateSegments } from "@/lib/bodyPhoto";
import { Stage } from "@/components/Stage";
import { Figure } from "@/components/Figure";
import { IconRotate } from "@/components/Icons";
import { Loading } from "./common";

export function ProfileView() {
  const s = useStore();
  const router = useRouter();
  if (!s.hydrated) return <Loading />;


  return (
    <main className="flow-page">
      <div>
        <h1
          className="e-x"
          style={{
            margin: 0,
            fontSize: "clamp(40px, 6vw, 56px)",
            lineHeight: 0.92,
          }}
        >
          Profile
        </h1>
        <p className="muted" style={{ margin: "8px 0 0", fontSize: 15 }}>
          Your body measurements (3D models are built to them) and video storage.
        </p>
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 24,
          alignItems: "flex-start",
        }}
      >
        <BodyCard avatar={s.avatar} />
        <div
          style={{
            flex: "1 1 420px",
            display: "flex",
            flexDirection: "column",
            gap: 28,
          }}
        >
          <section>
            <h2 className="e-x" style={{ fontSize: 30, margin: "0 0 4px" }}>
              Videos &amp; data
            </h2>
            <Toggle
              title="Keep original videos"
              sub="Stored only in this browser on this device; only you can see them. Off: videos are analysed and then discarded."
              checked={s.profile.privacy.keepVideos}
              onChange={(v) => actions.setPrivacy({ keepVideos: v })}
            />
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>
              Your history stays on this device. No training data is collected.
              Share an individual report from its report page.
            </p>
            <div
              style={{
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
                marginTop: 16,
              }}
            >
              <button
                type="button"
                className="pill"
                style={{ height: 44, color: "#C2410C" }}
                onClick={() => {
                  if (
                    confirm(
                      "Delete all original videos stored on this device? Reports and measurements stay.",
                    )
                  )
                    actions.deleteAllVideos();
                }}
              >
                Delete all videos
              </button>
              <button
                type="button"
                className="pill"
                style={{ height: 44, color: "#C2410C" }}
                onClick={() => {
                  if (
                    confirm(
                      "Delete everything — measurements, reports and videos — from this device? This can't be undone.",
                    )
                  ) {
                    actions.deleteAll();
                    router.push("/");
                  }
                }}
              >
                Delete everything
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function Toggle({
  title,
  sub,
  checked,
  onChange,
  disabled,
}: {
  title: string;
  sub: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      style={{
        display: "flex",
        gap: 16,
        alignItems: "center",
        padding: "14px 0",
        borderBottom: "1px solid var(--line)",
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <span style={{ flex: 1 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>
          {title}
        </span>
        <span className="muted" style={{ fontSize: 13 }}>
          {sub}
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: 22, height: 22, accentColor: "#140B2B" }}
      />
    </label>
  );
}

export function BodyCard({
  avatar,
  compact,
}: {
  avatar: Avatar;
  compact?: boolean;
}) {
  const [camera, setCamera] = useState<Camera>({ ...DEFAULT_CAMERA, yaw: -30 });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const seg: Segments = avatar.segments ?? defaultSegments(avatar.heightCm);
  const bl = boneLengths({ ...avatar, segments: seg });
  const lib = getLibraryMovement("flat-serve")!;
  const model = retargetMotion(
    lib.motion,
    { ...avatar, segments: seg },
    { matchHand: true },
  );
  const save = (patch: Partial<Avatar>) =>
    actions.saveAvatar({ ...avatar, segments: seg, ...patch });
  const fields: {
    key: keyof Segments | "height";
    label: string;
    min: number;
    max: number;
  }[] = [
    { key: "height", label: "Height", min: 120, max: 220 },
    { key: "armSpan", label: "Arm span", min: 110, max: 230 },
    { key: "upperArm", label: "Upper arm", min: 20, max: 45 },
    { key: "forearm", label: "Forearm", min: 15, max: 40 },
    { key: "thigh", label: "Thigh", min: 30, max: 60 },
    { key: "shin", label: "Shin", min: 28, max: 58 },
  ];
  return (
    <section
      className="soft-card"
      style={{
        flex: compact ? "1 1 100%" : "1.6 1 560px",
        borderRadius: 28,
        padding: 24,
        display: "flex",
        flexWrap: "wrap",
        gap: 24,
      }}
    >
      <div style={{ flex: "0 1 240px", minWidth: 200 }}>
        <Stage views={false}
          camera={camera}
          onCamera={setCamera}
          avatarHeight={bl.height}
          height={360}
          ground="shadow"
          ariaLabel="Your body model"
          overlay={
            <button
              type="button"
              className="icon-btn"
              style={{
                position: "absolute",
                right: 12,
                top: 12,
                width: 40,
                height: 40,
              }}
              aria-label="Rotate"
              onClick={() => setCamera({ ...camera, yaw: camera.yaw + 45 })}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <IconRotate size={18} />
            </button>
          }
        >
          <Figure
            pose={poseAt(model.poses, lib.motion.fps, 0)}
            hand={model.hand}
            height={bl.height}
            yaw={camera.yaw}
            variant="mannequin"
            racquet
          />
        </Stage>
      </div>
      <div
        style={{
          flex: "1 1 300px",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div>
          <h2 className="e-x" style={{ fontSize: 30, margin: 0 }}>
            Your body
          </h2>
          <p
            className="muted"
            style={{ fontSize: 14, margin: "4px 0 0", lineHeight: 1.5 }}
          >
            Every technique model is scaled to these lengths, so it shows the
            pattern on a body shaped like yours.
          </p>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
            gap: 12,
          }}
        >
          {fields.map((f) => {
            const v = f.key === "height" ? avatar.heightCm : seg[f.key];
            return (
              <label key={f.key} className="field">
                <span style={{ fontSize: 14 }}>{f.label}</span>
                <span style={{ position: "relative" }}>
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min={f.min}
                    max={f.max}
                    key={`${f.key}-${v}`}
                    defaultValue={v}
                    style={{ width: "100%", paddingRight: 40 }}
                    onBlur={(e) => {
                      const n = Math.round(Number(e.target.value));
                      if (!Number.isFinite(n) || n <= 0) {
                        e.target.value = String(v);
                        return;
                      }
                      if (f.key === "height")
                        save({
                          heightCm: Math.min(f.max, Math.max(f.min, n)),
                          segments:
                            avatar.segments ??
                            defaultSegments(
                              Math.min(f.max, Math.max(f.min, n)),
                            ),
                        });
                      else
                        save({
                          segments: {
                            ...seg,
                            [f.key]: Math.min(f.max, Math.max(f.min, n)),
                          },
                        });
                    }}
                  />
                  <span
                    className="muted"
                    style={{
                      position: "absolute",
                      right: 14,
                      top: 14,
                      fontSize: 13,
                    }}
                  >
                    cm
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <label
            className="pill"
            style={{ height: 40, cursor: "pointer", background: "#fff" }}
          >
            {busy ? "Measuring…" : "Estimate from a photo"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={busy}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setBusy(true);
                setMsg("");
                try {
                  const est = await estimateSegments(f, avatar.heightCm);
                  save({ segments: est });
                  setMsg(
                    "Estimated from your photo, scaled to your height. Adjust any value that looks off.",
                  );
                } catch (err) {
                  setMsg((err as Error).message);
                } finally {
                  setBusy(false);
                  e.target.value = "";
                }
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: 12 }}>
            Full body, standing, facing the camera. Processed on this device and
            not stored.
          </span>
        </div>
        {msg && (
          <p role="status" style={{ fontSize: 13, margin: 0 }}>
            {msg}
          </p>
        )}
      </div>
    </section>
  );
}
