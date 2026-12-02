import test from "node:test";
import assert from "node:assert/strict";
import { actions, getState, setState, INITIAL_STATE } from "../lib/store";
import { attemptsFor, measuresFor, rangeDistance } from "../lib/journey";
import { getMovement, ALL_MOVEMENTS, getModel } from "../lib/catalog";
import { AnalyzeRequestSchema } from "../lib/coach";
import { POST } from "../app/api/analyze/route";
import { resolveReference } from "../lib/reference";

const mv = getMovement("tennis:flat-serve")!;
const storage = new Map<string, string>();
Object.assign(globalThis, {
  window: {
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
  },
});

test("samples are idempotent, and real attempts do not inherit synthetic history", () => {
  setState(() => INITIAL_STATE);
  const id = actions.loadSamples();
  assert.equal(actions.loadSamples(), id);
  assert.equal(getState().attempts.length, 3);
  assert.equal(attemptsFor(getState().attempts, mv).length, 3);
  const recorded = actions.addAttempt({
    skillId: "flat-serve",
    movementId: mv.id,
    confidence: 0,
    issues: [],
  });
  assert.deepEqual(
    attemptsFor(getState().attempts, mv).map((a) => a.id),
    [recorded.id],
  );
});

test("history computes legacy measures and distinguishes distance from raw angle change", () => {
  const sample = getState().attempts.find((a) => a.sample)!;
  assert.equal(
    measuresFor({ ...sample, measures: undefined }, mv).length,
    mv.measures.length,
  );
  assert.equal(rangeDistance(50, { lo: 55, hi: 74 }), 5);
  assert.equal(rangeDistance(60, { lo: 55, hi: 74 }), 0);
  assert.equal(rangeDistance(80, { lo: 55, hi: 74 }), 6);
});

test("practice and goal actions persist and reject invalid durations", () => {
  actions.logPractice(mv.id, NaN, "bad");
  actions.logPractice(mv.id, 0, "bad");
  actions.logPractice(mv.id, 601, "bad");
  assert.equal(getState().practiceSessions.length, 0);
  actions.logPractice(mv.id, 12, "  Better loading  ");
  const practice = getState().practiceSessions[0];
  assert.equal(practice.note, "Better loading");
  assert.equal(
    JSON.parse(storage.get("motionmirror:v1")!).practiceSessions[0].minutes,
    12,
  );
  actions.addGoal("Consistent toss", mv.id);
  const goal = getState().techniqueGoals[0];
  actions.toggleGoal(goal.id);
  assert.equal(getState().techniqueGoals[0].done, true);
  actions.deleteGoal(goal.id);
  actions.deletePractice(practice.id);
  assert.equal(getState().techniqueGoals.length, 0);
  assert.equal(getState().practiceSessions.length, 0);
});

test("every catalog model has renderable finite frames and matching stages", () => {
  for (const movement of ALL_MOVEMENTS) {
    const model = getModel(movement);
    assert.ok(model, movement.id);
    assert.ok(model.motion.frames.length > 1, movement.id);
    assert.equal(
      model.motion.phases.length,
      movement.stages.length,
      movement.id,
    );
    assert.ok(
      model.motion.frames.every(
        (f) => f.length === 42 && f.every(Number.isFinite),
      ),
      movement.id,
    );
  }
});

test("uploaded references resolve to the same viewer contract as catalog models", () => {
  const reference = actions.addReference({
    name: "Coach's serve",
    category: "Serve",
    motion: getModel(mv)!.motion,
  });
  const resolved = resolveReference(reference.id, getState().references);
  assert.equal(resolved.movement?.name, "Coach's serve");
  assert.equal(resolved.model?.motion, reference.motion);
  assert.deepEqual(
    resolved.movement?.stages,
    reference.motion.phases.map((p) => p.name),
  );
  assert.ok(resolveReference(mv.id, []).model);
  assert.equal(resolveReference("missing", []).movement, undefined);
});

test("AI request validation rejects malformed frame data before the SDK runs", async () => {
  const original = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "test-only";
  try {
    const valid = {
      sport: "Tennis",
      skill: "Serve",
      hand: "r",
      frames: [{ t: 0, dataUrl: "data:image/jpeg;base64,AAAA" }],
      pose: null,
      reference: null,
    };
    assert.ok(AnalyzeRequestSchema.safeParse(valid).success);
    for (const frames of [
      [null],
      [{ t: "bad", dataUrl: "x" }],
      Array(25).fill(valid.frames[0]),
    ]) {
      const response = await POST(
        new Request("http://localhost/api/analyze", {
          method: "POST",
          body: JSON.stringify({ ...valid, frames }),
        }),
      );
      assert.equal(response.status, 400);
    }
  } finally {
    if (original === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = original;
  }
});

test("storage failures keep the live data and expose the unsaved-state warning", () => {
  const original = window.localStorage.setItem;
  window.localStorage.setItem = () => { throw new Error("Quota exceeded"); };
  try {
    actions.logPractice(mv.id, 7, "Still in memory");
    assert.equal(getState().storageError, true);
    assert.equal(getState().practiceSessions[0].note, "Still in memory");
  } finally { window.localStorage.setItem = original; }
  actions.updateProfile({ onboarded: true });
  assert.equal(getState().storageError, false);
});

test("AI route handles a missing service configuration without losing the app", async () => {
  const key = process.env.ANTHROPIC_API_KEY;
  const token = process.env.ANTHROPIC_AUTH_TOKEN;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_AUTH_TOKEN;
  try {
    const response = await POST(new Request("http://localhost/api/analyze", { method: "POST", body: "{}" }));
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /isn't configured/);
  } finally {
    if (key !== undefined) process.env.ANTHROPIC_API_KEY = key;
    if (token !== undefined) process.env.ANTHROPIC_AUTH_TOKEN = token;
  }
});
