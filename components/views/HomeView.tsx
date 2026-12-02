"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { actions, useStore, type Attempt } from "@/lib/store";
import { movementFor, getSportDef, getModel } from "@/lib/catalog";
import { rangeFor } from "@/lib/research";
import { boneLengths } from "@/lib/skeleton";
import { poseAt, retargetMotion } from "@/lib/motion";
import { getLibraryMovement } from "@/lib/library";
import { useJob } from "@/lib/job";
import { Figure } from "@/components/Figure";
import { RecentTable } from "@/components/RecentTable";
import { IconUpload } from "@/components/Icons";
import { Loading } from "./common";

const shortDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toUpperCase();

export function HomeView() {
  const s = useStore();
  const router = useRouter();
  const job = useJob();
  const sorted = useMemo(() => [...s.attempts].sort((a, b) => b.createdAt - a.createdAt), [s.attempts]);
  if (!s.hydrated) return <Loading />;
  const latest = sorted[0];

  return (
    <main className="flow-page" style={{ gap: 32 }}>
      <div>
        <h1 className="e-x" style={{ margin: 0, fontSize: "clamp(40px, 6vw, 56px)", lineHeight: 0.92 }}>
          {sorted.length ? "Welcome back" : "See it before you do it"}
        </h1>
        <p className="muted" style={{ margin: "8px 0 0", fontSize: 15 }}>
          {sorted.length
            ? "Your latest report, what you're working on, and everything you've analysed."
            : "See a movement on your own body model, practise one change, and track your progress across attempts."}
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        <section style={{ flex: "2 1 560px", minWidth: 0 }}>{latest ? <LatestCard a={latest} /> : <EmptyHero onSamples={() => router.push(`/movements/${actions.loadSamples()}/report`)} />}</section>
        <aside style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 18 }}>
          <Link href="/analyze" className="new-card">
            <span style={{ width: 52, height: 52, borderRadius: 26, background: "#FFD60A", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <IconUpload size={20} />
            </span>
            <span className="e-x" style={{ fontSize: 30 }}>
              New analysis
            </span>
            <span className="muted" style={{ fontSize: 14 }}>
              Upload a clip. Side-on, whole body, 60 fps works best.
            </span>
          </Link>
          <FocusCard attempts={sorted} />
          <Link href="/progress" className="btn btn-outline">Visualize my improvement</Link>
        </aside>
      </div>

      {!s.profile.onboarded && (
        <div className="soft-card" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 300px", fontSize: 14 }}>Tell us your sports and body measurements so models are built to your proportions.</span>
          <Link href="/onboarding" className="btn btn-sm">
            Set up profile
          </Link>
        </div>
      )}

      {(sorted.length > 0 || job?.status === "running") && (
        <section>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
            <h2 className="e-x" style={{ fontSize: 34, margin: 0 }}>
              Recent analyses
            </h2>
            <Link href="/movements" style={{ fontWeight: 600, fontSize: 14 }}>
              All {sorted.length}
            </Link>
          </div>
          <RecentTable s={s} attempts={sorted.slice(0, 5)} job={job} />
        </section>
      )}
    </main>
  );
}

