import { ALL_MOVEMENTS, getModel, type Movement } from "./catalog";
import type { CustomReference } from "./store";

/** Resolve uploaded and catalog references through the same viewer contract. */
export function resolveReference(id: string, references: CustomReference[]) {
  const custom = references.find((r) => r.id === id);
  const movement: Movement | undefined = custom
    ? {
        id: custom.id,
        name: custom.name,
        sport: "custom",
        camera: "Original",
        model: "Your uploaded reference",
        stages: custom.motion.phases.map((p) => p.name),
        measures: [],
      }
    : ALL_MOVEMENTS.find((m) => m.id === id || m.libraryId === id);
  const model = custom
    ? { motion: custom.motion, curated: false }
    : movement
      ? getModel(movement)
      : null;
  return { custom, movement, model };
}
