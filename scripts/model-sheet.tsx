// Renders every movement model at each stage into an HTML contact sheet.
// Run: npx tsx scripts/model-sheet.tsx out.html
import { writeFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ALL_MOVEMENTS, getModel } from "../lib/catalog";
import { DEFAULT_AVATAR, boneLengths } from "../lib/skeleton";
import { poseAt, retargetMotion } from "../lib/motion";
import { Figure } from "../components/Figure";

const bl = boneLengths(DEFAULT_AVATAR);
const rows: string[] = [];
for (const mv of ALL_MOVEMENTS) {
  const m = getModel(mv);
  if (!m) {
    rows.push(`<h3>${mv.id}: NO MODEL</h3>`);
    continue;
  }
  const { poses, hand } = retargetMotion(m.motion, DEFAULT_AVATAR, { matchHand: true });
  const xs = poses.flatMap((p) => p.map((v) => v[0]));
  const ys = poses.flatMap((p) => p.map((v) => v[1]));
  const minX = Math.min(...xs) - 30, maxX = Math.max(...xs) + 30, minY = Math.min(...ys) - 40, maxY = 290;
  const cells = m.motion.phases.map((ph) => {
    const svg = renderToStaticMarkup(
      h("svg", { viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`, width: 150, height: 170, style: { background: "#1C1038" } },
        h("line", { x1: minX, x2: maxX, y1: 284, y2: 284, stroke: "#555" }),
        h(Figure, { pose: poseAt(poses, m.motion.fps, ph.t), hand, height: bl.height, variant: "mannequin", implement: m.motion.implement })),
    );
    return `<figure>${svg}<figcaption>${ph.name}</figcaption></figure>`;
  });
  rows.push(`<h3>${mv.id}${m.curated ? " (curated)" : ""}</h3><div class=r>${cells.join("")}</div>`);
}
writeFileSync(process.argv[2], `<html><body style="font:12px sans-serif;margin:8px"><style>.r{display:flex;gap:4px}figure{margin:0}h3{margin:6px 0 2px}</style>${rows.join("")}</body></html>`);
