"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { actions, useStore, type Attempt } from "@/lib/store";
import {
  ALL_MOVEMENTS,
  SPORTS,
  getMovement,
  getModel,
  getSportDef,
  type Movement,
} from "@/lib/catalog";
import { attemptsFor, measuresFor, rangeDistance } from "@/lib/journey";
import { duration, poseAt, retargetMotion } from "@/lib/motion";
import { warpTime, currentPhase } from "@/lib/analysis";
import {
  boneLengths,
  DEFAULT_CAMERA,
  type Avatar,
  type Camera,
  type Pose,
} from "@/lib/skeleton";
import { evenStages } from "@/lib/stages";
import { rangeFor } from "@/lib/research";
import { Stage, fitFor } from "@/components/Stage";
import { Figure } from "@/components/Figure";
import { StageChips } from "@/components/flow";
import { IconPause, IconPlay, IconRotate } from "@/components/Icons";
import { usePlayback } from "@/components/usePlayback";
import { Loading } from "./common";

const date = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

export function JourneyView() {
  const s = useStore();
  const search = useSearchParams();
  const [selected, setSelected] = useState("");
  const latest = [...s.attempts].sort((a, b) => b.createdAt - a.createdAt)[0];
  const movement =
    getMovement(
      selected ||
        search.get("movement") ||
        latest?.movementId ||
        s.profile.focus?.movementId ||
        "tennis:flat-serve",
    ) ?? ALL_MOVEMENTS[0];
  if (!s.hydrated) return <Loading />;
  const attempts = attemptsFor(s.attempts, movement);
  return (
    <main className="flow-page journey-page">
      <div className="journey-heading">
        <div>
          <h1 className="e-x">See your next step</h1>
          <p className="muted">
            Visualize the change. Practise with purpose. See what changes over
            time.
          </p>
        </div>
        <label className="field">
          <span>Movement</span>
          <select
            className="input"
            value={movement.id}
            onChange={(e) => setSelected(e.target.value)}
          >
            {SPORTS.map((sp) => (
              <optgroup key={sp.id} label={sp.name}>
                {sp.movements.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <Rehearsal
        key={movement.id}
        movement={movement}
        attempts={attempts}
        avatar={{
          ...s.avatar,
          hand:
            s.profile.sports.find((sp) => sp.id === movement.sport)?.hand ??
            s.avatar.hand,
        }}
        onSamples={() => {
          actions.loadSamples();
          setSelected("tennis:flat-serve");
        }}
      />
      <div className="journey-bottom">
        <History
          key={`history-${movement.id}`}
          movement={movement}
          attempts={attempts}
        />
        <Practice
          key={`practice-${movement.id}`}
          movement={movement}
          attempts={attempts}
        />
      </div>
    </main>
  );
}

function Rehearsal({
  movement,
  attempts,
  avatar,
  onSamples,
}: {
  movement: Movement;
  attempts: Attempt[];
  avatar: Avatar;
  onSamples: () => void;
}) {
  const [attemptId, setAttemptId] = useState("");
  const captured = attempts.filter((a) => a.motion);
  const attempt = captured.find((a) => a.id === attemptId) ?? captured.at(-1);
  const [blend, setBlend] = useState(0);
  const [ghost, setGhost] = useState(true);
  const [camera, setCamera] = useState<Camera>({ ...DEFAULT_CAMERA, yaw: -20 });
  const reference = getModel(movement);
  const av = { ...avatar, hand: attempt?.motion?.hand ?? avatar.hand };
  const model = reference
    ? retargetMotion(reference.motion, av, { matchHand: true })
    : null;
  const you = attempt?.motion
    ? retargetMotion(attempt.motion, av, { matchHand: false })
    : null;
  const end = reference ? duration(reference.motion) : 1;
  const pb = usePlayback(end, reference?.motion.fps ?? 30, 0.25);
  const phases = reference?.motion.phases ?? [];
  const stage = currentPhase(phases, pb.t)?.name ?? phases[0]?.name ?? "Start";
  const bl = boneLengths(av);
  const fit = model
    ? fitFor([...model.poses, ...(you?.poses ?? [])], bl.height)
    : undefined;
  if (!model || !reference)
    return (
      <section>
        <h2 className="e-x">Start with a video</h2>
        <p>
          This movement has no reference animation yet. Upload a clip to review
          your technique.
        </p>
        <Link href={`/analyze/video?movement=${movement.id}`} className="btn">
          Upload a clip
        </Link>
      </section>
    );
  const actualPhases =
    attempt?.stages ??
    (attempt?.motion && attempt.motion.phases.length === phases.length
      ? attempt.motion.phases
      : evenStages(
          movement.stages,
          attempt?.motion ? duration(attempt.motion) : end,
        ));
  const actualT = attempt?.motion
    ? warpTime(pb.t, phases, actualPhases, end, duration(attempt.motion))
    : 0;
  const original =
    you && attempt?.motion
      ? poseAt(you.poses, attempt.motion.fps, actualT)
      : null;
  const target = poseAt(model.poses, reference.motion.fps, pb.t);
  const weight = blend / 100;
  const preview: Pose = original
    ? original.map((v, i) => [
        v[0] + (target[i][0] - v[0]) * weight,
        v[1] + (target[i][1] - v[1]) * weight,
        v[2] + (target[i][2] - v[2]) * weight,
      ])
    : target;
  const cue = attempt?.analysis?.fixes[0];
  const out = attempt
    ? measuresFor(attempt, movement).find(
        (m) => m.range && (m.status === "above" || m.status === "below"),
      )
    : undefined;
  const research = out ? rangeFor(movement.id, out.key) : null;
  return (
    <section className="rehearsal-layout" aria-label="Movement rehearsal">
      <div className="rehearsal-player">
        <Stage
          camera={camera}
          onCamera={setCamera}
          avatarHeight={bl.height}
          height={440}
          fit={fit}
          ground={movement.sport === "swimming" ? "none" : "rings"}
          ariaLabel={`${movement.name} rehearsal, ${stage}, ${original ? `${blend}% toward reference` : "reference on your body proportions"}`}
          overlay={
            <div className="rehearsal-overlay">
              <span>
                {original
                  ? blend === 0
                    ? "Your captured form"
                    : blend === 100
                      ? "Reference on your proportions"
                      : "Illustrative rehearsal"
                  : "Reference on your proportions"}
                {attempt?.sample ? " · Sample" : ""}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Rotate rehearsal"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setCamera({ ...camera, yaw: camera.yaw + 45 })}
              >
                <IconRotate size={18} />
              </button>
            </div>
          }
        >
          {original && ghost && blend > 0 && (
            <Figure
              pose={original}
              hand={av.hand}
              height={bl.height}
              yaw={camera.yaw}
              variant="ghost"
              racquet={false}
            />
          )}
          <Figure
            pose={preview}
            hand={av.hand}
            height={bl.height}
            yaw={camera.yaw}
            variant={original && blend < 100 ? "you" : "mannequin"}
            implement={reference.motion.implement}
          />
        </Stage>
        <div className="rehearsal-transport">
          <button
            type="button"
            className="btn btn-yellow"
            onClick={pb.toggle}
            aria-label={pb.playing ? "Pause rehearsal" : "Play rehearsal"}
          >
            {pb.playing ? <IconPause size={18} /> : <IconPlay size={18} />}
            {pb.playing ? "Pause" : "Play"}
          </button>
          <label className="sr-only" htmlFor="rehearsal-time">
            Movement timeline
          </label>
          <input
            id="rehearsal-time"
            type="range"
            min="0"
            max={end}
            step="0.01"
            value={pb.t}
            onChange={(e) => {
              pb.pause();
              pb.setT(Number(e.target.value));
            }}
          />
          <select
            className="pill"
            aria-label="Playback speed"
            value={pb.speed}
            onChange={(e) => pb.setSpeed(Number(e.target.value))}
          >
            {[0.25, 0.5, 1].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </div>
        <StageChips
          stages={phases.map((p) => p.name)}
          current={stage}
          onPick={(name) => {
            pb.pause();
            pb.setT(phases.find((p) => p.name === name)!.t);
          }}
        />
      </div>
      <div className="rehearsal-copy">
        <h2 className="e-x">Make the movement feel possible.</h2>
        <p>
          Explore {movement.name.toLowerCase()} on a model scaled to your height
          and limb lengths. Rotate the view and slow down the stage you want to
          practise.
        </p>
        {original ? (
          <>
            <label className="field">
              <span>Start from</span>
              <select
                className="input"
                value={attempt!.id}
                onChange={(e) => setAttemptId(e.target.value)}
              >
                {captured.map((a) => (
                  <option key={a.id} value={a.id}>
                    Attempt {a.number} · {date(a.createdAt)}
                    {a.sample ? " · Sample" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="blend-control" htmlFor="rehearsal-blend">
              <span>
                <strong>Visualize the change</strong>
                <b>{blend}%</b>
              </span>
              <input
                id="rehearsal-blend"
                aria-label="Visualize the change"
                type="range"
                min="0"
                max="100"
                step="1"
                value={blend}
                onChange={(e) => setBlend(Number(e.target.value))}
              />
              <span>
                <small>Captured form</small>
                <small>Reference form</small>
              </span>
            </label>
            <label className="ghost-option">
              <input
                type="checkbox"
                checked={ghost}
                onChange={(e) => setGhost(e.target.checked)}
              />{" "}
              Show captured form as a ghost
            </label>
            <p className="journey-fine">
              This blends joint positions for visualization. It is not a
              prediction, a new measurement, or a personalized correction.{" "}
              {reference.curated
                ? "The reference is a curated animation."
                : "The reference is an illustrative animation."}
            </p>
          </>
        ) : (
          <div className="rehearsal-empty">
            <p>
              {attempts.length
                ? "Body tracking was unavailable for your clips. Your reports still contain any available coach feedback. Upload a clear full-body clip to visualize a change from your own form."
                : "Add your first clip to visualize the change from your captured form to the reference."}
            </p>
            <Link
              href={`/analyze/video?movement=${movement.id}`}
              className="btn btn-yellow"
            >
              Upload my movement
            </Link>
            {!attempts.length && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={onSamples}
              >
                Try sample attempts
              </button>
            )}
          </div>
        )}
        <div className="rehearsal-cue">
          <h3>Your next practice cue</h3>
          <p>
            {cue?.how_to_fix ??
              (research && out
                ? out.status === "below"
                  ? research.below.change
                  : research.above.change
                : `Watch the ${stage.toLowerCase()} stage, then rehearse the sequence slowly before recording again.`)}
          </p>
          {cue?.drill && <p className="muted">Drill: {cue.drill}</p>}
        </div>
        <Link href="/profile" className="back-link">
          Adjust my body proportions
        </Link>
      </div>
    </section>
  );
}

function History({
  movement,
  attempts,
}: {
  movement: Movement;
  attempts: Attempt[];
}) {
  const [measureId, setMeasureId] = useState("");
  const measured = attempts.map((a) => ({ a, ms: measuresFor(a, movement) }));
  const options = [
    ...new Map(
      measured.flatMap(({ ms }) => ms).map((m) => [`${m.key}|${m.stage}`, m]),
    ).entries(),
  ];
  const chosen = options.find(([id]) => id === measureId) ?? options[0];
  const series = chosen
    ? measured.flatMap(({ a, ms }) => {
        const m = ms.find((m) => `${m.key}|${m.stage}` === chosen[0]);
        return m && Number.isFinite(m.value) ? [{ a, m }] : [];
      })
    : [];
  const range = chosen?.[1].range;
  const first = series[0]?.m;
  const last = series.at(-1)?.m;
  const change =
    first && last && range
      ? rangeDistance(first.value, range) - rangeDistance(last.value, range)
      : null;
  const values = series.map(({ m }) => m.value);
  const lo = Math.max(0, Math.min(...values, range?.lo ?? 180) - 12);
  const hi = Math.max(...values, range?.hi ?? 0, lo + 24) + 12;
  const y = (v: number) => 190 - ((v - lo) / (hi - lo)) * 160;
  const x = (i: number) =>
    series.length === 1 ? 310 : 55 + (i / (series.length - 1)) * 510;
  return (
    <section className="journey-history">
      <h2 className="e-x">Your progress, in perspective</h2>
      <p className="muted">
        {attempts.length} {attempts.length === 1 ? "attempt" : "attempts"} ·{" "}
        {getSportDef(movement.sport)?.name} · {movement.name}
        {attempts.some((a) => a.sample) ? " · Includes sample data" : ""}
      </p>
      {chosen ? (
        <>
          <label className="field">
            <span>Measure to track</span>
            <select
              className="input"
              value={chosen[0]}
              onChange={(e) => setMeasureId(e.target.value)}
            >
              {options.map(([id, m]) => (
                <option key={id} value={id}>
                  {m.label} · {m.stage}
                </option>
              ))}
            </select>
          </label>
          <div className="trend-summary">
            <strong>{last?.value}°</strong>
            <span>
              {change !== null && series.length > 1
                ? Math.abs(change) <= 3
                  ? "Change is within measurement noise"
                  : `${Math.abs(change).toFixed(0)}° ${change > 0 ? "closer to" : "farther from"} the reported range`
                : "Latest recorded measurement"}
            </span>
          </div>
          <svg
            className="journey-chart"
            viewBox="0 0 620 235"
            role="img"
            aria-label={`${chosen[1].label} history: ${series.map(({ a, m }) => `attempt ${a.number}, ${m.value} degrees`).join("; ")}. ${range ? `Reported range ${range.lo} to ${range.hi} degrees.` : "No published range available."}`}
          >
            {range && (
              <rect
                x="45"
                width="540"
                y={y(range.hi)}
                height={y(range.lo) - y(range.hi)}
                fill="#e7e2f2"
              />
            )}
            {[lo, Math.round((lo + hi) / 2), hi].map((v) => (
              <g key={v}>
                <line x1="45" x2="585" y1={y(v)} y2={y(v)} stroke="#e3e0ea" />
                <text
                  x="35"
                  y={y(v) + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill="#5e576e"
                >
                  {v}°
                </text>
              </g>
            ))}
            <polyline
              points={series
                .map(({ m }, i) => `${x(i)},${y(m.value)}`)
                .join(" ")}
              fill="none"
              stroke="#2d1c57"
              strokeWidth="3"
            />
            {series.map(({ a, m }, i) => (
              <g key={a.id}>
                <circle
                  cx={x(i)}
                  cy={y(m.value)}
                  r="5"
                  fill="#2d1c57"
                  stroke="white"
                  strokeWidth="2"
                />
                {(series.length < 10 || i === 0 || i === series.length - 1) && (
                  <>
                    <text
                      x={x(i)}
                      y={y(m.value) - 12}
                      textAnchor="middle"
                      fontSize="13"
                      fill="#140b2b"
                    >
                      {m.value}°
                    </text>
                    <text
                      x={x(i)}
                      y="220"
                      textAnchor="middle"
                      fontSize="12"
                      fill="#5e576e"
                    >
                      #{a.number}
                    </text>
                  </>
                )}
              </g>
            ))}
          </svg>
          <p className="journey-fine">
            {range
              ? `Shaded band: published range ${range.lo}–${range.hi}°. `
              : "No published range on file; a higher value does not necessarily mean better technique. "}
            Changes of ±3° may be measurement noise. Use the same camera angle
            each time. Low confidence measurements are marked below.
          </p>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() =>
              actions.setFocus({
                movementId: movement.id,
                key: chosen[1].key,
                label: chosen[1].label,
              })
            }
          >
            Track this as my focus
          </button>
        </>
      ) : (
        <p className="journey-empty">
          {attempts.length
            ? "No body measurements are available for these clips. Open a report for feedback from visible frames."
            : "Your first analysis starts your history. Add another after practice to see what changed."}
        </p>
      )}
      {attempts.length > 0 && (
        <div className="attempt-history" aria-label="Attempt history">
          {[...attempts].reverse().map((a) => {
            const m = series.find((p) => p.a.id === a.id)?.m;
            return (
              <Link key={a.id} href={`/movements/${a.id}/report`}>
                <span>
                  <strong>Attempt {a.number}</strong>
                  <small>
                    {date(a.createdAt)}
                    {a.sample ? " · Sample" : ""}
                  </small>
                </span>
                <span>
                  {m
                    ? `${m.value}°${m.conf < 0.6 ? " · Low confidence" : ""}`
                    : "Open report"}
                </span>
              </Link>
            );
          })}
        </div>
      )}
      <Link href={`/analyze/video?movement=${movement.id}`} className="btn">
        Record my next attempt
      </Link>
    </section>
  );
}

function Practice({
  movement,
  attempts,
}: {
  movement: Movement;
  attempts: Attempt[];
}) {
  const s = useStore();
  const [goal, setGoal] = useState("");
  const [minutes, setMinutes] = useState("10");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const goals = s.techniqueGoals.filter((g) => g.skillId === movement.id);
  const sessions = s.practiceSessions.filter(
    (p) => p.movementId === movement.id,
  );
  const fix = attempts.at(-1)?.analysis?.fixes[0];
  const focus =
    s.profile.focus?.movementId === movement.id ? s.profile.focus : null;
  return (
    <section className="journey-practice">
      <h2 className="e-x">Turn insight into practice</h2>
      {focus && (
        <p className="focus-saved" role="status">
          Current focus: {focus.label}
        </p>
      )}
      {fix && <p>{fix.drill}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!goal.trim()) return;
          actions.addGoal(goal.trim(), movement.id);
          setGoal("");
        }}
      >
        <label className="field">
          <span>One thing to work on</span>
          <input
            className="input"
            placeholder="e.g. Keep my toss consistent"
            maxLength={200}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            required
          />
        </label>
        <button className="btn btn-sm btn-outline" type="submit">
          Add practice goal
        </button>
      </form>
      <ul className="practice-goals">
        {goals.map((g) => (
          <li key={g.id}>
            <label>
              <input
                type="checkbox"
                checked={g.done}
                onChange={() => actions.toggleGoal(g.id)}
              />
              <span
                style={{ textDecoration: g.done ? "line-through" : "none" }}
              >
                {g.text}
              </span>
            </label>
            <button
              className="text-action"
              type="button"
              onClick={() => actions.deleteGoal(g.id)}
              aria-label={`Remove goal: ${g.text}`}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form
        className="practice-log-form"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(minutes);
          if (!Number.isFinite(n) || n < 1 || n > 600) return;
          actions.logPractice(movement.id, n, note);
          setNote("");
          setStatus(
            "Practice saved. Record another attempt when you’re ready to compare.",
          );
        }}
      >
        <h3>Log a practice session</h3>
        <div className="practice-log-fields">
          <label className="field">
            <span>Minutes</span>
            <input
              className="input"
              type="number"
              min="1"
              max="600"
              step="1"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>
              What felt different? <small>(optional)</small>
            </span>
            <textarea
              className="input"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="A cue that helped, or something to try next time…"
            />
          </label>
        </div>
        <button className="btn btn-yellow" type="submit">
          Save practice
        </button>
        {status && <p role="status">{status}</p>}
      </form>
      {sessions.length > 0 && (
        <div className="practice-sessions">
          <h3>
            {sessions.length} {sessions.length === 1 ? "session" : "sessions"} ·{" "}
            {sessions.reduce((sum, p) => sum + p.minutes, 0)} minutes practised
          </h3>
          {sessions.slice(0, 8).map((p) => (
            <div key={p.id}>
              <strong>
                {date(p.createdAt)} · {p.minutes} min
              </strong>
              {p.note && <p>{p.note}</p>}
              <button
                type="button"
                className="text-action"
                onClick={() => actions.deletePractice(p.id)}
                aria-label={`Remove practice session from ${date(p.createdAt)}`}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="journey-fine">
        Saved in this browser on this device. Download a backup from Profile to
        keep your history.
      </p>
    </section>
  );
}
