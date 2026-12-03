import { useId } from "react";
import { useTilt } from "./viewTilt";
import {
  J,
  LIMBS,
  type BodyPart,
  type JointName,
  type Pose,
  pelvisOf,
  project,
  racquetOf,
  partOf,
  jointAngles,
} from "@/lib/skeleton";

export type FigureVariant = "avatar" | "skeleton" | "you" | "ghost" | "mini" | "mannequin";

type Props = {
  pose: Pose;
  hand: "r" | "l";
  height: number; // avatar height in DU (for proportional stroke widths)
  yaw?: number;
  variant?: FigureVariant;
  color?: string;
  build?: number;
  racquet?: boolean;
  /** Implement held in the dominant hand; overrides `racquet`. */
  implement?: "racquet" | "club" | "bat";
  isolate?: BodyPart;
  /** Per-joint confidence, 0..1. Low-confidence limbs are drawn dashed. */
  jointConf?: number[];
  highlight?: JointName | null;
  showAngles?: boolean;
  background?: string;
  /** Yellow arc + label at a joint (e.g. the model's knee angle). */
  marks?: { joint: JointName; label: string }[];
};

type El = { depth: number; node: React.ReactNode; key: string };

const LOW = 0.6;

export function Figure({
  pose,
  hand,
  height,
  yaw = 0,
  variant = "avatar",
  color = "#E9E4F7",
  build = 1,
  racquet: racquetProp = false,
  implement,
  isolate = "full",
  jointConf,
  highlight,
  showAngles = false,
  background = "#1C1038",
  marks,
}: Props) {
  const gid = useId().replace(/:/g, "");
  const tilt = useTilt();
  const k = height / 262.5;
  const P = pose.map((v) => project(v, yaw, tilt));
  const pelvis = project(pelvisOf(pose), yaw, tilt);
  const pt = (j: JointName) => P[J[j]];
  const inPart = (j: JointName) => partOf(j, hand).includes(isolate);
  const fade = (a: JointName, b: JointName) => (isolate === "full" || (inPart(a) && inPart(b)) ? 1 : 0.18);
  const low = (a: JointName, b?: JointName) =>
    !!jointConf && (jointConf[J[a]] < LOW || (b ? jointConf[J[b]] < LOW : false));
  const els: El[] = [];

  const stroke =
    variant === "you"
      ? "#FF7A2F"
      : variant === "ghost"
        ? "#6EA8FF"
        : variant === "mini"
          ? "#140B2B"
          : variant === "mannequin"
            ? "#2A2438"
            : color;

  if (variant === "mannequin") {
    const g = `url(#mm${gid})`;
    const kk = k * build;
    const seg = (a: JointName | { x: number; y: number; d: number }, b: JointName, w1: number, w2: number, key: string, op = 1) => {
      const pa = typeof a === "string" ? pt(a) : a;
      const pb = pt(b);
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l;
      const ny = dx / l;
      const W1 = w1 * kk;
      const W2 = w2 * kk;
      els.push({
        key,
        depth: (pa.d + pb.d) / 2,
        node: (
          <g opacity={op}>
            <polygon
              points={`${pa.x + nx * W1},${pa.y + ny * W1} ${pb.x + nx * W2},${pb.y + ny * W2} ${pb.x - nx * W2},${pb.y - ny * W2} ${pa.x - nx * W1},${pa.y - ny * W1}`}
              fill={g}
            />
            <circle cx={pa.x} cy={pa.y} r={W1} fill={g} />
            <circle cx={pb.x} cy={pb.y} r={W2} fill={g} />
          </g>
        ),
      });
    };
    const limbOp = (a: JointName, b: JointName) => fade(a, b);
    seg("rHip", "rKnee", 10, 6.5, "rt", limbOp("rHip", "rKnee"));
    seg("rKnee", "rAnk", 6.5, 4, "rs", limbOp("rKnee", "rAnk"));
    seg("lHip", "lKnee", 10, 6.5, "lt", limbOp("lHip", "lKnee"));
    seg("lKnee", "lAnk", 6.5, 4, "ls", limbOp("lKnee", "lAnk"));
    seg("rSh", "rEl", 6.5, 5, "rua", limbOp("rSh", "rEl"));
    seg("rEl", "rWr", 5, 3, "rfa", limbOp("rEl", "rWr"));
    seg("lSh", "lEl", 6.5, 5, "lua", limbOp("lSh", "lEl"));
    seg("lEl", "lWr", 5, 3, "lfa", limbOp("lEl", "lWr"));
    // torso: shoulders, a slightly narrower waist, hips
    const rs = pt("rSh");
    const ls = pt("lSh");
    const rh = pt("rHip");
    const lh = pt("lHip");
    const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const cx = (rs.x + ls.x + rh.x + lh.x) / 4;
    const waist = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const w = lerp(a, b, 0.5);
      return { x: cx + (w.x - cx) * 0.82, y: w.y };
    };
    const torso = [rs, ls, waist(ls, lh), lh, rh, waist(rs, rh)];
    const trunkOp = isolate === "full" || isolate === "trunk" ? 1 : 0.18;
    // chest depth: a capsule from shoulders to hips so the trunk keeps its
    // thickness when seen side-on or end-on
    const sm = { x: (rs.x + ls.x) / 2, y: (rs.y + ls.y) / 2 };
    const hm = { x: (rh.x + lh.x) / 2, y: (rh.y + lh.y) / 2 };
    els.push({
      key: "chest",
      depth: (rs.d + ls.d + rh.d + lh.d) / 4 - 0.1,
      node: <line x1={sm.x + (hm.x - sm.x) * 0.08} y1={sm.y + (hm.y - sm.y) * 0.08} x2={hm.x} y2={hm.y} stroke={g} strokeWidth={24 * kk} strokeLinecap="round" opacity={trunkOp} />,
    });
    els.push({
      key: "torso",
      depth: (rs.d + ls.d + rh.d + lh.d) / 4,
      node: (
        <polygon points={torso.map((p) => `${p.x},${p.y}`).join(" ")} fill={g} stroke={g} strokeWidth={8 * kk} strokeLinejoin="round" opacity={trunkOp} />
      ),
    });
    const h = pt("head");
    const nk = pt("neck");
    els.push({
      key: "neck",
      depth: nk.d - 0.5,
      node: <line x1={nk.x} y1={nk.y} x2={(nk.x * 2 + h.x) / 3} y2={(nk.y * 2 + h.y) / 3} stroke={g} strokeWidth={10 * kk} strokeLinecap="round" opacity={trunkOp} />,
    });
    els.push({
      key: "head",
      depth: h.d + 0.5,
      node: <ellipse cx={h.x} cy={h.y} rx={12 * k} ry={14.5 * k} fill={`url(#mh${gid})`} opacity={trunkOp} />,
    });
  } else if (variant === "avatar") {
    const limbW = 11 * k * build;
    // torso
    const torso = [pt("rSh"), pt("lSh"), pt("lHip"), pt("rHip")];
    els.push({
      key: "torso",
      depth: (torso.reduce((s, p) => s + p.d, 0) / 4) - 4,
      node: (
        <polygon
          points={torso.map((p) => `${p.x},${p.y}`).join(" ")}
          fill={color}
          stroke={color}
          strokeWidth={10 * k * build}
          strokeLinejoin="round"
          opacity={isolate === "full" || isolate === "trunk" ? 1 : 0.18}
        />
      ),
    });
    const shMid = { x: (pt("rSh").x + pt("lSh").x) / 2, y: (pt("rSh").y + pt("lSh").y) / 2 };
    els.push({
      key: "neck",
      depth: pt("neck").d - 3,
      node: (
        <line
          x1={pt("neck").x}
          y1={pt("neck").y}
          x2={shMid.x}
          y2={shMid.y}
          stroke={color}
          strokeWidth={10 * k * build}
          strokeLinecap="round"
          opacity={isolate === "full" || isolate === "trunk" ? 1 : 0.18}
        />
      ),
    });
    for (const [a, b] of LIMBS) {
      const pa = pt(a);
      const pb = pt(b);
      const uncertain = low(a, b);
      els.push({
        key: `${a}-${b}`,
        depth: (pa.d + pb.d) / 2,
        node: (
          <g opacity={fade(a, b)}>
            <line
              x1={pa.x}
              y1={pa.y}
              x2={pb.x}
              y2={pb.y}
              stroke={color}
              strokeOpacity={uncertain ? 0.4 : 1}
              strokeWidth={limbW}
              strokeLinecap="round"
            />
            {uncertain && (
              <line
                x1={pa.x}
                y1={pa.y}
                x2={pb.x}
                y2={pb.y}
                stroke="#FFD60A"
                strokeWidth={1.5}
                strokeDasharray="3 4"
                strokeLinecap="round"
              />
            )}
            {/elbow|El|Knee/.test(b) && <circle cx={pb.x} cy={pb.y} r={2.5 * k} fill="#1C1038" opacity={0.55} />}
          </g>
        ),
      });
    }
    const h = pt("head");
    els.push({
      key: "head",
      depth: h.d,
      node: (
        <circle
          cx={h.x}
          cy={h.y}
          r={14 * k}
          fill={color}
          opacity={isolate === "full" || isolate === "trunk" ? (low("head") ? 0.5 : 1) : 0.18}
        />
      ),
    });
  } else {
    // line-art variants: skeleton / you / ghost / mini
    const ghost = variant === "ghost";
    const w = variant === "mini" ? 3 : 3;
    const segs: [JointName | "pelvis", JointName | "pelvis"][] = [
      ...LIMBS,
      ["neck", "rSh"],
      ["neck", "lSh"],
      ["rHip", "lHip"],
      ["neck", "pelvis"],
    ];
    const at = (j: JointName | "pelvis") => (j === "pelvis" ? pelvis : pt(j));
    if (ghost) {
      const torso = [pt("rSh"), pt("lSh"), pt("lHip"), pt("rHip")];
      els.push({
        key: "gtorso",
        depth: -999,
        node: (
          <polygon
            points={torso.map((p) => `${p.x},${p.y}`).join(" ")}
            fill={stroke}
            fillOpacity={0.18}
            stroke={stroke}
            strokeWidth={2}
            strokeDasharray="5 4"
            strokeLinejoin="round"
            opacity={isolate === "full" || isolate === "trunk" ? 1 : 0.25}
          />
        ),
      });
    }
    for (const [a, b] of segs) {
      if (ghost && (a === "neck" || b === "pelvis" || (a === "rHip" && b === "lHip"))) continue;
      const pa = at(a);
      const pb = at(b);
      const ja = (a === "pelvis" ? "rHip" : a) as JointName;
      const jb = (b === "pelvis" ? "rHip" : b) as JointName;
      const uncertain = low(ja, jb);
      els.push({
        key: `${a}-${b}`,
        depth: (pa.d + pb.d) / 2,
        node: ghost ? (
          <g opacity={fade(ja, jb)}>
            <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={stroke} strokeOpacity={0.22} strokeWidth={13 * k} strokeLinecap="round" />
            <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={stroke} strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
          </g>
        ) : (
          <line
            x1={pa.x}
            y1={pa.y}
            x2={pb.x}
            y2={pb.y}
            stroke={stroke}
            strokeWidth={w}
            strokeLinecap="round"
            strokeDasharray={uncertain ? "4 4" : undefined}
            opacity={fade(ja, jb) * (uncertain ? 0.6 : 1)}
          />
        ),
      });
    }
    const h = pt("head");
    els.push({
      key: "head",
      depth: h.d,
      node: ghost ? (
        <circle cx={h.x} cy={h.y} r={14 * k} fill={stroke} fillOpacity={0.18} stroke={stroke} strokeWidth={2} strokeDasharray="5 4" />
      ) : (
        <circle cx={h.x} cy={h.y} r={13 * k} fill="none" stroke={stroke} strokeWidth={w} opacity={fade("head", "neck")} />
      ),
    });
    if (!ghost) {
      const dotFill = variant === "mini" ? "#F4F2F8" : variant === "skeleton" ? "#FFFFFF" : background;
      (["rSh", "lSh", "rEl", "lEl", "rWr", "lWr", "rHip", "lHip", "rKnee", "lKnee", "rAnk", "lAnk", "neck"] as JointName[]).forEach(
        (j) => {
          const p = pt(j);
          els.push({
            key: `dot-${j}`,
            depth: p.d + 0.5,
            node: (
              <circle
                cx={p.x}
                cy={p.y}
                r={4}
                fill={dotFill}
                stroke={variant === "skeleton" ? "#1C1038" : stroke}
                strokeWidth={2.5}
                opacity={fade(j, j) * (low(j) ? 0.5 : 1)}
              />
            ),
          });
        },
      );
    }
  }

  const kind = implement ?? (racquetProp ? "racquet" : undefined);
  const racquet = kind === "racquet";
  if (kind === "club" || kind === "bat") {
    const el = pose[J[`${hand}El`]];
    const wr = pose[J[`${hand}Wr`]];
    const d = [wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const len = (kind === "club" ? 0.5 : 0.42) * height;
    const tip: [number, number, number] = [wr[0] + (d[0] / l) * len, wr[1] + (d[1] / l) * len, wr[2] + (d[2] / l) * len];
    const g = project(wr, yaw, tilt);
    const e = project(tip, yaw, tilt);
    const ghost = variant === "ghost";
    const sw = (variant === "avatar" || variant === "mannequin" ? 3 : 2.2) * (kind === "bat" ? 1 : 0.8);
    els.push({
      key: "implement",
      depth: (g.d + e.d) / 2 + 1,
      node: (
        <g opacity={isolate === "full" || isolate === "arm" ? 1 : 0.18}>
          {kind === "bat" ? (
            <line x1={g.x} y1={g.y} x2={e.x} y2={e.y} stroke={stroke} strokeWidth={sw * 2.2 * k} strokeLinecap="round" strokeDasharray={ghost ? "4 3" : undefined} />
          ) : (
            <>
              <line x1={g.x} y1={g.y} x2={e.x} y2={e.y} stroke={stroke} strokeWidth={sw * k} strokeLinecap="round" strokeDasharray={ghost ? "4 3" : undefined} />
              <circle cx={e.x} cy={e.y} r={4 * k} fill={stroke} opacity={ghost ? 0.5 : 1} />
            </>
          )}
        </g>
      ),
    });
  }
  if (racquet) {
    const r = racquetOf(pose, hand, { height });
    const g = project(r.grip, yaw, tilt);
    const th = project(r.throat, yaw, tilt);
    const c = project(r.center, yaw, tilt);
    const dx = c.x - g.x;
    const dy = c.y - g.y;
    const l2 = Math.hypot(dx, dy) / ((r.center[0] - r.grip[0]) ** 2 + (r.center[1] - r.grip[1]) ** 2 + (r.center[2] - r.grip[2]) ** 2) ** 0.5;
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    const ghost = variant === "ghost";
    const sw = variant === "avatar" || variant === "mannequin" ? 3.5 * k : 2.5;
    const dash = ghost ? "4 3" : undefined;
    els.push({
      key: "racquet",
      depth: c.d + 1,
      node: (
        <g opacity={isolate === "full" || isolate === "arm" ? 1 : 0.18}>
          <line x1={g.x} y1={g.y} x2={th.x} y2={th.y} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeDasharray={dash} />
          <ellipse
            cx={c.x}
            cy={c.y}
            rx={Math.max(0.3, l2) * r.rx}
            ry={r.ry}
            transform={`rotate(${ang} ${c.x} ${c.y})`}
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
            strokeDasharray={dash}
          />
        </g>
      ),
    });
  }

  els.sort((a, b) => a.depth - b.depth);

  let angleEls: React.ReactNode = null;
  if (showAngles) {
    const ang = jointAngles(pose, hand);
    const o = hand === "r" ? "l" : "r";
    const items: [JointName, number][] = [
      [`${hand}El` as JointName, ang.elbow],
      [`${o}Knee` as JointName, ang.frontKnee],
    ];
    angleEls = items.map(([j, v]) => {
      const p = pt(j);
      const left = p.x < 100;
      return (
        <g key={j} aria-hidden="true">
          <circle cx={p.x} cy={p.y} r={9} fill="none" stroke="#FFD60A" strokeWidth={1.2} strokeDasharray="2 2" />
          <rect x={left ? p.x - 40 : p.x + 12} y={p.y - 8} width={28} height={16} rx={8} fill="#FFD60A" />
          <text
            x={left ? p.x - 26 : p.x + 26}
            y={p.y + 4}
            textAnchor="middle"
            fontSize={10}
            fontWeight={700}
            fill="#140B2B"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {Math.round(v)}°
          </text>
        </g>
      );
    });
  }

  const hl = highlight ? pt(highlight) : null;
  return (
    <g>
      {variant === "mannequin" && (
        <defs>
          <linearGradient id={`mm${gid}`} gradientUnits="userSpaceOnUse" x1="40" y1="-40" x2="170" y2="300">
            <stop offset="0" stopColor="#E4DED4" />
            <stop offset="1" stopColor="#9C958A" />
          </linearGradient>
          <radialGradient id={`mh${gid}`} cx="0.4" cy="0.35" r="0.7" fx="0.35" fy="0.3">
            <stop offset="0" stopColor="#E4DED4" />
            <stop offset="1" stopColor="#9C958A" />
          </radialGradient>
        </defs>
      )}
      {els.map((e) => (
        <g key={e.key}>{e.node}</g>
      ))}
      {hl && <circle cx={hl.x} cy={hl.y} r={12} fill="none" stroke="#FFD60A" strokeWidth={2} />}
      {angleEls}
      {marks?.map((m) => {
        const p = pt(m.joint);
        return (
          <g key={m.joint} aria-hidden="true">
            <path d={`M ${p.x - 9} ${p.y - 6} A 11 11 0 0 1 ${p.x + 9} ${p.y - 6}`} fill="none" stroke="#FFD60A" strokeWidth={2} strokeLinecap="round" />
            <text x={p.x - 14} y={p.y + 4} textAnchor="end" fontSize={11} fontWeight={700} fill="#FFD60A" style={{ fontFamily: "var(--font-display)" }}>
              {m.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Dashed trajectory of the racquet head (or hitting wrist) across a clip. */
export function Trajectory({
  poses,
  hand,
  height,
  yaw,
  racquet,
  color = "#FFD60A",
  dash = "3 5",
  upTo,
}: {
  poses: Pose[];
  hand: "r" | "l";
  height: number;
  yaw: number;
  racquet: boolean;
  color?: string;
  dash?: string;
  upTo?: number;
}) {
  const tilt = useTilt();
  const step = Math.max(1, Math.floor(poses.length / 90));
  const pts: string[] = [];
  const last = upTo === undefined ? poses.length - 1 : Math.min(poses.length - 1, upTo);
  for (let i = 0; i <= last; i += step) {
    const p = racquet ? racquetOf(poses[i], hand, { height }).center : poses[i][J[`${hand}Wr`]];
    const q = project(p, yaw, tilt);
    pts.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`);
  }
  if (pts.length < 2) return null;
  return (
    <polyline
      points={pts.join(" ")}
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeDasharray={dash}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={0.9}
    />
  );
}

export function Ground() {
  const tilt = useTilt();
  // the rings are a floor circle seen from slightly above (~10°); tilting the
  // view opens them up (from above) or flips them (from below)
  const p = ((tilt.pitch + 10) * Math.PI) / 180;
  const squash = Math.max(0.02, Math.abs(Math.sin(p)));
  const cy = tilt.pitch ? project([100, 284, 0], 0, tilt).y : 284;
  const below = tilt.pitch + 10 < 0;
  return (
    <g aria-hidden="true" opacity={below ? 0.55 : 1}>
      <ellipse cx="100" cy={cy} rx="92" ry={92 * squash} fill="none" stroke="#B7A9E0" strokeOpacity="0.5" strokeWidth="1.2" strokeDasharray={below ? "4 4" : undefined} />
      <ellipse cx="100" cy={cy} rx="56" ry={56 * squash} fill="none" stroke="#B7A9E0" strokeOpacity="0.4" strokeWidth="1" strokeDasharray={below ? "4 4" : undefined} />
      <line x1="8" y1={cy} x2="192" y2={cy} stroke="#B7A9E0" strokeOpacity="0.3" strokeWidth="1" />
      <line x1="100" y1="268" x2="100" y2="300" stroke="#B7A9E0" strokeOpacity="0.3" strokeWidth="1" />
    </g>
  );
}

/** Small static preview used in thumbnails and library cards. */
export function MiniFigure({
  pose,
  hand,
  height,
  width = 28,
  h = 44,
  racquet = false,
  dark = false,
}: {
  pose: Pose;
  hand: "r" | "l";
  height: number;
  width?: number;
  h?: number;
  racquet?: boolean;
  dark?: boolean;
}) {
  const top = 284 - height * 1.45;
  return (
    <svg viewBox={`-20 ${top} 240 ${284 - top + 6}`} width={width} height={h} aria-hidden="true" style={{ display: "block" }}>
      <Figure
        pose={pose}
        hand={hand}
        height={height}
        variant={dark ? "avatar" : "mini"}
        racquet={racquet}
      />
    </svg>
  );
}
