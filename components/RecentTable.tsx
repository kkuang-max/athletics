"use client";

import Link from "next/link";
import type { Attempt, State } from "@/lib/store";
import { movementFor, getSportDef } from "@/lib/catalog";
import { boneLengths } from "@/lib/skeleton";
import { retargetMotion } from "@/lib/motion";
import { VERDICT_LABEL } from "@/lib/coach";
import { MiniFigure } from "./Figure";
import type { Job } from "@/lib/job";

export function findingsLine(a: Attempt): string {
  const ms = a.measures ?? [];
  const out = ms.filter((m) => m.status === "below" || m.status === "above").length;
  const inR = ms.filter((m) => m.status === "within").length;
  if (out || inR) return [out ? `${out} to work on` : null, inR ? `${inR} in range` : null].filter(Boolean).join(" · ");
  if (a.analysis) return a.analysis.verdict === "cannot_assess" ? `Couldn't assess: ${a.analysis.headline}` : `AI coach: ${VERDICT_LABEL[a.analysis.verdict]} · ${a.analysis.fixes.length} to work on`;
  if (a.footage?.length) return `Footage check: ${a.footage[0].title.toLowerCase()}`;
  if (a.analysisError) return "AI feedback failed";
  return ms.length ? `${ms.length} measured` : "Sample data";
}

export function needsNewVideo(a: Attempt) {
  return !a.sample && !a.motion && (!a.analysis || a.analysis.verdict === "cannot_assess");
}

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "2-digit" });

export function RecentTable({ s, attempts, job }: { s: Pick<State, "avatar">; attempts: Attempt[]; job?: Job | null }) {
  const bl = boneLengths(s.avatar);
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="data-table" style={{ minWidth: 640 }}>
        <thead>
          <tr>
            <th>Movement</th>
            <th>Date</th>
            <th>Findings</th>
            <th>Status</th>
            <th>
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {job?.status === "running" && (
            <tr>
              <td>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ width: 40, height: 40, borderRadius: 20, background: "var(--soft)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <span className="spinner" aria-hidden="true" />
                  </span>
                  <span>
                    <div style={{ fontWeight: 500 }}>{job.movement.name}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {getSportDef(job.movement.sport)?.name}
                    </div>
                  </span>
                </div>
              </td>
              <td className="e-n" style={{ fontSize: 16 }}>
                Today
              </td>
              <td>{job.steps.find((x) => x.state === "active")?.title ?? "Working"}…</td>
              <td style={{ fontWeight: 600 }}>Analysing…</td>
              <td style={{ textAlign: "right" }}>
                <Link href="/analyze/processing" style={{ fontWeight: 600 }}>
                  View
                </Link>
              </td>
            </tr>
          )}
          {attempts.map((a) => {
            const mv = movementFor(a.movementId ?? a.skillId, a.sport, a.skillName);
            const rt = a.motion ? retargetMotion(a.motion, s.avatar, { matchHand: false }) : null;
            const mid = rt ? rt.poses[Math.floor(rt.poses.length * 0.45)] : null;
            const thumb = a.frames?.[Math.floor((a.frames.length - 1) / 2)]?.src;
            const bad = needsNewVideo(a);
            return (
              <tr key={a.id}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className="stage" style={{ width: 40, height: 40, borderRadius: 20, flex: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {rt && mid ? (
                        <MiniFigure pose={mid} hand={rt.hand} height={bl.height} width={30} h={36} racquet={false} dark />
                      ) : thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : null}
                    </span>
                    <span>
                      <div style={{ fontWeight: 500 }}>
                        {mv?.name ?? a.skillName ?? "Movement"} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>#{a.number}</span>
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {getSportDef(a.sport ?? mv?.sport ?? "tennis")?.name}
                        {a.sample ? " · sample" : ""}
                      </div>
                    </span>
                  </div>
                </td>
                <td className="e-n" style={{ fontSize: 16, whiteSpace: "nowrap" }}>
                  {date(a.createdAt)}
                </td>
                <td style={{ fontSize: 14 }}>{findingsLine(a)}</td>
                <td style={{ fontSize: 13, fontWeight: 600, color: bad ? "#C2410C" : "var(--ink)", whiteSpace: "nowrap" }}>{bad ? "Needs new video" : "Report ready"}</td>
                <td style={{ textAlign: "right" }}>
                  <Link href={`/movements/${a.id}/report`} style={{ fontWeight: 600 }}>
                    Open
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
