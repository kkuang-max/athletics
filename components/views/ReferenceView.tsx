"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { actions, useStore } from "@/lib/store";
import { resolveSkill } from "@/lib/resolve";
import { MovementStudio } from "@/components/MovementStudio";
import { IconBookmark, IconLock, IconUpload, IconTrash } from "@/components/Icons";
import { Loading, NotFound } from "./common";

export function ReferenceView({ id }: { id: string }) {
  const s = useStore();
  const router = useRouter();
  if (!s.hydrated) return <Loading />;
  const skill = resolveSkill(id, s);
  if (!skill) return <NotFound what="movement" href="/explore" label="Explore movements" />;
  const saved = s.savedMovements.includes(skill.id);
  const locked = skill.premium && s.profile.plan !== "premium";

  if (locked)
    return (
      <main className="page">
        <Link href="/explore" className="back-link">
          ← Explore
        </Link>
        <h1 className="e-x h1">{skill.name}</h1>
        <div className="dark-card" style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 12 }}>
          <IconLock size={28} stroke="#FFD60A" />
          <div style={{ fontSize: 19, fontWeight: 600 }}>Part of the expanded library</div>
          <p style={{ margin: 0, color: "var(--on-dark-muted)", lineHeight: 1.5 }}>{skill.summary}</p>
          <Link href="/profile#plan" className="btn btn-yellow" style={{ alignSelf: "flex-start" }}>
            See Premium
          </Link>
        </div>
      </main>
    );

  const source = skill.motion.source === "generated" ? "Generated reference" : "Estimated from video";
  return (
    <MovementStudio
      title={skill.name}
      back={{ href: "/explore", label: "Explore" }}
      motion={skill.motion}
      avatar={s.avatar}
      kind="reference"
      sourceLabel={`${source} · retargeted to you`}
      initialPhase={skill.previewPhase}
      speed={s.profile.defaultSpeed}
      headerActions={
        <>
          <span className="badge">{skill.category}</span>
          <button type="button" className="pill" aria-pressed={saved} onClick={() => actions.toggleSaved(skill.id)}>
            <IconBookmark size={16} /> {saved ? "Saved" : "Save"}
          </button>
          {skill.custom && (
            <button
              type="button"
              className="pill"
              aria-label="Delete reference"
              onClick={() => {
                if (confirm(`Delete "${skill.name}"?`)) {
                  actions.deleteReference(skill.id);
                  router.push("/explore");
                }
              }}
            >
              <IconTrash size={16} />
            </button>
          )}
        </>
      }
      asideTop={
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{skill.summary}</p>
          {skill.cues && (
            <div>
              <div className="label" style={{ marginBottom: 6 }}>
                Things to watch
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>
                {skill.cues.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      }
      asideBottom={() => (
        <p className="muted" style={{ fontSize: 12, lineHeight: 1.5, margin: 0 }}>
          This shows the reference applied to your avatar&apos;s proportions. It&apos;s one way to perform the skill — not proof
          that your body can or should move this way. Build up gradually, and work with a coach for anything new or
          high-load.
        </p>
      )}
      cta={{ href: `/movements/upload?skill=${skill.id}`, label: "Upload your attempt", icon: <IconUpload size={18} /> }}
    />
  );
}