function LatestCard({ a }: { a: Attempt }) {
  const s = useStore();
  const mv = movementFor(a.movementId ?? a.skillId, a.sport, a.skillName);
  const bl = boneLengths(s.avatar);
  const lib = mv && mv.sport !== "swimming" ? getModel(mv) : null;
  const hand = a.motion?.hand ?? s.avatar.hand;
  const ms = a.measures ?? [];
  const key = ms.find((m) => m.status === "below" || m.status === "above") ?? ms[0];
  const you = a.motion ? retargetMotion(a.motion, { ...s.avatar, hand }, { matchHand: false }) : null;
  const model = lib ? retargetMotion(lib.motion, { ...s.avatar, hand }, { matchHand: true }) : null;
  const modelT = lib?.motion.phases.find((p) => p.name === key?.stage)?.t ?? 0;
  const bullets: { text: string; bad: boolean }[] = ms.length
    ? [...ms]
        .sort((x, y) => Number(y.status === "below" || y.status === "above") - Number(x.status === "below" || x.status === "above"))
        .slice(0, 3)
        .map((m) => {
          const r = rangeFor(mv?.id ?? "", m.key);
          const bad = m.status === "below" || m.status === "above";
          return { bad, text: bad ? `${m.label} is ${m.status} the reported range` : r ? `${m.label} is within range` : `${m.label}: ${m.value}°` };
        })
    : (a.analysis?.fixes ?? []).slice(0, 3).map((f) => ({ text: f.title, bad: true }));
  return (
    <div className="stage" style={{ height: 436, borderRadius: 28, display: "flex" }}>
      <div style={{ position: "relative", zIndex: 1, padding: 32, display: "flex", flexDirection: "column", justifyContent: "space-between", maxWidth: "56%", minWidth: 0 }}>
        <div>
          <div className="eyebrow" style={{ color: "#FFD60A" }}>
            LATEST REPORT · {shortDate(a.createdAt)}
          </div>
          <div className="e-x" style={{ fontSize: 48, lineHeight: 0.95, marginTop: 14 }}>
            {getSportDef(mv?.sport ?? a.sport ?? "tennis")?.name}
            <br />
            {mv?.name ?? a.skillName}
          </div>
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10, fontSize: 15 }}>
          {bullets.map((b) => (
            <li key={b.text} style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: b.bad ? "#FF7A2F" : "transparent", border: b.bad ? 0 : "2px solid #fff", flex: "none" }} />
              {b.text}
              <span className="sr-only">{b.bad ? " (to work on)" : " (fine)"}</span>
            </li>
          ))}
          {!bullets.length && <li className="muted">{a.analysisError ? "AI feedback failed. Open the report to retry." : "Open the report for details."}</li>}
        </ul>
        <div>
          <Link href={`/movements/${a.id}/report`} className="btn btn-yellow">
            Open report
          </Link>
        </div>
      </div>
      <svg viewBox={`-10 ${284 - bl.height * 1.3} 420 ${bl.height * 1.3 + 20}`} preserveAspectRatio="xMaxYMax meet" style={{ position: "absolute", right: 16, bottom: 10, width: "46%", height: "84%" }} aria-hidden="true">
        {you && a.motion && (
          <g transform="translate(20 0)">
            <ellipse cx="100" cy="284" rx="56" ry="9" fill="none" stroke="#B7A9E0" strokeOpacity="0.5" />
            <Figure pose={poseAt(you.poses, a.motion.fps, key?.t ?? 0)} hand={hand} height={bl.height} variant="you" racquet={!!a.motion.implement} />
          </g>
        )}
        {model && lib && (
          <g transform="translate(200 0)">
            <ellipse cx="100" cy="284" rx="40" ry="6" fill="#000" opacity="0.2" />
            <Figure pose={poseAt(model.poses, lib.motion.fps, modelT)} hand={model.hand} height={bl.height} variant="mannequin" implement={lib.motion.implement} />
          </g>
        )}
      </svg>
    </div>
  );
}

