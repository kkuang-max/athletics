import { getLibraryMovement, type Category } from "./library";
import type { Motion } from "./motion";
import type { Attempt, State } from "./store";
import { getSportDef } from "./catalog";

export type Skill = {
  id: string;
  name: string;
  category: Category;
  motion: Motion;
  premium: boolean;
  custom: boolean;
  summary?: string;
  cues?: string[];
  previewPhase?: string;
};

export function resolveSkill(id: string, s: Pick<State, "references">): Skill | null {
  const lib = getLibraryMovement(id);
  if (lib)
    return {
      id: lib.id,
      name: lib.name,
      category: lib.category,
      motion: lib.motion,
      premium: lib.premium,
      custom: false,
      summary: lib.summary,
      cues: lib.cues,
      previewPhase: lib.previewPhase,
    };
  const ref = s.references.find((r) => r.id === id);
  if (ref)
    return {
      id: ref.id,
      name: ref.name,
      category: ref.category,
      motion: ref.motion,
      premium: false,
      custom: true,
      summary: "Your uploaded reference, estimated from video.",
    };
  return null;
}

export function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
export function relativeDate(ms: number) {
  const days = Math.floor((Date.now() - ms) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return formatDate(ms);
}

/** Display name of the skill an attempt practises. */
export function attemptSkillName(a: Attempt, s: Pick<State, "references">) {
  return resolveSkill(a.skillId, s)?.name ?? a.skillName ?? "Movement";
}
export function attemptSportName(a: Attempt) {
  return getSportDef(a.sport ?? "tennis")?.name ?? "Tennis";
}
