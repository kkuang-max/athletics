"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getMovement, getSportDef, SPORTS } from "@/lib/catalog";
import { useStore, FREE_LIMITS, analysesThisMonth } from "@/lib/store";
import { filmstrip, MAX_CLIP_SECONDS } from "@/lib/pose";
import { checkFootage, type CheckItem } from "@/lib/footage";
import { startAnalysis } from "@/lib/job";
import { PageTitle, Stepper } from "@/components/flow";
import { IconUpload } from "@/components/Icons";
import { Loading } from "../common";

const fmtDur = (s: number) => `0:${s.toFixed(1).padStart(4, "0")}`;

export function VideoStep() {
  const s = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const initial = getMovement(search.get("movement") ?? "") ?? SPORTS[0].movements[0];
  const [movementId, setMovementId] = useState(initial.id);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState({ dur: 0, w: 0, h: 0 });
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [strip, setStrip] = useState<{ t: number; src: string }[]>([]);
  const [now, setNow] = useState(0);
  const [checks, setChecks] = useState<{ key: string; items: CheckItem[] | null; error?: string } | null>(null);
  const [hand, setHand] = useState<"r" | "l" | null>(null);
  const [goal, setGoal] = useState("");
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const movement = getMovement(movementId) ?? initial;
  const sport = getSportDef(movement.sport)!;
  const checkKey = url ? `${url}|${range[0].toFixed(2)}|${range[1].toFixed(2)}|${movement.id}` : "";

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  // filmstrip for trimming
  useEffect(() => {
    if (!url || !meta.dur) return;
    let cancelled = false;
    filmstrip(url, Math.min(20, Math.max(8, Math.round(meta.dur)))).then((f) => !cancelled && setStrip(f), () => {});
    return () => {
      cancelled = true;
    };
  }, [url, meta.dur]);

  // footage check, re-run (debounced) when the clip or trim changes
  const athleteHand = hand ?? s.profile.sports.find((x) => x.id === movement.sport)?.hand ?? s.avatar.hand;
  useEffect(() => {
    if (!url || !meta.dur || range[1] - range[0] < 0.5) return;
    let cancelled = false;
    const key = checkKey;
    const id = setTimeout(() => {
      setChecks({ key, items: null });
      checkFootage(url, range[0], range[1], movement.camera, athleteHand).then(
        (items) => !cancelled && setChecks({ key, items }),
        (e: Error) => !cancelled && setChecks({ key, items: [], error: e.message }),
      );
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [checkKey, url, meta.dur, range, movement.camera, athleteHand]);

  if (!s.hydrated) return <Loading />;
  const premium = s.profile.plan === "premium";
  const used = analysesThisMonth(s);
  const atLimit = !premium && used >= FREE_LIMITS.analysesPerMonth;
  const clip = range[1] - range[0];
  const variants = movement.variantOf ? sport.movements.filter((m) => m.variantOf === movement.variantOf) : [];

  const accept = (f: File) => {
    if (url) URL.revokeObjectURL(url);
    setFile(f);
    setStrip([]);
    setChecks(null);
    setMeta({ dur: 0, w: 0, h: 0 });
    setUrl(URL.createObjectURL(f));
    setError("");
  };
  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f && f.type.startsWith("video/")) accept(f);
  };
  const picker = (label: React.ReactNode, cls: string) => (
    <label className={cls} style={{ cursor: "pointer" }}>
      {label}
      <input type="file" accept="video/*" className="sr-only" onChange={(e) => e.target.files?.[0] && accept(e.target.files[0])} />
    </label>
  );

  const analyze = () => {
    if (!file || !url) return;
    if (clip > MAX_CLIP_SECONDS) return setError(`Trim the clip to ${MAX_CLIP_SECONDS} seconds or less.`);
    if (clip < 0.5) return setError("The analysed span is too short.");
    startAnalysis({
      file,
      fileName: file.name || "video",
      start: range[0],
      end: range[1],
      movement,
      hand: athleteHand,
      level: s.profile.sports.find((x) => x.id === movement.sport)?.level ?? s.profile.experience,
      keepVideo: s.profile.privacy.keepVideos,
      avatar: s.avatar,
      goal: goal.trim() || undefined,
      footage: (checks?.items ?? []).filter((c) => c.ok !== true).map((c) => ({ title: c.title, detail: c.detail })),
      width: meta.w,
      height: meta.h,
    });
    router.push("/analyze/processing");
  };

  return (
    <main className="flow-page">
      <Stepper current={1} hrefs={{ 0: `/analyze?movement=${movement.id}` }} />
      <PageTitle
        title="Check your footage"
        lead={`Before analysis we make sure the camera can see what we need to measure. Problems are shown here, not hidden in the results. ${sport.name} · ${movement.name}.`}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "flex-start" }}>
        <section style={{ flex: "1.6 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
          {!url ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={drop}
              className="video-panel"
              style={{ height: 440, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, background: "var(--soft)", border: "2px dashed var(--line)", color: "var(--ink)" }}
            >
              {picker(
                <>
                  <IconUpload size={18} /> Choose a video
                </>,
                "btn",
              )}
              <span style={{ fontSize: 14, textAlign: "center", padding: "0 20px" }}>
                or drop it here · MP4, MOV or WebM · {movement.camera.toLowerCase()} camera, whole body, 60 fps works best
              </span>
            </div>
          ) : (
            <>
              <div className="video-panel" style={{ height: 440, background: "#140B2B" }}>
                <video
                  ref={videoRef}
                  src={url}
                  controls
                  muted
                  playsInline
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }}
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    const d = Number.isFinite(v.duration) ? v.duration : 0;
                    setMeta({ dur: d, w: v.videoWidth, h: v.videoHeight });
                    setRange([0, Math.min(d, MAX_CLIP_SECONDS)]);
                  }}
                  onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
                  onSeeked={(e) => setNow(e.currentTarget.currentTime)}
                />
                <span className="tag-dark" style={{ left: 12, top: 12 }}>
                  {file?.name}
                </span>
                <span className="tag-dark" style={{ right: 12, top: 12 }}>
                  {fmtDur(meta.dur)}
                </span>
              </div>
              {meta.dur > 0 && (
                <div className="soft-card" style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>
                      Analysed span {range[0].toFixed(1)}–{range[1].toFixed(1)}s ({clip.toFixed(1)}s{clip > MAX_CLIP_SECONDS ? `, max ${MAX_CLIP_SECONDS}s` : ""})
                    </span>
                    <span style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="pill" style={{ height: 34, background: "#fff" }} disabled={now >= range[1] - 0.3} onClick={() => setRange([now, Math.min(range[1], now + MAX_CLIP_SECONDS)])}>
                        Start here ({now.toFixed(1)}s)
                      </button>
                      <button type="button" className="pill" style={{ height: 34, background: "#fff" }} disabled={now <= range[0] + 0.3} onClick={() => setRange([Math.max(range[0], now - MAX_CLIP_SECONDS), now])}>
                        End here ({now.toFixed(1)}s)
                      </button>
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 2, overflowX: "auto" }} role="group" aria-label="Video filmstrip: tap a frame to preview it">
                    {strip.length === 0 && <span className="muted" style={{ fontSize: 12 }}>Loading filmstrip…</span>}
                    {strip.map((f) => {
                      const inRange = f.t >= range[0] && f.t <= range[1];
                      return (
                        <button
                          key={f.t}
                          type="button"
                          aria-label={`Preview ${f.t.toFixed(1)} seconds`}
                          onClick={() => {
                            if (videoRef.current) videoRef.current.currentTime = f.t;
                          }}
                          style={{ flex: "1 0 44px", padding: 0, border: 0, borderRadius: 6, overflow: "hidden", opacity: inRange ? 1 : 0.35, background: "#140B2B" }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={f.src} alt="" style={{ width: "100%", display: "block" }} />
                        </button>
                      );
                    })}
                  </div>
                  <span className="muted" style={{ fontSize: 12 }}>Pause the video where the movement starts and ends, then tap Start here / End here.</span>
                </div>
              )}
              <div onDragOver={(e) => e.preventDefault()} onDrop={drop} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "14px 14px", border: "1px dashed var(--line)", borderRadius: 18 }}>
                <span className="muted" style={{ fontSize: 13 }}>
                  Wrong clip? Drop another video here.
                </span>
                {picker(
                  <>
                    <IconUpload size={18} /> Replace
                  </>,
                  "btn btn-sm btn-outline",
                )}
              </div>
            </>
          )}
        </section>

        <aside style={{ flex: "1 1 340px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div>
            <h2 className="eyebrow muted" style={{ margin: "0 0 4px" }}>
              FOOTAGE CHECK
            </h2>
            {!url && <p className="muted" style={{ fontSize: 14 }}>Upload a clip and we&apos;ll check what the camera can see.</p>}
            {url && (!checks || checks.key !== checkKey || !checks.items) && (
              <p role="status" style={{ fontSize: 14, display: "flex", gap: 10, alignItems: "center" }}>
                <span className="spinner" aria-hidden="true" /> Checking your footage…
              </p>
            )}
            {checks?.key === checkKey && checks.error && <p role="alert" style={{ fontSize: 14 }}>Footage check failed: {checks.error}. You can still analyze the clip.</p>}
            {checks?.key === checkKey &&
              checks.items?.map((c) => (
                <div key={c.id} style={{ display: "flex", gap: 14, padding: "14px 0", borderBottom: "1px solid var(--line)" }}>
                  <CheckIcon ok={c.ok} />
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{c.title}</div>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {c.detail}
                    </div>
                  </div>
                </div>
              ))}
          </div>
          <div>
            <h2 className="eyebrow muted" style={{ margin: "0 0 10px" }}>
              SETTINGS
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: variants.length ? "1fr 1fr" : "1fr", gap: 12 }}>
              <label className="field">
                <span style={{ fontSize: 14 }}>{sport.id === "tennis" || sport.id === "baseball" || sport.id === "softball" ? "Hitting hand" : "Dominant hand"}</span>
                <select className="input" value={athleteHand} onChange={(e) => setHand(e.target.value as "r" | "l")}>
                  <option value="r">Right</option>
                  <option value="l">Left</option>
                </select>
              </label>
              {variants.length > 0 && (
                <label className="field">
                  <span style={{ fontSize: 14 }}>Serve type</span>
                  <select className="input" value={movement.id} onChange={(e) => setMovementId(e.target.value)}>
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name.replace(/ serve$/, "")}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <label className="field" style={{ marginTop: 12 }}>
              <span style={{ fontSize: 14 }}>What are you working on? (optional)</span>
              <input className="input" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. more power without losing control" maxLength={140} />
            </label>
          </div>
          {atLimit && (
            <div className="dark-card" style={{ fontSize: 14 }}>
              You&apos;ve used {used} of {FREE_LIMITS.analysesPerMonth} free analyses this month.{" "}
              <Link href="/profile#plan" style={{ color: "#FFD60A" }}>
                See Premium
              </Link>
            </div>
          )}
          {error && (
            <div role="alert" style={{ color: "#C2410C", fontSize: 14 }}>
              {error}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Link href={`/analyze?movement=${movement.id}`} className="btn btn-outline">
              Back
            </Link>
            <button type="button" className="btn btn-yellow" disabled={!file || !meta.dur || atLimit} onClick={analyze}>
              Analyze video
            </button>
          </div>
          <p className="muted" style={{ fontSize: 12, margin: 0, lineHeight: 1.5 }}>
            Body tracking runs on this device.{" "}
            {s.profile.privacy.keepVideos ? "Your original video is kept only in this browser" : "Your video isn't stored"} (change in Profile). About{" "}
            {Math.max(8, Math.min(24, Math.ceil(clip / 0.25)))} still frames and the joint data are sent to the AI coach.
          </p>
        </aside>
      </div>
    </main>
  );
}

function CheckIcon({ ok }: { ok: boolean | null }) {
  if (ok)
    return (
      <span style={{ width: 24, height: 24, borderRadius: 12, background: "var(--ink)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }} aria-label="Passed">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
      </span>
    );
  return (
    <span style={{ width: 24, height: 24, borderRadius: 12, background: ok === false ? "#FDE7DC" : "#FFF4D6", color: "#C2410C", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }} aria-label={ok === false ? "Problem" : "Warning"}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l10 18H2z" />
        <path d="M12 10v5M12 18v.01" />
      </svg>
    </span>
  );
}