function FocusCard({ attempts }: { attempts: Attempt[] }) {
  const s = useStore();
  const latest = attempts[0];
  const focus =
    s.profile.focus ??
    (() => {
      const m = latest?.measures?.find((x) => x.status === "below" || x.status === "above");
      return m && latest ? { movementId: latest.movementId ?? "", key: m.key, label: m.label, setAt: 0 } : undefined;
    })();
  if (!focus)
    return (
      <div className="soft-card" style={{ padding: 24, borderRadius: 28 }}>
        <div className="eyebrow muted">CURRENT FOCUS</div>
        <p style={{ fontSize: 15, margin: "8px 0 0" }}>Analyse a movement and set a focus from your progress page. It&apos;ll be tracked here across attempts.</p>
      </div>
    );
  const series = attempts
    .filter((a) => (a.movementId ?? "") === focus.movementId || (!focus.movementId && a === latest))
    .map((a) => ({ a, m: a.measures?.find((x) => x.key === focus.key) }))
    .filter((x) => x.m)
    .slice(0, 4)
    .reverse();
  const last = series[series.length - 1]?.m;
  const range = last?.range;
  const max = Math.max(...series.map((x) => x.m!.value), range?.hi ?? 0, 1);
  return (
    <div className="soft-card" style={{ padding: 24, borderRadius: 28, display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="eyebrow muted">{s.profile.focus ? "CURRENT FOCUS" : "SUGGESTED FOCUS"}</div>
      <div style={{ fontSize: 17, fontWeight: 600 }}>
        {last?.status === "below" ? "More" : last?.status === "above" ? "Less" : ""} {focus.label.toLowerCase()} {last ? `in the ${last.stage.toLowerCase()} stage` : ""}
      </div>
      {last && (
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <span className="e-n" style={{ fontSize: 44, lineHeight: 1 }}>
            {last.value}°
          </span>
          <span className="muted" style={{ fontSize: 13 }}>
            last measured{range ? ` · reported range ${range.lo}–${range.hi}°` : ""}
          </span>
        </div>
      )}
      {series.length > 0 && (
        <div style={{ display: "flex", gap: 4, alignItems: "flex-end", height: 64 }} role="img" aria-label={`${focus.label} over your last ${series.length} attempts: ${series.map((x) => x.m!.value + "°").join(", ")}`}>
          {series.map((x, i) => (
            <div key={x.a.id} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <div style={{ width: "100%", height: Math.max(10, (x.m!.value / max) * 40), borderRadius: 8, background: i === series.length - 1 ? "var(--ink)" : "#E3E0EA" }} />
              <span className="e-n" style={{ fontSize: 13 }}>
                {x.m!.value}°
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyHero({ onSamples }: { onSamples: () => void }) {
  const s = useStore();
  const lib = getLibraryMovement("flat-serve")!;
  const bl = boneLengths(s.avatar);
  const model = retargetMotion(lib.motion, s.avatar, { matchHand: true });
  return (
    <div className="stage" style={{ height: 436, borderRadius: 28, display: "flex" }}>
      <div style={{ position: "relative", zIndex: 1, padding: 32, display: "flex", flexDirection: "column", justifyContent: "space-between", maxWidth: "58%" }}>
        <div>
          <div className="eyebrow" style={{ color: "#FFD60A" }}>
            START HERE
          </div>
          <div className="e-x" style={{ fontSize: 48, lineHeight: 0.95, marginTop: 14 }}>
            Your first
            <br />
            analysis
          </div>
          <p style={{ fontSize: 15, opacity: 0.85, lineHeight: 1.5 }}>Pick a sport and movement, upload a clip, and get a report with measured angles, research ranges and drills.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/analyze" className="btn btn-yellow">
            New analysis
          </Link>
          <button type="button" className="btn" style={{ background: "rgba(255,255,255,.14)" }} onClick={onSamples}>
            See a sample report
          </button>
        </div>
      </div>
      <svg viewBox={`-20 ${284 - bl.height * 1.3} 240 ${bl.height * 1.3 + 20}`} preserveAspectRatio="xMaxYMax meet" style={{ position: "absolute", right: 24, bottom: 10, width: "45%", height: "88%" }} aria-hidden="true">
        <ellipse cx="100" cy="284" rx="40" ry="6" fill="#000" opacity="0.2" />
        <Figure pose={poseAt(model.poses, lib.motion.fps, lib.motion.phases.find((p) => p.name === "Cocking")?.t ?? 1)} hand={model.hand} height={bl.height} variant="mannequin" racquet />
      </svg>
    </div>
  );
}
