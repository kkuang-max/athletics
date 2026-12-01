"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_AVATAR, type Avatar } from "./skeleton";
import { mirrorMotion, type Motion } from "./motion";
import { sampleServeAttempt, type Category } from "./library";
import type { CoachAnalysis } from "./coach";

/**
 * Local-first persistence. Everything lives in this browser's localStorage:
 * recordings never leave the device (videos are not stored at all, only the
 * extracted motion). Profile → Privacy offers export and deletion.
 */

export type Note = { id: string; text: string; t?: number; phase?: string; createdAt: number };

export type Attempt = {
  id: string;
  /**
   * Library movement id or custom reference id when a 3D reference exists,
   * otherwise `${sportId}:${skill-slug}`.
   */
  skillId: string;
  sport?: string;
  skillName?: string;
  number: number;
  createdAt: number;
  /** Reconstructed 3D motion; absent when pose estimation couldn't track the athlete. */
  motion?: Motion;
  /** Small stills from the clip (kept for the AI coach and the history list). */
  frames?: { t: number; src: string }[];
  analysis?: CoachAnalysis;
  analysisError?: string;
  analyzedAt?: number;
  /** Overall reconstruction confidence 0..1. */
  confidence: number;
  issues: string[];
  notes: Note[];
  sample?: boolean;
};

export type CustomReference = {
  id: string;
  name: string;
  category: Category;
  createdAt: number;
  motion: Motion;
};

export type Goal = { id: string; text: string; skillId?: string; done: boolean; createdAt: number };

export type Profile = {
  onboarded: boolean;
  sport: string;
  experience: string;
  goals: string[];
  plan: "free" | "premium";
  defaultSpeed: number;
  avatarSaved: boolean;
};

export type State = {
  version: 1;
  profile: Profile;
  avatar: Avatar;
  attempts: Attempt[];
  references: CustomReference[];
  savedMovements: string[];
  techniqueGoals: Goal[];
};

const KEY = "motionmirror:v1";

export const INITIAL_STATE: State = {
  version: 1,
  profile: {
    onboarded: false,
    sport: "tennis",
    experience: "",
    goals: [],
    plan: "free",
    defaultSpeed: 0.5,
    avatarSaved: false,
  },
  avatar: DEFAULT_AVATAR,
  attempts: [],
  references: [],
  savedMovements: [],
  techniqueGoals: [],
};

export const FREE_LIMITS = { attempts: 10, references: 1 };

let state: State = INITIAL_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>;
      state = {
        ...INITIAL_STATE,
        ...parsed,
        profile: {
          ...INITIAL_STATE.profile,
          ...parsed.profile,
          sport: (parsed.profile?.sport ?? "tennis").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        },
        avatar: { ...DEFAULT_AVATAR, ...parsed.avatar },
      };
    }
  } catch {
    // corrupted or blocked storage: start fresh in memory
  }
}

function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Quota exceeded or storage blocked; keep working in memory.
  }
}

export function getState() {
  load();
  return state;
}

