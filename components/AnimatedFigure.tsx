"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Avatar } from "@/lib/skeleton";
import { boneLengths, GROUND_Y } from "@/lib/skeleton";
import { type Motion, duration, poseAt, retargetMotion } from "@/lib/motion";
import { Figure, Ground } from "./Figure";

/** A small looping preview of a motion on the athlete's avatar (cards, home). */
export function AnimatedFigure({
  motion,
  avatar,
  still,
  stillT = 0,
  height = 220,
  mirror = true,
}: {
  motion: Motion;
  avatar: Avatar;
  still?: boolean;
  stillT?: number;
  height?: number;
  mirror?: boolean;
}) {
  const { poses, hand } = useMemo(() => retargetMotion(motion, avatar, { matchHand: mirror }), [motion, avatar, mirror]);
  const bl = boneLengths(avatar);
  const [t, setT] = useState(stillT);
  const raf = useRef<number | null>(null);
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (still || reduce) return;
    const d = duration(motion);
    const start = performance.now();
    const tick = (now: number) => {
      setT((((now - start) / 1000) * 0.6) % (d + 0.4));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [still, reduce, motion]);
  const pose = poseAt(poses, motion.fps, still || reduce ? stillT : Math.min(t, duration(motion)));
  const top = GROUND_Y - bl.height * 1.42;
  return (
    <svg viewBox={`-20 ${top} 240 ${GROUND_Y + 22 - top}`} height={height} style={{ display: "block", width: "100%" }} aria-hidden="true">
      <Ground />
      <Figure pose={pose} hand={hand} height={bl.height} color={avatar.color} build={avatar.build} racquet={!!motion.implement} />
    </svg>
  );
}
