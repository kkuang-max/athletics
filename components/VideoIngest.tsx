"use client";

import { useEffect, useRef, useState } from "react";
import { FootageError, MAX_CLIP_SECONDS } from "@/lib/pose";
import { IconUpload, IconWarn } from "./Icons";

type Step = "source" | "trim" | "processing" | "error";

export type ProcessContext = {
  url: string;
  start: number;
  end: number;
  signal: AbortSignal;
  onProgress: (p: number, stage: string) => void;
};

export const RECORDING_GUIDANCE = [
  "Whole body in frame, head to feet, for the entire movement",
  "Camera steady at about chest height, 3–5 m away",
  "Good, even light — avoid filming into the sun",
  "One repetition per clip works best (trim the rest)",
  "Fitted clothing helps the joints be detected",
  "In public places, avoid filming other people without asking",
];

export function VideoIngest({
  beforeProcess,
  process: run,
  processLabel = "Analyze video",
}: {
  /** Return an error string to block processing (e.g. a form field missing). */
  beforeProcess?: () => string | null;
  /** Does the work; throw FootageError (or any Error) to show a message. */
  process: (ctx: ProcessContext) => Promise<void>;
  processLabel?: string;
}) {
  const [step, setStep] = useState<Step>("source");
  const [url, setUrl] = useState<string | null>(null);
  const [videoDur, setVideoDur] = useState(0);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [progress, setProgress] = useState({ p: 0, stage: "" });
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const previewRef = useRef<HTMLVideoElement>(null);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const acceptBlob = (blob: Blob) => {
    if (url) URL.revokeObjectURL(url);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    setStep("trim");
    setError("");
  };

  const process = async () => {
    const block = beforeProcess?.();
    if (block) {
      setFormError(block);
      return;
    }
    setFormError("");
    if (!url) return;
    setStep("processing");
    abort.current = new AbortController();
    try {
      await run({
        url,
        start: range[0],
        end: range[1],
        signal: abort.current.signal,
        onProgress: (p, stage) => setProgress({ p, stage }),
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        setStep("trim");
        return;
      }
      setError(
        e instanceof FootageError
          ? e.message
          : `${(e as Error).message || "Something went wrong"} Check your connection and try again.`,
      );
      setStep("error");
    }
  };

  const clipLen = range[1] - range[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {step === "source" && (
        <label
          className="soft-card"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f && f.type.startsWith("video/")) acceptBlob(f);
          }}
          style={{
            cursor: "pointer",
            border: "2px dashed var(--line)",
            padding: "36px 20px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
            textAlign: "center",
          }}
        >
          <span className="btn btn-sm" aria-hidden="true">
            <IconUpload size={18} /> Choose a video
          </span>
          <span style={{ fontSize: 14 }}>or drop it here · MP4, MOV or WebM · trim to one repetition (max {MAX_CLIP_SECONDS}s)</span>
          <input
            type="file"
            accept="video/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) acceptBlob(f);
            }}
          />
        </label>
      )}

      {(step === "trim" || step === "processing") && url && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <video
            ref={previewRef}
            src={url}
            controls
            playsInline
            muted
            style={{ width: "100%", maxHeight: 420, borderRadius: 20, background: "#140B2B" }}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              const dd = Number.isFinite(d) ? d : 0;
              setVideoDur(dd);
              setRange([0, Math.min(dd, MAX_CLIP_SECONDS)]);
            }}
            onDurationChange={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d !== videoDur) {
                setVideoDur(d);
                setRange([0, Math.min(d, MAX_CLIP_SECONDS)]);
              }
            }}
          />
          {videoDur > 0 && (
            <fieldset disabled={step === "processing"} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              <legend className="label" style={{ marginBottom: 6 }}>
                Trim to one repetition
              </legend>
              <label className="field">
                <span style={{ fontSize: 13 }}>Start · {range[0].toFixed(2)}s</span>
                <input
                  type="range"
                  min={0}
                  max={videoDur}
                  step={0.01}
                  value={range[0]}
                  onChange={(e) => {
                    const v = Math.min(+e.target.value, range[1] - 0.2);
                    setRange([v, range[1]]);
                    if (previewRef.current) previewRef.current.currentTime = v;
                  }}
                />
              </label>
              <label className="field">
                <span style={{ fontSize: 13 }}>End · {range[1].toFixed(2)}s</span>
                <input
                  type="range"
                  min={0}
                  max={videoDur}
                  step={0.01}
                  value={range[1]}
                  onChange={(e) => {
                    const v = Math.max(+e.target.value, range[0] + 0.2);
                    setRange([range[0], v]);
                    if (previewRef.current) previewRef.current.currentTime = v;
                  }}
                />
              </label>
            </fieldset>
          )}
          <div className="muted" style={{ fontSize: 13 }} aria-live="polite">
            Clip length {clipLen.toFixed(2)}s{clipLen > MAX_CLIP_SECONDS ? ` — trim to ${MAX_CLIP_SECONDS}s or less` : ""}
          </div>
          {formError && (
            <div role="alert" style={{ color: "#b3261e", fontSize: 14 }}>
              {formError}
            </div>
          )}
          {step === "trim" ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={process} disabled={clipLen > MAX_CLIP_SECONDS || clipLen < 0.5}>
                {processLabel}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setStep("source")}>
                Choose another
              </button>
            </div>
          ) : (
            <div role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontWeight: 600 }}>
                {progress.stage || "Starting"}… {Math.round(progress.p * 100)}%
              </div>
              <div style={{ height: 10, borderRadius: 5, background: "var(--track)", overflow: "hidden" }}>
                <div style={{ width: `${progress.p * 100}%`, height: "100%", background: "var(--ink)", transition: "width .2s" }} />
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                Pose tracking runs on this device. Your video isn&apos;t uploaded or stored — only a few still frames and
                the joint data are sent to the AI coach for feedback.
              </div>
              <div>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => abort.current?.abort()}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {step === "error" && (
        <div role="alert" className="soft-card" style={{ display: "flex", gap: 12 }}>
          <IconWarn size={20} stroke="#FF7A2F" style={{ flex: "none" }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14, lineHeight: 1.45 }}>
            <strong>We couldn&apos;t analyze this clip.</strong>
            <span>{error}</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setStep("trim")}>
                Adjust trim
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setStep("source")}>
                Try another video
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
