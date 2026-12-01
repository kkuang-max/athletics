"use client";

import { useEffect, useRef, useState } from "react";
import { extractMotion, FootageError, MAX_CLIP_SECONDS, type ExtractResult } from "@/lib/pose";
import { IconRecord, IconUpload, IconWarn } from "./Icons";

type Step = "source" | "camera" | "trim" | "processing" | "error";

export const RECORDING_GUIDANCE = [
  "Whole body in frame, head to feet, for the entire movement",
  "Camera steady at about chest height, 3–5 m away",
  "Good, even light — avoid filming into the sun",
  "One repetition per clip works best (trim the rest)",
  "Fitted clothing helps the joints be detected",
  "In public places, avoid filming other people without asking",
];

export function VideoIngest({
  allowCamera,
  hand,
  implement,
  beforeProcess,
  onDone,
  processLabel = "Reconstruct movement",
}: {
  allowCamera: boolean;
  hand: "r" | "l";
  implement?: "racquet";
  /** Return an error string to block processing (e.g. a form field missing). */
  beforeProcess?: () => string | null;
  onDone: (r: ExtractResult) => void | Promise<void>;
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
      const r = await extractMotion(url, {
        start: range[0],
        end: range[1],
        hand,
        implement,
        signal: abort.current.signal,
        onProgress: (p, stage) => setProgress({ p, stage }),
      });
      await onDone(r);
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        setStep("trim");
        return;
      }
      setError(
        e instanceof FootageError
          ? e.message
          : `Reconstruction failed: ${(e as Error).message || "unknown error"}. Check your connection (the pose model downloads on first use) and try again.`,
      );
      setStep("error");
    }
  };

  const clipLen = range[1] - range[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {step === "source" && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <label className="btn" style={{ cursor: "pointer" }}>
            <IconUpload size={18} /> Choose a video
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
          {allowCamera && (
            <button type="button" className="btn btn-outline" onClick={() => setStep("camera")}>
              <IconRecord size={18} /> Record with camera
            </button>
          )}
        </div>
      )}

      {step === "camera" && <CameraRecorder onCancel={() => setStep("source")} onRecorded={acceptBlob} />}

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
                Runs on this device — your video isn&apos;t uploaded or stored, only the extracted joint positions.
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
            <strong>We couldn&apos;t reconstruct this clip.</strong>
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

function CameraRecorder({ onRecorded, onCancel }: { onRecorded: (b: Blob) => void; onCancel: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const supported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  const [state, setState] = useState<"init" | "ready" | "countdown" | "recording" | "error">(supported ? "init" : "error");
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState(supported ? "" : "This browser can't access a camera here. Upload a video instead.");

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        streamRef.current = s;
        if (videoRef.current) videoRef.current.srcObject = s;
        setState("ready");
      })
      .catch((e: Error) => {
        setErr(e.name === "NotAllowedError" ? "Camera permission was denied." : "No camera is available.");
        setState("error");
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [supported]);

  useEffect(() => {
    if (state !== "countdown") return;
    const id = setTimeout(() => {
      if (count > 1) {
        setCount(count - 1);
        return;
      }
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(streamRef.current!);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        onRecorded(new Blob(chunks, { type: rec.mimeType || "video/webm" }));
      };
      rec.start();
      recRef.current = rec;
      setState("recording");
    }, 1000);
    return () => clearTimeout(id);
  }, [state, count, onRecorded]);

  useEffect(() => {
    if (state !== "recording") return;
    const start = Date.now();
    const id = setInterval(() => {
      const s = (Date.now() - start) / 1000;
      setElapsed(s);
      if (s >= MAX_CLIP_SECONDS) recRef.current?.stop();
    }, 100);
    return () => clearInterval(id);
  }, [state]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {state === "error" ? (
        <div role="alert" className="soft-card">
          {err}
        </div>
      ) : (
        <div style={{ position: "relative" }}>
          <video ref={videoRef} autoPlay muted playsInline style={{ width: "100%", maxHeight: 420, borderRadius: 20, background: "#140B2B" }} />
          {state === "countdown" && (
            <div className="e-x" aria-live="assertive" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 120, color: "#FFD60A" }}>
              {count}
            </div>
          )}
          {state === "recording" && (
            <span className="glass-tag" style={{ position: "absolute", left: 16, top: 16, color: "#fff", background: "rgba(20,11,43,.6)" }}>
              ● REC {elapsed.toFixed(1)}s / {MAX_CLIP_SECONDS}s
            </span>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        {state === "ready" && (
          <button type="button" className="btn btn-yellow" onClick={() => { setCount(3); setState("countdown"); }}>
            <IconRecord size={18} /> Start (3s countdown)
          </button>
        )}
        {state === "recording" && (
          <button type="button" className="btn" onClick={() => recRef.current?.stop()}>
            Stop
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Back
        </button>
      </div>
    </div>
  );
}
