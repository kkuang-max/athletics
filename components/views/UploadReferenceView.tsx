"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, type Category } from "@/lib/library";
import { actions, FREE_LIMITS, useStore } from "@/lib/store";
import { autoPhases } from "@/lib/ingest";
import { extractMotion } from "@/lib/pose";
import { VideoIngest } from "@/components/VideoIngest";
import { IconBack } from "@/components/Icons";
import { Loading } from "./common";

export function UploadReferenceView() {
  const s = useStore();
  const router = useRouter();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("Serve");
  const [hand, setHand] = useState<"r" | "l">("r");
  const [racquet, setRacquet] = useState(true);
  if (!s.hydrated) return <Loading />;
  const atLimit = s.profile.plan !== "premium" && s.references.length >= FREE_LIMITS.references;

  return (
    <main className="page" style={{ maxWidth: 960 }}>
      <div>
        <Link href="/explore" className="back-link">
          <IconBack size={16} /> Explore
        </Link>
        <h1 className="e-x h1">Upload a reference</h1>
      </div>
      <p style={{ margin: 0, maxWidth: 640, lineHeight: 1.5 }}>
        Use a clip of a movement you want to learn — from a coach, a teammate, or footage you have permission to use. We
        extract the motion and replay it on your avatar.
      </p>

      {atLimit ? (
        <div className="dark-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <strong>The free plan includes {FREE_LIMITS.references} custom reference.</strong>
          <span style={{ color: "var(--on-dark-muted)" }}>Delete your existing reference or upgrade for unlimited custom references.</span>
          <Link href="/profile#plan" className="btn btn-yellow" style={{ alignSelf: "flex-start" }}>
            See Premium
          </Link>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <label className="field">
              <span className="label">Name</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Coach's kick serve" />
            </label>
            <label className="field">
              <span className="label">Category</span>
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ marginBottom: 8 }}>
                Hitting hand in the video
              </legend>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="pill" aria-pressed={hand === "r"} onClick={() => setHand("r")}>
                  Right
                </button>
                <button type="button" className="pill" aria-pressed={hand === "l"} onClick={() => setHand("l")}>
                  Left
                </button>
                <button type="button" className="pill" aria-pressed={racquet} onClick={() => setRacquet(!racquet)}>
                  Racquet
                </button>
              </div>
            </fieldset>
          </div>
          <VideoIngest
            processLabel="Extract motion"
            beforeProcess={() => (name.trim() ? null : "Give the reference a name first.")}
            process={async (ctx) => {
              const r = await extractMotion(ctx.url, { ...ctx, hand, implement: racquet ? "racquet" : undefined });
              const motion = { ...r.motion, phases: autoPhases(r.motion) };
              const ref = actions.addReference({ name: name.trim(), category, motion });
              actions.toggleSaved(ref.id);
              router.push(`/explore/${ref.id}`);
            }}
          />
        </>
      )}
    </main>
  );
}
