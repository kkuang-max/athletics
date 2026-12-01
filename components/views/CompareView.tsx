"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { actions, useStore } from "@/lib/store";
import { resolveSkill } from "@/lib/resolve";
import { LIBRARY } from "@/lib/library";
import { ComparisonStudio } from "@/components/ComparisonStudio";
import { Loading, NotFound } from "./common";

export function CompareView({ id }: { id: string }) {
  const s = useStore();
  const router = useRouter();
  const search = useSearchParams();
  if (!s.hydrated) return <Loading />;
  const attempt = s.attempts.find((a) => a.id === id);
  if (!attempt) return <NotFound what="attempt" href="/movements" label="My movements" />;
  const motion = attempt.motion;
  if (!motion || !resolveSkill(attempt.skillId, s))
    return <NotFound what="comparison" href={`/movements/${attempt.id}`} label="Back to attempt" />;

  // MC-01: choose what to compare against — a reference movement or an earlier attempt (PT-03).
  const vs = search.get("vs") ?? attempt.skillId;
  const vsAttempt = s.attempts.find((a) => a.id === vs && a.id !== attempt.id && a.motion);
  const skill = resolveSkill(vsAttempt ? attempt.skillId : vs, s) ?? resolveSkill(attempt.skillId, s);
  if (!skill) return <NotFound what="reference movement" href="/explore" label="Explore movements" />;

  const otherAttempts = s.attempts.filter((a) => a.skillId === attempt.skillId && a.id !== attempt.id && a.motion);
  const picker = (
    <>
      <label htmlFor="vs" className="sr-only">
        Compare against
      </label>
      <select
        id="vs"
        className="input"
        style={{ height: 40, borderRadius: 20, fontSize: 13, fontWeight: 600 }}
        value={vsAttempt ? vsAttempt.id : skill.id}
        onChange={(e) => router.replace(`/movements/${attempt.id}/compare?vs=${e.target.value}`)}
      >
        <optgroup label="Reference">
          {[...LIBRARY.filter((m) => m.category === skill.category || m.id === attempt.skillId), ...s.references].map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </optgroup>
        {otherAttempts.length > 0 && (
          <optgroup label="Your earlier attempts">
            {otherAttempts.map((a) => (
              <option key={a.id} value={a.id}>
                Attempt {a.number}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </>
  );

  const pct = Math.round(attempt.confidence * 100);
  return (
    <ComparisonStudio
      key={vs}
      back={{ href: `/movements/${attempt.id}`, label: `Attempt ${attempt.number}` }}
      avatar={s.avatar}
      you={{
        motion,
        title: `You · #${attempt.number}`,
        subtitle: `${motion.source === "estimated" ? "Estimated from video" : "Recorded"} · ${pct}%`,
        mirrorToAvatar: false,
      }}
      other={
        vsAttempt
          ? {
              kind: "attempt",
              motion: vsAttempt.motion!,
              title: `You · #${vsAttempt.number}`,
              subtitle: `Earlier attempt · ${Math.round(vsAttempt.confidence * 100)}%`,
              mirrorToAvatar: false,
            }
          : {
              kind: "reference",
              motion: skill.motion,
              title: "Reference",
              subtitle: `${skill.name} · retargeted to you`,
              mirrorToAvatar: true,
            }
      }
      initialPhase={resolveSkill(attempt.skillId, s)?.previewPhase}
      referencePicker={picker}
      onAddNote={(text, ctx) => actions.addNote(attempt.id, { text, t: ctx.t, phase: ctx.phase })}
      practiceHref={`/movements/upload?skill=${attempt.skillId}`}
    />
  );
}
