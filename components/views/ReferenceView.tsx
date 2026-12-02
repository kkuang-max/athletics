"use client";

import Link from "next/link";
import { useState } from "react";
import { getSportDef } from "@/lib/catalog";
import { resolveReference } from "@/lib/reference";
import { getLibraryMovement } from "@/lib/library";
import { computeMeasures } from "@/lib/measures";
import { rangeFor, SOURCES, sourcesFor } from "@/lib/research";
import { useStore } from "@/lib/store";
import { boneLengths, DEFAULT_CAMERA, type Camera } from "@/lib/skeleton";
import { duration, poseAt, retargetMotion } from "@/lib/motion";
import { currentPhase } from "@/lib/analysis";
import { PageTitle, StageChips } from "@/components/flow";
import { Stage, fitFor } from "@/components/Stage";
import { Figure } from "@/components/Figure";
import { usePlayback, usePlayerKeys } from "@/components/usePlayback";
import { IconPause, IconPlay, IconRotate } from "@/components/Icons";
import { jointFor } from "./flow/shared";
import { Loading, NotFound } from "./common";

/** "View model": the research-based model for a movement, built to the athlete's proportions. */
export function ReferenceView({ id }: { id: string }) {
  const s = useStore();
  const { custom, movement: mv, model: m } = resolveReference(id, s.references);
  const libEntry = mv?.libraryId ? getLibraryMovement(mv.libraryId) : null;
  const lib = m
    ? {
        motion: m.motion,
        curated: m.curated,
        summary: libEntry?.summary,
        cues: libEntry?.cues ?? [],
        previewPhase:
          libEntry?.previewPhase ??
          m.motion.phases[Math.floor(m.motion.phases.length / 2)].name,
      }
    : null;
  const modelMotion = m?.motion ?? null;
  // (the React Compiler memoizes these)
  const model = modelMotion
    ? retargetMotion(modelMotion, s.avatar, { matchHand: true })
    : null;
  const fit = model
    ? fitFor(model.poses, boneLengths(s.avatar).height)
    : undefined;
  const measures =
    modelMotion && mv
      ? computeMeasures(modelMotion, mv, modelMotion.phases)
      : [];
  const pb = usePlayback(
    lib ? duration(lib.motion) : 1,
    lib?.motion.fps ?? 30,
    0.5,
    lib?.motion.phases.find(
      (p) =>
        p.name === (mv?.variantOf === "serve" ? "Loading" : lib.previewPhase),
    )?.t ?? 0,
  );
  usePlayerKeys(pb);
  const [camera, setCamera] = useState<Camera>({ ...DEFAULT_CAMERA, yaw: -20 });
  if (!s.hydrated) return <Loading />;
  if (!mv || !lib || !model)
    return <NotFound what="model" href="/explore" label="Movement library" />;
  const bl = boneLengths(s.avatar);
  const stage =
    currentPhase(lib.motion.phases, pb.t)?.name ?? lib.motion.phases[0].name;
  const atStage = measures.filter((m) => m.stage === stage);
  const sources = sourcesFor(mv.id);

  return (
    <main className="flow-page">
      <div>
        <Link href="/explore" className="back-link">
          ← Movement library
        </Link>
      </div>
      <PageTitle
        title={mv.name}
        lead={`${custom ? "Custom reference" : getSportDef(mv.sport)?.name} · ${mv.model} · ${mv.camera.toLowerCase()} camera. ${lib.summary ?? `Split into ${mv.stages.length} stages: ${mv.stages.join(", ")}.`}`}
      />
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 32,
          alignItems: "flex-start",
        }}
      >
        <section
          style={{
            flex: "1.6 1 520px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <Stage
            camera={camera}
            onCamera={setCamera}
            avatarHeight={bl.height}
            height={520}
            ground={mv.sport === "swimming" ? "none" : "shadow"}
            fit={fit}
            ariaLabel={`Model of ${mv.name.toLowerCase()} at the ${stage} stage`}
            overlay={
              <>
                <span className="tag-light" style={{ left: 12, top: 12 }}>
                  {custom ? "Uploaded reference" : "Model"} · your proportions
                  {lib.curated || custom ? "" : " · illustrative"}
                </span>
                <div
                  style={{
                    position: "absolute",
                    right: 12,
                    top: 12,
                    display: "flex",
                    gap: 8,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="icon-btn"
                    style={{
                      background: "#fff",
                      color: "#140B2B",
                      width: 40,
                      height: 40,
                    }}
                    aria-label="Rotate view"
                    onClick={() =>
                      setCamera({ ...camera, yaw: camera.yaw + 45 })
                    }
                  >
                    <IconRotate size={18} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{
                      background: "#fff",
                      color: "#140B2B",
                      width: 40,
                      height: 40,
                    }}
                    aria-label={pb.playing ? "Pause" : "Play"}
                    onClick={pb.toggle}
                  >
                    {pb.playing ? (
                      <IconPause size={18} />
                    ) : (
                      <IconPlay size={18} />
                    )}
                  </button>
                </div>
              </>
            }
          >
            <Figure
              pose={poseAt(model.poses, lib.motion.fps, pb.t)}
              hand={model.hand}
              height={bl.height}
              yaw={camera.yaw}
              variant="mannequin"
              implement={lib.motion.implement}
              marks={
                pb.playing
                  ? []
                  : atStage
                      .slice(0, 2)
                      .map((m) => ({
                        joint: jointFor(m.key, model.hand),
                        label: `~${m.value}°`,
                      }))
              }
            />
          </Stage>
          <StageChips
            stages={lib.motion.phases.map((p) => p.name)}
            current={stage}
            onPick={(n) => (
              pb.pause(),
              pb.setT(
                measures.find((m) => m.stage === n)?.t ??
                  lib.motion.phases.find((p) => p.name === n)!.t,
              )
            )}
          />
        </section>
        <aside
          style={{
            flex: "1 1 340px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {lib.cues.length > 0 && (
            <div>
              <h2 className="eyebrow muted" style={{ margin: "0 0 8px" }}>
                THINGS TO WATCH
              </h2>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  fontSize: 15,
                  lineHeight: 1.7,
                  listStyle: "disc",
                }}
              >
                {lib.cues.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          {measures.length > 0 && (
            <div>
              <h2 className="eyebrow muted" style={{ margin: "0 0 4px" }}>
                WHAT THE MODEL SHOWS
              </h2>
              {measures.map((m) => {
                const r = rangeFor(mv.id, m.key);
                return (
                  <div
                    key={m.key + m.stage}
                    style={{
                      padding: "12px 0",
                      borderBottom: "1px solid var(--line)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>
                        {m.label}{" "}
                        <span
                          className="muted"
                          style={{ fontWeight: 400, fontSize: 13 }}
                        >
                          · {m.stage}
                        </span>
                      </span>
                      <span className="e-n" style={{ fontSize: 22 }}>
                        {m.value}°
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {r
                        ? `Published: ${r.note} · ${r.sources.map((x) => SOURCES[x].short).join(", ")}`
                        : "No published range on file"}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p
            className="muted"
            style={{ fontSize: 12, lineHeight: 1.6, margin: 0 }}
          >
            {custom
              ? "Motion estimated from your uploaded reference and scaled to your proportions. "
              : sources.length
                ? "The model is posed inside the published ranges and scaled to your height and limb lengths. "
                : "This is an illustrative model, hand-posed from common coaching descriptions and scaled to your height and limb lengths; it isn't built from measured research. "}
            {custom ? "This replays the uploaded movement; it does not verify that the technique is correct." : "This illustrates one movement pattern, not the only correct way to move or a guarantee of safety for your body."}
          </p>
          <div>
            <Link
              href={custom ? "/analyze" : `/analyze/video?movement=${mv.id}`}
              className="btn btn-yellow"
            >
              Analyse mine
            </Link>
            {!custom && (
              <Link
                href={`/progress?movement=${encodeURIComponent(mv.id)}`}
                className="btn btn-outline"
                style={{ marginLeft: 8 }}
              >
                Visualize improvement
              </Link>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
