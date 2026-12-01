"use client";

import Link from "next/link";
import { useState } from "react";
import type { Avatar } from "@/lib/skeleton";
import type { Motion } from "@/lib/motion";
import { AnimatedFigure } from "./AnimatedFigure";
import { IconLock } from "./Icons";

export function MovementCard({
  href,
  title,
  meta,
  motion,
  avatar,
  stillPhase,
  locked,
  badge,
  mirror = true,
}: {
  href: string;
  title: string;
  meta: string;
  motion: Motion;
  avatar: Avatar;
  stillPhase?: string;
  locked?: boolean;
  badge?: string;
  mirror?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const stillT = motion.phases.find((p) => p.name === stillPhase)?.t ?? 0;
  return (
    <Link
      href={href}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      style={{ textDecoration: "none", display: "flex", flexDirection: "column", gap: 10 }}
    >
      <div className="stage" style={{ height: 220, borderRadius: 24 }}>
        <AnimatedFigure motion={motion} avatar={avatar} still={!hover} stillT={stillT} height={220} mirror={mirror} />
        <div style={{ position: "absolute", left: 14, top: 14, display: "flex", gap: 6 }}>
          {locked && (
            <span className="badge badge-yellow" style={{ gap: 4 }}>
              <IconLock size={12} /> PREMIUM
            </span>
          )}
          {badge && <span className="badge">{badge}</span>}
        </div>
      </div>
      <div>
        <div className="e-x" style={{ fontSize: 26, lineHeight: 1 }}>
          {title}
        </div>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          {meta}
        </div>
      </div>
    </Link>
  );
}
