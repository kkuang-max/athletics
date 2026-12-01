"use client";

import Link from "next/link";
import type { MeasureResult, MeasureStatus } from "@/lib/measures";

export const FLOW_STEPS = ["Sport", "Video", "Analysis", "Technique", "Compare", "Report"] as const;
export const RED = "#C2410C";

/** The six-step analysis progress bar. Done steps link back when an href is known. */
export function Stepper({ current, hrefs = {} }: { current: number; hrefs?: Partial<Record<number, string>> }) {
  return (
    <nav aria-label="Analysis progress" className="stepper">
      <ol>
        {FLOW_STEPS.map((name, i) => {
          const done = i < current;
          const now = i === current;
          const href = hrefs[i];
          const dot = (
            <span className={`stepper-dot ${done ? "done" : now ? "now" : ""}`}>
              {done ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#140B2B" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12l5 5 9-10" />
                </svg>
              ) : (
                <span style={{ fontSize: 12, fontWeight: 700 }}>{i + 1}</span>
              )}
            </span>
          );
          const label = (
            <>
              {dot}
              {name}
              {done && <span className="sr-only"> (done)</span>}
            </>
          );
          return (
            <li key={name} style={{ display: "contents" }}>
              {i > 0 && <span aria-hidden="true" className={`stepper-line ${i <= current ? "on" : ""}`} />}
              <span className={`stepper-item ${now ? "now" : done ? "done" : ""}`} aria-current={now ? "step" : undefined}>
                {href && !now ? (
                  <Link href={href} style={{ display: "contents", textDecoration: "none", color: "inherit" }}>
                    {label}
                  </Link>
                ) : (
                  label
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageTitle({ title, lead, right }: { title: string; lead?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "12px 24px" }}>
      <div style={{ flex: "1 1 520px" }}>
        <h1 className="e-x" style={{ margin: 0, fontSize: "clamp(38px, 6vw, 52px)", lineHeight: 0.92 }}>
          {title}
        </h1>
        {lead && <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--muted)", lineHeight: 1.5, maxWidth: 720 }}>{lead}</p>}
      </div>
      {right}
    </div>
  );
}

export function StageChips({ stages, current, onPick }: { stages: string[]; current: string; onPick: (s: string) => void }) {
  return (
    <div role="tablist" aria-label="Stages" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
      {stages.map((s) => (
        <button key={s} type="button" role="tab" aria-selected={s === current} className="stage-chip" onClick={() => onPick(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}

export const statusText = (s: MeasureStatus) => (s === "below" ? "Below range" : s === "above" ? "Above range" : s === "within" ? "Within range" : "No published range");

export function RangeBar({ value, range }: { value: number; range: { lo: number; hi: number } | null }) {
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / 180) * 100))}%`;
  const out = range && (value < range.lo || value > range.hi);
  return (
    <div style={{ position: "relative", height: 18 }} aria-hidden="true">
      <span style={{ position: "absolute", left: 0, right: 0, top: 8, height: 2, background: "#E6E2EF" }} />
      {range && (
        <span
          style={{
            position: "absolute",
            left: pct(range.lo),
            width: `calc(${pct(range.hi)} - ${pct(range.lo)})`,
            top: 5,
            height: 8,
            borderRadius: 4,
            background: "rgba(31,111,235,0.22)",
            border: "1px solid #2F5FD0",
            boxSizing: "border-box",
          }}
        />
      )}
      <span
        style={{
          position: "absolute",
          left: pct(value),
          top: 1,
          width: 16,
          height: 16,
          marginLeft: -8,
          borderRadius: 8,
          background: out ? RED : "#140B2B",
          border: "2px solid #fff",
          boxSizing: "border-box",
        }}
      />
    </div>
  );
}

export function MeasureRow({ m, showBar = true }: { m: MeasureResult; showBar?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "16px 0", borderBottom: "1px solid var(--line)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{m.label}</div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>{m.sub}</div>
        </div>
        <span className="e-n" style={{ fontSize: 30, lineHeight: 1 }}>
          {m.value}°
        </span>
      </div>
      {showBar && <RangeBar value={m.value} range={m.range} />}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12, color: "var(--muted)", flexWrap: "wrap" }}>
        <span>
          {m.range ? `Reported range ${m.range.lo}–${m.range.hi}° · ` : ""}
          <strong style={{ color: m.status === "below" || m.status === "above" ? RED : "var(--ink)", fontWeight: 600 }}>{statusText(m.status)}</strong>
        </span>
        <span>Confidence {Math.round(m.conf * 100)}%</span>
      </div>
    </div>
  );
}
