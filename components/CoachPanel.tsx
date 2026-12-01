"use client";

import { useState } from "react";
import { VERDICT_LABEL, type CoachAnalysis } from "@/lib/coach";
import { IconWarn } from "./Icons";

const VERDICT_STYLE: Record<CoachAnalysis["verdict"], { bg: string; fg: string }> = {
  accurate: { bg: "#C9F0E0", fg: "#0B5D3B" },
  mostly_accurate: { bg: "#FFE98A", fg: "#5C4A00" },
  needs_work: { bg: "#FFD9C2", fg: "#8A3300" },
  cannot_assess: { bg: "#E6E2EF", fg: "#140B2B" },
};
const PRIORITY_LABEL = { high: "High priority", medium: "Medium", low: "Nice to have" } as const;

/** AI coach feedback: verdict, accuracy, strengths and prioritised fixes. */
export function CoachPanel({
  analysis,
  error,
  frames,
  onRetry,
  onJump,
  sample,
}: {
  analysis?: CoachAnalysis;
  error?: string;
  frames?: { t: number; src: string }[];
  onRetry?: () => Promise<void>;
  onJump?: (t: number) => void;
  sample?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [retryError, setRetryError] = useState("");
  const retry = async () => {
    if (!onRetry) return;
    setBusy(true);
    setRetryError("");
    try {
      await onRetry();
    } catch (e) {
      setRetryError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const retryButton = onRetry && (
    <button type="button" className="btn btn-sm btn-ghost" onClick={retry} disabled={busy}>
      {busy ? "AI coach is reviewing…" : analysis ? "Re-run analysis" : "Get AI feedback"}
    </button>
  );

  if (!analysis)
    return (
      <section className="card" aria-labelledby="coach-h" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h2 id="coach-h" className="eyebrow" style={{ margin: 0, color: "var(--muted)" }}>
          AI COACH
        </h2>
        {sample ? (
          <p style={{ margin: 0, fontSize: 14 }}>This is simulated sample data, so there&apos;s no video for the AI coach to review. Upload a real clip to get feedback.</p>
        ) : (
          <div role={error ? "alert" : undefined} style={{ display: "flex", gap: 10, fontSize: 14, lineHeight: 1.45 }}>
            {error && <IconWarn size={20} stroke="#FF7A2F" style={{ flex: "none" }} />}
            <span>{error ? `AI feedback failed: ${error}` : "No AI feedback yet for this attempt."}</span>
          </div>
        )}
        {!sample && retryButton && <div>{retryButton}</div>}
        {retryError && (
          <div role="alert" style={{ color: "#b3261e", fontSize: 13 }}>
            {retryError}
          </div>
        )}
      </section>
    );

  const v = VERDICT_STYLE[analysis.verdict];
  return (
    <section className="card" aria-labelledby="coach-h" style={{ display: "flex", flexDirection: "column", gap: 18, padding: 24 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center" }}>
        <div
          role="img"
          aria-label={`Technique accuracy estimate ${analysis.accuracy} out of 100`}
          style={{
            width: 96,
            height: 96,
            borderRadius: 48,
            flex: "none",
            background: `conic-gradient(var(--ink) ${analysis.accuracy * 3.6}deg, var(--track) 0)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ width: 76, height: 76, borderRadius: 38, background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <span className="e-n" style={{ fontSize: 32, lineHeight: 1 }}>
              {analysis.verdict === "cannot_assess" ? "—" : analysis.accuracy}
            </span>
            <span style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)" }}>ACCURACY</span>
          </div>
        </div>
        <div style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <h2 id="coach-h" className="eyebrow" style={{ margin: 0, color: "var(--muted)" }}>
              AI COACH
            </h2>
            <span className="badge" style={{ background: v.bg, color: v.fg }}>
              {VERDICT_LABEL[analysis.verdict].toUpperCase()}
            </span>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.25 }}>{analysis.headline}</div>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{analysis.summary}</p>
          {analysis.skill_window && (
            <span className="muted" style={{ fontSize: 13 }}>
              Skill seen at {analysis.skill_window.start.toFixed(1)}–{analysis.skill_window.end.toFixed(1)}s of the analysed clip
              {onJump && (
                <>
                  {" · "}
                  <button type="button" onClick={() => onJump(analysis.skill_window!.start)} style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", color: "inherit", fontSize: 13 }}>
                    jump there
                  </button>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {analysis.strengths.length > 0 && (
        <div>
          <h3 className="label" style={{ margin: "0 0 8px" }}>
            What&apos;s working
          </h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6, listStyle: "disc" }}>
            {analysis.strengths.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}

      {analysis.fixes.length > 0 && (
        <div>
          <h3 className="label" style={{ margin: "0 0 10px" }}>
            What to fix
          </h3>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
            {analysis.fixes.map((f, i) => {
              const fr = f.frame && frames?.[f.frame - 1];
              return (
                <li key={i} className="soft-card" style={{ display: "flex", flexDirection: "column", gap: 8, padding: 18 }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <span className="e-n" style={{ fontSize: 28, lineHeight: 1, flex: "none" }}>
                      {i + 1}
                    </span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>{f.title}</div>
                      <span className={`badge ${f.priority === "high" ? "badge-dark" : ""}`} style={{ marginTop: 4 }}>
                        {PRIORITY_LABEL[f.priority]}
                      </span>
                    </div>
                    {fr && (
                      <button
                        type="button"
                        onClick={() => onJump?.(fr.t)}
                        disabled={!onJump}
                        aria-label={`Frame ${f.frame}${onJump ? ", jump to this moment" : ""}`}
                        style={{ border: 0, padding: 0, background: "none", flex: "none", cursor: onJump ? "pointer" : "default", opacity: 1 }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={fr.src} alt="" width={72} style={{ borderRadius: 10, display: "block" }} />
                      </button>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                    <strong>We saw:</strong> {f.observed}
                  </p>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                    <strong>Why it matters:</strong> {f.why}
                  </p>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                    <strong>Try this:</strong> {f.how_to_fix}
                  </p>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                    <strong>Drill:</strong> {f.drill}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {(analysis.footage_feedback || analysis.safety_note) && (
        <div style={{ display: "grid", gap: 8, fontSize: 13, lineHeight: 1.5 }}>
          {analysis.footage_feedback && (
            <p style={{ margin: 0 }}>
              <strong>Filming tip:</strong> {analysis.footage_feedback}
            </p>
          )}
          {analysis.safety_note && (
            <p style={{ margin: 0 }}>
              <strong>Safety:</strong> {analysis.safety_note}
            </p>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <span className="muted" style={{ fontSize: 12, flex: "1 1 300px" }}>
          AI feedback is generated from a few frames of your video and estimated joint data. It can be wrong — use it alongside how
          the movement feels, and a coach for anything new or high-risk.
        </span>
        {retryButton}
      </div>
      {retryError && (
        <div role="alert" style={{ color: "#b3261e", fontSize: 13 }}>
          {retryError}
        </div>
      )}
    </section>
  );
}
