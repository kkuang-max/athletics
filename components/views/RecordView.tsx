"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LIBRARY, simulateAttempt } from "@/lib/library";
import { actions, FREE_LIMITS, overallConfidence, useStore } from "@/lib/store";
import { resolveSkill } from "@/lib/resolve";
import { phasesFromReference } from "@/lib/ingest";
import { mirrorMotion } from "@/lib/motion";
import { VideoIngest, RECORDING_GUIDANCE } from "@/components/VideoIngest";
import { IconBack, IconCheck } from "@/components/Icons";
import { Loading } from "./common";

export function RecordView() {
  const s = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const [skillId, setSkillId] = useState<string | null>(null);
  if (!s.hydrated) return <Loading />;

  const fallback = search.get("skill") ?? s.attempts[0]?.skillId ?? s.savedMovements[0] ?? "flat-serve";
  const current = skillId ?? fallback;
  const skill = resolveSkill(current, s) ?? resolveSkill("flat-serve", s)!;
  const premium = s.profile.plan === "premium";
  const atLimit = !premium && s.attempts.filter((a) => !a.sample).length >= FREE_LIMITS.attempts;
  const nextNumber = s.attempts.filter((a) => a.skillId === skill.id).reduce((m, a) => Math.max(m, a.number), 0) + 1;

  const save = (motion: typeof skill.motion, confidence: number, issues: string[]) => {
    const phases = phasesFromReference(motion, skill.motion, s.avatar);
    const a = actions.addAttempt({ skillId: skill.id, motion: { ...motion, phases }, confidence, issues });
    router.push(`/movements/${a.id}`);
  };

  return (
    <main className="page" style={{ maxWidth: 960 }}>
      <div>
        <Link href="/movements" className="back-link">
          <IconBack size={16} /> My movements
        </Link>
        <h1 className="e-x h1">Record attempt {nextNumber}</h1>
      </div>

      <div className="field" style={{ maxWidth: 420 }}>
        <label htmlFor="skill" className="label">
          What are you practising?
        </label>
        <select id="skill" className="input" value={skill.id} onChange={(e) => setSkillId(e.target.value)}>
          <optgroup label="Library">
            {LIBRARY.map((m) => (
              <option key={m.id} value={m.id} disabled={m.premium && !premium}>
                {m.name}
                {m.premium && !premium ? " (Premium)" : ""}
              </option>
            ))}
          </optgroup>
          {s.references.length > 0 && (
            <optgroup label="Your references">
              {s.references.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      <section className="soft-card" style={{ padding: 20 }}>
        <h2 className="label" style={{ margin: "0 0 10px" }}>
          Recording guidance
        </h2>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          {RECORDING_GUIDANCE.map((g) => (
            <li key={g} style={{ display: "flex", gap: 8, fontSize: 14, lineHeight: 1.4 }}>
              <IconCheck size={18} style={{ flex: "none" }} /> {g}
            </li>
          ))}
        </ul>
      </section>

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
          allowCamera
          hand={s.avatar.hand}
          implement={skill.motion.implement}
          onDone={(r) => save(r.motion, r.confidence, r.issues)}
        />
      )}

      <div style={{ borderTop: "1px solid var(--line)", paddingTop: 16, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <span className="muted" style={{ fontSize: 14 }}>
          No footage handy?
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => {
            const base = skill.motion.hand === s.avatar.hand ? skill.motion : mirrorMotion(skill.motion);
            const m = simulateAttempt(base, Date.now() % 100000);
            const issues = [`Simulated sample: no video was recorded. Part of the off arm is marked hidden to show how uncertainty looks.`];
            const phases = phasesFromReference(m, skill.motion, s.avatar);
            const a = actions.addAttempt({ skillId: skill.id, motion: { ...m, phases }, confidence: overallConfidence(m), issues, sample: true });
            router.push(`/movements/${a.id}`);
          }}
        >
          Generate a simulated attempt
        </button>
      </div>
    </main>
  );
}