export function setState(fn: (s: State) => State) {
  load();
  state = fn(state);
  persist();
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      loaded = false;
      load();
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

const serverSnapshot = () => INITIAL_STATE;
const hydratedSub = () => () => {};

/** Read the whole store. `hydrated` is false during SSR / first paint. */
export function useStore(): State & { hydrated: boolean } {
  const s = useSyncExternalStore(subscribe, getState, serverSnapshot);
  const hydrated = useSyncExternalStore(hydratedSub, () => true, () => false);
  return { ...s, hydrated };
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// ---------- actions ----------
export const actions = {
  updateProfile(p: Partial<Profile>) {
    setState((s) => ({ ...s, profile: { ...s.profile, ...p } }));
  },
  saveAvatar(a: Avatar) {
    setState((s) => ({ ...s, avatar: a, profile: { ...s.profile, avatarSaved: true } }));
  },
  toggleSaved(id: string) {
    setState((s) => ({
      ...s,
      savedMovements: s.savedMovements.includes(id)
        ? s.savedMovements.filter((x) => x !== id)
        : [id, ...s.savedMovements],
    }));
  },
  addAttempt(a: Omit<Attempt, "id" | "number" | "createdAt" | "notes"> & { createdAt?: number }): Attempt {
    const s = getState();
    const number = s.attempts.filter((x) => x.skillId === a.skillId).reduce((m, x) => Math.max(m, x.number), 0) + 1;
    const attempt: Attempt = { notes: [], createdAt: Date.now(), ...a, id: uid(), number };
    setState((st) => ({ ...st, attempts: [attempt, ...st.attempts] }));
    return attempt;
  },
  setAnalysis(id: string, result: { analysis: CoachAnalysis } | { error: string }) {
    setState((s) => ({
      ...s,
      attempts: s.attempts.map((a) =>
        a.id === id
          ? "analysis" in result
            ? { ...a, analysis: result.analysis, analysisError: undefined, analyzedAt: Date.now() }
            : { ...a, analysisError: result.error }
          : a,
      ),
    }));
  },
  deleteAttempt(id: string) {
    setState((s) => ({ ...s, attempts: s.attempts.filter((a) => a.id !== id) }));
  },
  addNote(attemptId: string, note: Omit<Note, "id" | "createdAt">) {
    setState((s) => ({
      ...s,
      attempts: s.attempts.map((a) =>
        a.id === attemptId ? { ...a, notes: [...a.notes, { ...note, id: uid(), createdAt: Date.now() }] } : a,
      ),
    }));
  },
  deleteNote(attemptId: string, noteId: string) {
    setState((s) => ({
      ...s,
      attempts: s.attempts.map((a) => (a.id === attemptId ? { ...a, notes: a.notes.filter((n) => n.id !== noteId) } : a)),
    }));
  },
  addReference(r: Omit<CustomReference, "id" | "createdAt">): CustomReference {
    const ref: CustomReference = { ...r, id: "ref-" + uid(), createdAt: Date.now() };
    setState((s) => ({ ...s, references: [ref, ...s.references] }));
    return ref;
  },
  deleteReference(id: string) {
    setState((s) => ({
      ...s,
      references: s.references.filter((r) => r.id !== id),
      savedMovements: s.savedMovements.filter((x) => x !== id),
    }));
  },
  addGoal(text: string, skillId?: string) {
    setState((s) => ({
      ...s,
      techniqueGoals: [...s.techniqueGoals, { id: uid(), text, skillId, done: false, createdAt: Date.now() }],
    }));
  },
  toggleGoal(id: string) {
    setState((s) => ({
      ...s,
      techniqueGoals: s.techniqueGoals.map((g) => (g.id === id ? { ...g, done: !g.done } : g)),
    }));
  },
  deleteGoal(id: string) {
    setState((s) => ({ ...s, techniqueGoals: s.techniqueGoals.filter((g) => g.id !== id) }));
  },
  loadSamples(): string {
    const now = Date.now();
    const day = 86400000;
    const specs: [number, number, number, [number, number] | null][] = [
      [1.5, 11, 9, null],
      [1.25, 23, 4, [30, 40]],
      [1.0, 37, 0.2, [42, 58]],
    ];
    let lastId = "";
    for (const [w, seed, daysAgo, unc] of specs) {
      const raw = sampleServeAttempt(w, seed, unc);
      const lefty = getState().avatar.hand === "l";
      const motion = lefty ? mirrorMotion(raw) : raw;
      const a = actions.addAttempt({
        skillId: "flat-serve",
        sport: "tennis",
        skillName: "Flat serve",
        motion,
        confidence: overallConfidence(motion),
        issues: unc
          ? [`Frames ${unc[0]}–${unc[1]}: your ${lefty ? "right" : "left"} arm leaves the camera frame, so those positions are estimated.`]
          : [],
        sample: true,
        createdAt: now - daysAgo * day,
      });
      lastId = a.id;
    }
    setState((s) => ({
      ...s,
      savedMovements: s.savedMovements.includes("flat-serve") ? s.savedMovements : ["flat-serve", ...s.savedMovements],
    }));
    return lastId;
  },
  exportData() {
    return JSON.stringify(getState(), null, 2);
  },
  deleteAll() {
    try {
      window.localStorage.removeItem(KEY);
    } catch {}
    setState(() => INITIAL_STATE);
  },
};

/**
 * Overall reconstruction confidence. Low-confidence stretches weigh more than
 * their share of frames, so a clip with a hidden arm doesn't read as 95%.
 */
export function overallConfidence(m: Motion) {
  const mean = m.conf.reduce((s, c) => s + c, 0) / (m.conf.length || 1);
  const worst = m.jointConf
    ? m.jointConf.reduce((s, jc) => s + Math.min(...jc), 0) / m.jointConf.length
    : mean;
  return Math.round(((mean + worst) / 2) * 100) / 100;
}
