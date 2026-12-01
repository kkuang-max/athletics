"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LIBRARY, simulateAttempt } from "@/lib/library";
import { SPORTS, getSport, slug, TENNIS_LIBRARY_IDS } from "@/lib/sports";
import { actions, FREE_LIMITS, overallConfidence, useStore } from "@/lib/store";
import { resolveSkill } from "@/lib/resolve";
import { phasesFromReference } from "@/lib/ingest";
import { mirrorMotion, type Motion } from "@/lib/motion";
import { captureFrames, extractMotion, FootageError, framesFor } from "@/lib/pose";
import { poseSummary, referenceSummary, requestAnalysis } from "@/lib/coachClient";
import { VideoIngest, RECORDING_GUIDANCE } from "@/components/VideoIngest";
import { IconBack, IconCheck } from "@/components/Icons";
import { Loading } from "./common";

export function UploadView() {
  const s = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const fromLibrary = LIBRARY.find((m) => m.id === search.get("skill"));
  const [sportId, setSportId] = useState<string | null>(fromLibrary ? "tennis" : search.get("sport"));
  const [skill, setSkill] = useState<string>(fromLibrary?.name ?? search.get("name") ?? "");
  const [other, setOther] = useState("");
  const [goal, setGoal] = useState("");
  const [note, setNote] = useState("");
  if (!s.hydrated) return <Loading />;

  const sport = getSport(sportId ?? s.profile.sport) ?? SPORTS[0];
  const skillName = (skill === "__other" ? other.trim() : skill) || "";
  const libId = sport.id === "tennis" ? TENNIS_LIBRARY_IDS[skillName] : undefined;
  const reference = libId ? resolveSkill(libId, s) : null;
  const locked = !!reference?.premium && s.profile.plan !== "premium";
  const skillId = libId ?? `${sport.id}:${slug(skillName)}`;
  const premium = s.profile.plan === "premium";
  const atLimit = !premium && s.attempts.filter((a) => !a.sample).length >= FREE_LIMITS.attempts;
  const nextNumber = s.attempts.filter((a) => a.skillId === skillId).reduce((m, a) => Math.max(m, a.number), 0) + 1;
  const hand = s.avatar.hand;

  const analyze = async (
    motion: Motion | undefined,
    frames: { t: number; dataUrl: string }[],
    confidence: number,
    issues: string[],
    signal: AbortSignal,
  ) =>
    requestAnalysis(
      {
      sport: sport.name,
      skill: skillName,
      level: s.profile.experience,
      hand,
      goal: goal.trim() || undefined,
      frames,
      pose: motion ? poseSummary(motion, s.avatar, frames.map((f) => f.t), confidence, issues) : null,
      reference: motion && reference ? referenceSummary(motion, reference.motion, reference.name, s.avatar) : null,
      },
      signal,
    );

  return (
    <main className="page" style={{ maxWidth: 1100 }}>
      <div>
        <Link href="/movements" className="back-link">
          <IconBack size={16} /> My movements
        </Link>
        <h1 className="e-x h1">Upload a video</h1>
        <p className="muted" style={{ margin: "8px 0 0", maxWidth: 640, lineHeight: 1.5 }}>
          Pick your sport and skill, upload a clip, and the AI coach tells you whether your technique is accurate and what to fix.
        </p>
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="label" style={{ margin: 0 }}>
          1 · Sport
        </h2>
        <div role="radiogroup" aria-label="Sport" style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))" }}>
          {SPORTS.map((sp) => {
            const on = sp.id === sport.id;
            return (
              <button
                key={sp.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setSportId(sp.id);
                  setSkill("");
                }}
                className="card"
                style={{ textAlign: "left", padding: "14px 16px", borderWidth: 2, borderColor: on ? "var(--ink)" : "var(--line)", background: on ? "var(--ink)" : "#fff", color: on ? "#fff" : "var(--ink)" }}
              >
                <div className="e-x" style={{ fontSize: 24, lineHeight: 1 }}>
                  {sp.name}
                </div>
                <div style={{ fontSize: 12, marginTop: 4, opacity: 0.75 }}>{sp.blurb}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="label" style={{ margin: 0 }}>
          2 · Skill
        </h2>
        <div role="radiogroup" aria-label={`${sport.name} skill`} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {[...sport.skills, "__other"].map((k) => {
            const has3d = sport.id === "tennis" && TENNIS_LIBRARY_IDS[k];
            return (
              <button key={k} type="button" role="radio" aria-checked={skill === k} className={`pill ${skill === k ? "is-on" : ""}`} onClick={() => setSkill(k)} style={{ height: 44 }}>
                {k === "__other" ? "Other…" : k}
                {has3d && <span className="badge" style={{ height: 18, fontSize: 10, background: skill === k ? "#FFD60A" : undefined }}>3D</span>}
              </button>
            );
          })}
        </div>
        {skill === "__other" && (
          <label className="field" style={{ maxWidth: 420 }}>
            <span className="label">Which skill?</span>
            <input className="input" value={other} onChange={(e) => setOther(e.target.value)} placeholder={`e.g. ${sport.skills[0]} from a different angle`} maxLength={60} />
          </label>
        )}
        {reference && (
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            {locked
              ? "This skill's 3D reference is part of Premium — you'll still get AI feedback and your 3D reconstruction."
              : `You'll also be able to compare your attempt side by side with the 3D ${reference.name.toLowerCase()} reference.`}
          </p>
        )}
        <label className="field" style={{ maxWidth: 560 }}>
          <span className="label">What are you working on? (optional)</span>
          <input className="input" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. more power without losing control" maxLength={140} />
        </label>
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="label" style={{ margin: 0 }}>
          3 · Video{skillName ? ` — ${skillName}, attempt ${nextNumber}` : ""}
        </h2>
        <div className="soft-card" style={{ padding: 20 }}>
          <p style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 600 }}>{sport.filming}</p>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
            {RECORDING_GUIDANCE.map((g) => (
              <li key={g} style={{ display: "flex", gap: 8, fontSize: 14, lineHeight: 1.4 }}>
                <IconCheck size={18} style={{ flex: "none" }} /> {g}
              </li>
            ))}
          </ul>
        </div>
        {atLimit ? (
          <div className="dark-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <strong>You&apos;ve reached the free plan&apos;s {FREE_LIMITS.attempts} saved attempts.</strong>
            <span style={{ color: "var(--on-dark-muted)" }}>Delete an older attempt or upgrade for a larger video allowance.</span>
            <Link href="/profile#plan" className="btn btn-yellow" style={{ alignSelf: "flex-start" }}>
              See Premium
            </Link>
          </div>
        ) : (
          <VideoIngest
            processLabel="Analyze with AI coach"
            beforeProcess={() => (skillName ? null : "Choose the skill you're practising first.")}
            process={async (ctx) => {
              // 1. Pose tracking (optional: some footage, e.g. underwater, may not track)
              let motion: Motion | undefined;
              let confidence = 0;
              let issues: string[] = [];
              try {
                const r = await extractMotion(ctx.url, {
                  ...ctx,
                  onProgress: (p, stage) => ctx.onProgress(p * 0.65, stage),
                  hand,
                  implement: sport.implement === "racquet" ? "racquet" : undefined,
                });
                if (r.confidence < 0.5) {
                  // Probably tracking bystanders or noise; don't show or send it.
                  throw new FootageError("Body tracking was too unreliable on this clip to rebuild your movement in 3D.");
                }
                motion = { ...r.motion, phases: reference ? phasesFromReference(r.motion, reference.motion, s.avatar) : r.motion.phases };
                confidence = r.confidence;
                issues = r.issues;
              } catch (e) {
                if (ctx.signal.aborted || (e as Error).name === "AbortError") throw e;
                // Any tracking failure falls back to frames-only AI feedback.
                const why = e instanceof FootageError ? e.message : "Body tracking failed on this clip.";
                issues = [`3D reconstruction unavailable: ${why}`];
                setNote("Couldn't track your body in 3D — the AI coach will review the video frames instead.");
              }
              // 2. Stills for the AI coach
              ctx.onProgress(0.7, "Capturing key frames");
              const frames = await captureFrames(ctx.url, ctx.start, ctx.end, framesFor(ctx.end - ctx.start));
              // 3. AI feedback (saved even if it fails, so the attempt isn't lost)
              ctx.onProgress(-1, "AI coach is reviewing your technique", "This usually takes 20–60 seconds. Keep this tab open.");
              let analysis;
              let analysisError: string | undefined;
              try {
                analysis = await analyze(motion, frames, confidence, issues, ctx.signal);
              } catch (e) {
                if (ctx.signal.aborted) throw e; // user pressed Cancel
                analysisError = (e as Error).message;
              }
              const a = actions.addAttempt({
                skillId,
                sport: sport.id,
                skillName,
                motion,
                frames: frames.map((f) => ({ t: f.t, src: f.thumb })),
                confidence,
                issues,
                analysis,
                analysisError,
                analyzedAt: analysis ? Date.now() : undefined,
              });
              router.push(`/movements/${a.id}`);
            }}
          />
        )}
        {note && (
          <p role="status" className="muted" style={{ fontSize: 13, margin: 0 }}>
            {note}
          </p>
        )}
      </section>

      {reference && !locked && (
        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 16, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
          <span className="muted" style={{ fontSize: 14 }}>
            No footage handy?
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              const base = reference.motion.hand === hand ? reference.motion : mirrorMotion(reference.motion);
              const m = simulateAttempt(base, Date.now() % 100000);
              const phases = phasesFromReference(m, reference.motion, s.avatar);
              const a = actions.addAttempt({
                skillId,
                sport: sport.id,
                skillName,
                motion: { ...m, phases },
                confidence: overallConfidence(m),
                issues: ["Simulated sample: no video was uploaded, so there's no AI feedback for this attempt."],
                sample: true,
              });
              router.push(`/movements/${a.id}`);
            }}
          >
            Generate a simulated {skillName.toLowerCase()} attempt
          </button>
        </div>
      )}
    </main>
  );
}
