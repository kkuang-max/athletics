// Prints each curated reference movement's measures against the published ranges.
// Run: npx tsx scripts/check-reference.ts
import { LIBRARY } from "../lib/library";
import { ALL_MOVEMENTS } from "../lib/catalog";
import { computeMeasures } from "../lib/measures";

let bad = 0;
for (const mv of ALL_MOVEMENTS.filter((m) => m.libraryId)) {
  const lib = LIBRARY.find((l) => l.id === mv.libraryId)!;
  const rs = computeMeasures(lib.motion, mv, lib.motion.phases);
  for (const r of rs) {
    const flag = r.status === "below" || r.status === "above" ? "  <-- outside" : "";
    if (flag) bad++;
    console.log(`${mv.name.padEnd(22)} ${r.label.padEnd(20)} ${r.stage.padEnd(10)} ${String(r.value).padStart(4)}°  ${r.range ? `${r.range.lo}-${r.range.hi}` : "no range"}${flag}`);
  }
}
process.exit(bad ? 1 : 0);
