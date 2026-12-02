"use client";

import { useEffect, useRef, useState } from "react";
import { FootageError, MAX_CLIP_SECONDS, filmstrip } from "@/lib/pose";
import { IconUpload, IconWarn } from "./Icons";

type Step = "source" | "trim" | "processing" | "error";

export type ProcessContext = {
  url: string;
  start: number;
  end: number;
  signal: AbortSignal;
  /** p in 0..1, or a negative p for a stage with no measurable progress (shows a timer). */
  onProgress: (p: number, stage: string, hint?: string) => void;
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
  const [progress, setProgress] = useState<{ p: number; stage: string; hint?: string; since: number }>({ p: 0, stage: "", since: 0 });
  const [timer, setTimer] = useState({ since: 0, secs: 0 });
  const waiting = step === "processing" && progress.p < 0;
  useEffect(() => {
    if (!waiting) return;
    const since = progress.since;
    const id = setInterval(() => setTimer({ since, secs: Math.floor((Date.now() - since) / 1000) }), 500);
    return () => clearInterval(id);
  }, [waiting, progress.since]);
  // Seconds in the current waiting stage (0 until the first tick of a new stage).
  const elapsed = timer.since === progress.since ? timer.secs : 0;
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const [strip, setStrip] = useState<{ t: number; src: string }[]>([]);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!url || !videoDur) return;
    let cancelled = false;
    filmstrip(url, Math.min(24, Math.max(10, Math.round(videoDur)))).then(
      (f) => !cancelled && setStrip(f),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [url, videoDur]);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  useEffect(() => {
    if (!url || videoDur > 0 || step !== "trim") return;
    const id = setTimeout(() => {
      setError("This browser could not read the clip. Try another video, or export it as H.264 MP4 or VP9 WebM.");
      setStep("error");
    }, 15000);
    return () => clearTimeout(id);
  }, [url, videoDur, step]);

  useEffect(() => () => abort.current?.abort(), []);

  const acceptBlob = (blob: Blob) => {
    if (url) URL.revokeObjectURL(url);
    const u = URL.createObjectURL(blob);
    setStrip([]);
    setVideoDur(0);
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
        onProgress: (p, stage, hint) =>
          setProgress((prev) => {
            if (prev.stage === stage && prev.p === p) return prev;
            return { p, stage, hint, since: prev.stage === stage ? prev.since : Date.now() };
          }),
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
            onError={() => {
              setError("This video could not be decoded. Choose another clip or export it as H.264 MP4 or VP9 WebM.");
              setStep("error");
            }}
            onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
            onSeeked={(e) => setNow(e.currentTarget.currentTime)}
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
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="label">Trim to just the movement — tap a frame to preview it</div>
              <div style={{ display: "flex", gap: 2, overflowX: "auto", borderRadius: 12 }} role="group" aria-label="Video filmstrip">
                {strip.length === 0 && <div className="muted" style={{ fontSize: 13, padding: "18px 0" }}>Loading filmstrip…</div>}
                {strip.map((f) => {
                  const inRange = f.t >= range[0] && f.t <= range[1];
                  const current = Math.abs(f.t - now) <= videoDur / strip.length / 2;
                  return (
                    <button
                      key={f.t}
                      type="button"
                      disabled={step === "processing"}
                      onClick={() => {
                        if (previewRef.current) previewRef.current.currentTime = f.t;
                      }}
                      aria-label={`Preview ${f.t.toFixed(1)} seconds${inRange ? ", inside the clip" : ""}`}
                      style={{
                        flex: "1 0 56px",
                        padding: 0,
                        border: current ? "3px solid #FFD60A" : "3px solid transparent",
                        borderRadius: 8,
                        background: "#140B2B",
                        opacity: inRange ? 1 : 0.35,
                        position: "relative",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.src} alt="" style={{ width: "100%", display: "block", borderRadius: 5 }} />
                      <span style={{ position: "absolute", left: 4, bottom: 2, fontSize: 10, fontWeight: 700, color: "#fff", textShadow: "0 0 3px #000" }}>
                        {f.t.toFixed(1)}s
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={step === "processing" || now >= range[1] - 0.2}
                  onClick={() => setRange([now, Math.min(range[1], now + MAX_CLIP_SECONDS)])}
                >
                  Start here ({now.toFixed(1)}s)
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={step === "processing" || now <= range[0] + 0.2}
                  onClick={() => setRange([Math.max(range[0], now - MAX_CLIP_SECONDS), now])}
                >
                  End here ({now.toFixed(1)}s)
                </button>
                <span className="muted" style={{ fontSize: 13 }}>
                  Pause the video where the movement starts and ends, or use the sliders.
                </span>
              </div>
            </div>
          )}
          {videoDur > 0 && (
            <fieldset disabled={step === "processing"} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              <legend className="sr-only">Trim range</legend>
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
                {progress.stage || "Starting"}…{" "}
                {waiting ? (
                  <span aria-hidden="true" className="e-n" style={{ fontSize: 18 }}>
                    {elapsed}s
                  </span>
                ) : (
                  `${Math.round(progress.p * 100)}%`
                )}
              </div>
              <div style={{ height: 10, borderRadius: 5, background: "var(--track)", overflow: "hidden", position: "relative" }}>
                {waiting ? (
                  <div className="bar-indeterminate" />
                ) : (
                  <div style={{ width: `${progress.p * 100}%`, height: "100%", background: "var(--ink)", transition: "width .2s" }} />
                )}
              </div>
              {waiting && progress.hint && (
                <div style={{ fontSize: 13 }}>
                  {progress.hint}
                  {elapsed >= 75 ? " Still working — longer clips and busy times can take up to two minutes." : ""}
                </div>
              )}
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
