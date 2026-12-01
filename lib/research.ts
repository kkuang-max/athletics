import type { MeasureKey } from "./catalog";

/**
 * Published reference ranges. Only values we could verify against the source
 * are listed. Ranges are mean ± 1 SD of pooled data: they describe common
 * patterns across players, not a target for every body.
 */

export type Source = { id: string; short: string; full: string; url: string };

export const SOURCES: Record<string, Source> = {
  kovacs2011: {
    id: "kovacs2011",
    short: "Kovacs & Ellenbecker, 2011",
    full: "Kovacs M, Ellenbecker T. An 8-stage model for evaluating the tennis serve. Sports Health. 2011;3(6):504–513.",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3445225",
  },
  jacquier2024: {
    id: "jacquier2024",
    short: "Jacquier-Bret & Gorce, 2024",
    full: "Jacquier-Bret J, Gorce P. Kinematics characteristics of key point of interest during tennis serve among tennis players: a systematic review and meta-analysis. Front Sports Act Living. 2024;6:1432030.",
    url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11260724/",
  },
  hornestam2021: {
    id: "hornestam2021",
    short: "Hornestam et al., 2021",
    full: "Hornestam JF, et al. The effects of knee flexion on tennis serve performance of intermediate level tennis players. Sensors. 2021;21(16):5254.",
    url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8398391/",
  },
};

export type ReferenceRange = {
  lo: number;
  hi: number;
  /** e.g. "64.5 ± 9.7° (pooled mean ± SD)" */
  note: string;
  sources: string[];
  /** Plain-language context for the technique screen. */
  context: string;
  below: { change: string; practice: string };
  above: { change: string; practice: string };
  within: string;
};

const SERVE: Partial<Record<MeasureKey, ReferenceRange>> = {
  frontKneeFlex: {
    lo: 55,
    hi: 74,
    note: "64.5 ± 9.7° at the trophy position (pooled mean ± SD)",
    sources: ["jacquier2024", "hornestam2021"],
    context:
      "Front knee flexion at the trophy position pooled to 64.5 ± 9.7° across studies. In one comparison, players who bent less (about 56°) produced lower racket speed than those who bent more (about 75°).",
    below: { change: "Sink lower into the loading stage before driving up.", practice: "Shadow serves pausing at the lowest point · 3 × 8" },
    above: { change: "You're bending more than most measured servers; check you can still drive up quickly.", practice: "Serves from a slightly taller trophy position · 2 × 8" },
    within: "No change needed. Keep this as you work on the rest.",
  },
  trunkIncl: {
    lo: 18,
    hi: 32,
    note: "25.0 ± 7.1° at the trophy position (pooled mean ± SD)",
    sources: ["jacquier2024"],
    context: "Trunk inclination at the trophy position pooled to 25.0 ± 7.1°, one of the most-studied serve measures.",
    below: { change: "Let the trunk tilt a little more as the knees bend, so the hitting shoulder drops below the tossing shoulder.", practice: "Trophy holds with a slight sideways lean, mirror check · 3 × 20 s" },
    above: { change: "Your trunk leans more than most measured servers; keep the toss slightly more in front so you don't have to arch to reach it.", practice: "Toss-and-catch drill, ball landing just inside the baseline · 2 × 10" },
    within: "No change needed. Keep this as you adjust the others.",
  },
  shoulderElev: {
    lo: 94,
    hi: 128,
    note: "110.7 ± 16.9° at ball impact (pooled mean ± SD)",
    sources: ["jacquier2024"],
    context: "Shoulder elevation of the hitting arm at ball impact pooled to 110.7 ± 16.9°.",
    below: { change: "Reach up more at contact: hit at full stretch rather than with the arm still low.", practice: "Serve to a high target on a fence, contact at full reach · 3 × 8" },
    above: { change: "Your arm is more vertical than most measured servers at impact; that's not necessarily a problem if contact feels comfortable.", practice: "—" },
    within: "No change needed.",
  },
  elbowFlex: {
    lo: 14,
    hi: 46,
    note: "30.1 ± 15.9° at ball impact (pooled mean ± SD)",
    sources: ["jacquier2024"],
    context: "Elbow flexion of the hitting arm at ball impact pooled to 30.1 ± 15.9°, so the arm is nearly but not fully straight.",
    below: { change: "The arm is very straight at impact; that's at the edge of what's measured and usually fine.", practice: "—" },
    above: { change: "Your hitting arm is still noticeably bent at impact: extend up through the ball.", practice: "Shadow serves finishing with a full reach to a target overhead · 3 × 10" },
    within: "No change needed. Keep this as you adjust the others.",
  },
};

/** Reference range for a movement's measure, or null when none is on file. */
export function rangeFor(movementId: string, key: MeasureKey): ReferenceRange | null {
  if (/^tennis:(flat|kick|slice)-serve$/.test(movementId)) return SERVE[key] ?? null;
  return null;
}

export function sourcesFor(movementId: string): Source[] {
  const ids = new Set<string>();
  if (movementId.startsWith("tennis:") && movementId.endsWith("-serve")) ids.add("kovacs2011");
  for (const r of Object.values(/serve$/.test(movementId) ? SERVE : {})) r?.sources.forEach((s) => ids.add(s));
  return [...ids].map((id) => SOURCES[id]);
}
