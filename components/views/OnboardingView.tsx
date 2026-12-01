"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { actions, useStore } from "@/lib/store";
import { SPORTS } from "@/lib/catalog";
import { BodyCard } from "./ProfileView";
import { Loading } from "./common";

const EXPERIENCE = [
  { id: "beginner", label: "Beginner", hint: "I'm learning movements that are new to me" },
  { id: "intermediate", label: "Intermediate", hint: "I play regularly and want to refine my technique" },
  { id: "former", label: "Former competitor", hint: "I want to evaluate my technique independently" },
  { id: "self-taught", label: "Self-taught", hint: "I learn from videos and want to apply them to myself" },
  { id: "coach", label: "Recreational coach", hint: "I want to show technique visually" },
];
const GOALS = [
  "Learn a new technique",
  "Refine my current technique",
  "See what I actually do on video",
  "Track progress over time",
  "Practise without a coach",
];

export function OnboardingView() {
  const s = useStore();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [sport, setSport] = useState("tennis");
  const [exp, setExp] = useState("");
  const [goals, setGoals] = useState<string[]>([]);
  const [hand, setHand] = useState<"r" | "l" | null>(null);
  if (!s.hydrated) return <Loading />;
  const theHand = hand ?? s.avatar.hand;
  const steps = ["Sport", "Experience", "Goals", "Avatar"];
  const canNext = [!!sport, !!exp, goals.length > 0, true][step];

  const finish = () => {
    actions.updateProfile({ onboarded: true, sport, experience: exp, goals });
    actions.saveAvatar({ ...s.avatar, hand: theHand });
    actions.upsertSport({ id: sport, level: EXPERIENCE.find((e) => e.id === exp)?.label ?? "Recreational", hand: theHand });
    router.push("/");
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="app-header" style={{ justifyContent: "space-between" }}>
        <span className="e-x" style={{ fontSize: 26 }}>
          MotionMirror
        </span>
        <Link
          href="/"
          className="back-link"
          onClick={() => actions.updateProfile({ onboarded: true })}
        >
          Skip for now
        </Link>
      </header>
      <main className="page" style={{ maxWidth: step === 3 ? 1100 : 760, width: "100%" }}>
        <ol aria-label="Progress" style={{ display: "flex", gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
          {steps.map((n, i) => (
            <li key={n} aria-current={i === step ? "step" : undefined} style={{ flex: 1 }}>
              <div style={{ height: 6, borderRadius: 3, background: i <= step ? "var(--ink)" : "var(--track)" }} />
              <span className="sr-only">
                Step {i + 1}: {n}
                {i < step ? " (done)" : ""}
              </span>
            </li>
          ))}
        </ol>
        <div className="label">
          Step {step + 1} of {steps.length}
        </div>

        {step === 0 && (
          <>
            <h1 className="e-x h1">Pick your sport</h1>
            <p className="muted" style={{ margin: 0 }}>
              Your main sport — you can upload videos for any of them later.
            </p>
            <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))" }}>
              {SPORTS.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  aria-pressed={sport === sp.id}
                  onClick={() => setSport(sp.id)}
                  className="card"
                  style={{
                    textAlign: "left",
                    padding: 16,
                    borderWidth: 2,
                    borderColor: sport === sp.id ? "var(--ink)" : "var(--line)",
                    background: sport === sp.id ? "var(--soft)" : "#fff",
                  }}
                >
                  <div className="e-x" style={{ fontSize: 26, lineHeight: 1 }}>
                    {sp.name}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                    {sp.movements.length} movements
                    {sp.movements.some((m) => m.libraryId) ? " · 3D models" : ""}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="e-x h1">Where are you at?</h1>
            <div role="radiogroup" aria-label="Experience" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {EXPERIENCE.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  role="radio"
                  aria-checked={exp === e.id}
                  onClick={() => setExp(e.id)}
                  className="card"
                  style={{ textAlign: "left", borderWidth: 2, borderColor: exp === e.id ? "var(--ink)" : "var(--line)", background: exp === e.id ? "var(--soft)" : "#fff" }}
                >
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{e.label}</div>
                  <div className="muted" style={{ fontSize: 14 }}>
                    {e.hint}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="e-x h1">What do you want from it?</h1>
            <p className="muted" style={{ margin: 0 }}>
              Pick any that apply.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {GOALS.map((g) => (
                <button
                  key={g}
                  type="button"
                  className="pill"
                  aria-pressed={goals.includes(g)}
                  onClick={() => setGoals(goals.includes(g) ? goals.filter((x) => x !== g) : [...goals, g])}
                  style={{ height: 48, fontSize: 15 }}
                >
                  {g}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="e-x h1">Your body</h1>
            <p className="muted" style={{ margin: 0 }}>
              Technique models are scaled to your measurements. Height is enough to start; you can refine limb lengths now or later in Profile.
            </p>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ marginBottom: 8 }}>
                Dominant hand
              </legend>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="pill" aria-pressed={theHand === "r"} onClick={() => setHand("r")}>
                  Right-handed
                </button>
                <button type="button" className="pill" aria-pressed={theHand === "l"} onClick={() => setHand("l")}>
                  Left-handed
                </button>
              </div>
            </fieldset>
            <BodyCard avatar={s.avatar} compact />
          </>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          {step > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          {step < 3 ? (
            <button type="button" className="btn" disabled={!canNext} onClick={() => setStep(step + 1)}>
              Continue
            </button>
          ) : (
            <button type="button" className="btn btn-yellow e-x" style={{ fontSize: 22 }} onClick={finish}>
              Start exploring
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
