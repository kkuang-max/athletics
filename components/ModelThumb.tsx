"use client";

import { useMemo } from "react";
import { boneLengths, GROUND_Y, type Avatar } from "@/lib/skeleton";
import { poseAt, retargetMotion, type Motion } from "@/lib/motion";
import { Figure } from "./Figure";
import { fitFor } from "./Stage";

/** Static mannequin of a model at time `t`, framed to fit any pose (standing or horizontal). */
export function ModelThumb({ motion, avatar, t, water, style }: { motion: Motion; avatar: Avatar; t: number; water?: boolean; style?: React.CSSProperties }) {
  const bl = boneLengths(avatar);
  const rt = useMemo(() => retargetMotion(motion, avatar, { matchHand: true }), [motion, avatar]);
  const fit = useMemo(() => fitFor(rt.poses, bl.height), [rt, bl.height]);
  const vb = fit
    ? `${fit.minX} ${fit.minY} ${fit.maxX - fit.minX} ${fit.maxY - fit.minY}`
    : `-20 ${GROUND_Y - bl.height * 1.32} 240 ${bl.height * 1.32 + 16}`;
  return (
    <svg viewBox={vb} preserveAspectRatio={fit ? "xMidYMid meet" : "xMidYMax meet"} style={style} aria-hidden="true">
      {!water && <ellipse cx="100" cy="284" rx="40" ry="6" fill="#000" opacity="0.2" />}
      <Figure pose={poseAt(rt.poses, motion.fps, t)} hand={rt.hand} height={bl.height} variant="mannequin" implement={motion.implement} />
    </svg>
  );
}
