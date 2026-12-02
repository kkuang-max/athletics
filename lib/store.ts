"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_AVATAR, type Avatar } from "./skeleton";
import { mirrorMotion, type Motion } from "./motion";
import { sampleServeAttempt, type Category } from "./library";
import type { CoachAnalysis } from "./coach";
import { computeMeasures, type MeasureResult } from "./measures";
import { getMovement } from "./catalog";
import { clearVideos, deleteVideo } from "./videoStore";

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
  /** Catalog movement (lib/catalog.ts). */
  movementId?: string;
  /** Original video kept on this device (IndexedDB key) and the analysed span. */
  video?: { key: string | null; name: string; start: number; end: number; width: number; height: number };
  /** Stage start times, attempt-relative seconds. */
  stages?: { name: string; t: number }[];
  measures?: MeasureResult[];
  /** Footage problems found before analysis. */
  footage?: { title: string; detail: string }[];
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

export type PracticeSession = { id: string; movementId: string; createdAt: number; minutes: number; note: string };

export type SportEntry = { id: string; level: string; hand: "r" | "l" };
export type Focus = { movementId: string; key: string; label: string; setAt: number };

export type Profile = {
  sports: SportEntry[];
  privacy: { keepVideos: boolean; improve: boolean; shareCoaches: boolean };
  focus?: Focus;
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
  practiceSessions: PracticeSession[];
  storageError?: boolean;
};

const KEY = "motionmirror:v1";

export const INITIAL_STATE: State = {
  version: 1,
  profile: {
    sports: [],
    privacy: { keepVideos: true, improve: false, shareCoaches: false },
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
  practiceSessions: [],
};

export const FREE_LIMITS = { attempts: 10, analysesPerMonth: 5, references: 1 };

export function analysesThisMonth(s: Pick<State, "attempts">) {
  const now = new Date();
  return s.attempts.filter((a) => {
    const d = new Date(a.createdAt);
    return !a.sample && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;
}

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
          privacy: { ...INITIAL_STATE.profile.privacy, ...parsed.profile?.privacy },
          sports: parsed.profile?.sports ?? [],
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
    state = { ...state, storageError: false };
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Preserve the live session, but tell the athlete it has not been saved.
    state = { ...state, storageError: true };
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
    if (e.key === KEY || e.key === null) {
      state = INITIAL_STATE;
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
  logPractice(movementId: string, minutes: number, note: string) {
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) return;
    setState((s) => ({ ...s, practiceSessions: [{ id: uid(), movementId, createdAt: Date.now(), minutes: Math.round(minutes), note: note.trim().slice(0, 1000) }, ...s.practiceSessions] }));
  },
  deletePractice(id: string) {
    setState((s) => ({ ...s, practiceSessions: s.practiceSessions.filter((p) => p.id !== id) }));
  },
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
  updateAttempt(id: string, patch: Partial<Attempt>) {
    setState((s) => ({ ...s, attempts: s.attempts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  },
  setFocus(focus: Omit<Focus, "setAt"> | undefined) {
    setState((s) => ({ ...s, profile: { ...s.profile, focus: focus ? { ...focus, setAt: Date.now() } : undefined } }));
  },
  upsertSport(e: SportEntry) {
    setState((s) => ({
      ...s,
      profile: { ...s.profile, sports: [...s.profile.sports.filter((x) => x.id !== e.id), e] },
    }));
  },
  removeSport(id: string) {
    setState((s) => ({ ...s, profile: { ...s.profile, sports: s.profile.sports.filter((x) => x.id !== id) } }));
  },
  setPrivacy(p: Partial<Profile["privacy"]>) {
    setState((s) => ({ ...s, profile: { ...s.profile, privacy: { ...s.profile.privacy, ...p } } }));
  },
  deleteAttempt(id: string) {
    const key = getState().attempts.find((a) => a.id === id)?.video?.key;
    if (key) void deleteVideo(key);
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
    const existing = getState().attempts.filter((a) => a.sample).sort((a, b) => b.createdAt - a.createdAt);
    if (existing.length) return existing[0].id;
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
        movementId: "tennis:flat-serve",
        stages: motion.phases,
        measures: computeMeasures(motion, getMovement("tennis:flat-serve")!, motion.phases),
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
  deleteAllVideos() {
    void clearVideos();
    setState((s) => ({ ...s, attempts: s.attempts.map((a) => (a.video ? { ...a, video: { ...a.video, key: null } } : a)) }));
  },
  deleteAll() {
    void clearVideos();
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
