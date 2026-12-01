/**
 * What MotionMirror knows about each sport and movement: the stages a video is
 * split into, the camera set-up it needs, and which joint angles are measured
 * at which stage. Reference ranges live separately in lib/research.ts and are
 * only shown when a published source backs them.
 */

import { getLibraryMovement, SLICE_SERVE_MOTION } from "./library";
import { illustrativeModel } from "./models";
import type { Motion } from "./motion";

export type MeasureKey = "frontKneeFlex" | "backKneeFlex" | "trunkIncl" | "elbowFlex" | "offElbowFlex" | "shoulderElev";

export type MeasureDef = {
  key: MeasureKey;
  stage: string;
  /** How to pick the value inside the stage window. */
  pick: "max" | "min" | "start" | "end";
  label: string;
  sub: string;
};

export type Movement = {
  id: string; // `${sport}:${slug}`
  sport: string;
  name: string;
  camera: string;
  model: string; // short description of the stage model
  stages: string[];
  measures: MeasureDef[];
  /** Curated 3D reference animation in lib/library.ts, if any. */
  libraryId?: string;
  /** Serve-type selector shown in settings. */
  variantOf?: string;
};

export type SportDef = { id: string; name: string; how: string; movements: Movement[] };

const SERVE_STAGES = ["Start", "Release", "Loading", "Cocking", "Acceleration", "Contact", "Deceleration", "Finish"];
const GROUND_STAGES = ["Ready", "Unit turn", "Backswing", "Forward swing", "Contact", "Follow-through"];

const serveMeasures: MeasureDef[] = [
  { key: "frontKneeFlex", stage: "Loading", pick: "max", label: "Front knee flexion", sub: "Max knee bend, loading stage (trophy position)" },
  { key: "trunkIncl", stage: "Loading", pick: "end", label: "Trunk inclination", sub: "Lean from vertical, end of loading" },
  { key: "shoulderElev", stage: "Contact", pick: "start", label: "Shoulder elevation", sub: "Hitting arm, at ball impact" },
  { key: "elbowFlex", stage: "Contact", pick: "start", label: "Elbow flexion", sub: "Hitting arm, at ball impact" },
];
const groundMeasures: MeasureDef[] = [
  { key: "frontKneeFlex", stage: "Backswing", pick: "max", label: "Front knee flexion", sub: "Max knee bend while loading" },
  { key: "elbowFlex", stage: "Contact", pick: "start", label: "Elbow flexion", sub: "Hitting arm, at contact" },
  { key: "trunkIncl", stage: "Contact", pick: "start", label: "Trunk inclination", sub: "Lean from vertical, at contact" },
];

type M = Omit<Movement, "id" | "sport">;
function sport(id: string, name: string, how: string, movements: M[]): SportDef {
  return {
    id,
    name,
    how,
    movements: movements.map((m) => ({ ...m, id: `${id}:${m.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`, sport: id })),
  };
}

export const SPORTS: SportDef[] = [
  sport(
    "tennis",
    "Tennis",
    "Serves are broken into the 8 stages of Kovacs & Ellenbecker's model (start to finish); groundstrokes into preparation, swing and follow-through. Serve angles are compared with ranges pooled in a 2024 meta-analysis, and every range shown cites its source.",
    [
      { name: "Flat serve", camera: "Side-on", model: "8-stage serve model", stages: SERVE_STAGES, measures: serveMeasures, libraryId: "flat-serve", variantOf: "serve" },
      { name: "Kick serve", camera: "Side-on", model: "8-stage serve model", stages: SERVE_STAGES, measures: serveMeasures, libraryId: "kick-serve", variantOf: "serve" },
      { name: "Slice serve", camera: "Side-on", model: "8-stage serve model", stages: SERVE_STAGES, measures: serveMeasures, variantOf: "serve" },
      { name: "Forehand", camera: "Side-on or behind", model: "Groundstroke phases", stages: GROUND_STAGES, measures: groundMeasures, libraryId: "forehand" },
      { name: "One-handed backhand", camera: "Side-on or behind", model: "Groundstroke phases", stages: GROUND_STAGES, measures: groundMeasures, libraryId: "one-hand-backhand" },
      { name: "Two-handed backhand", camera: "Side-on or behind", model: "Groundstroke phases", stages: GROUND_STAGES, measures: groundMeasures },
      { name: "Volley", camera: "Front-on", model: "Volley phases", stages: ["Ready", "Set", "Contact", "Recover"], measures: [{ key: "elbowFlex", stage: "Contact", pick: "start", label: "Elbow flexion", sub: "Hitting arm, at contact" }], libraryId: "forehand-volley" },
      { name: "Overhead smash", camera: "Side-on", model: "Overhead phases", stages: ["Ready", "Turn", "Set", "Contact", "Finish"], measures: [{ key: "shoulderElev", stage: "Contact", pick: "start", label: "Shoulder elevation", sub: "Hitting arm, at contact" }, { key: "elbowFlex", stage: "Contact", pick: "start", label: "Elbow flexion", sub: "Hitting arm, at contact" }], libraryId: "overhead-smash" },
    ],
  ),
  sport("golf", "Golf", "Swings are split into address, backswing, downswing, impact and finish. Film face-on or down-the-line at hip height.", [
    { name: "Driver swing", camera: "Face-on or down-the-line", model: "Swing phases", stages: ["Address", "Backswing", "Top", "Downswing", "Impact", "Finish"], measures: [{ key: "trunkIncl", stage: "Address", pick: "start", label: "Spine tilt", sub: "Forward lean at address" }, { key: "frontKneeFlex", stage: "Address", pick: "start", label: "Knee flex", sub: "Lead knee at address" }] },
    { name: "Iron swing", camera: "Face-on or down-the-line", model: "Swing phases", stages: ["Address", "Backswing", "Top", "Downswing", "Impact", "Finish"], measures: [{ key: "trunkIncl", stage: "Address", pick: "start", label: "Spine tilt", sub: "Forward lean at address" }] },
    { name: "Chip shot", camera: "Face-on", model: "Short-game phases", stages: ["Setup", "Backswing", "Impact", "Finish"], measures: [] },
    { name: "Putting stroke", camera: "Face-on", model: "Putting phases", stages: ["Setup", "Backstroke", "Impact", "Follow-through"], measures: [] },
  ]),
  sport("running", "Running", "Each stride is split into contact, midstance, toe-off and swing. Film side-on on a flat stretch with the camera fixed.", [
    { name: "Distance stride", camera: "Side-on", model: "Gait cycle", stages: ["Initial contact", "Midstance", "Toe-off", "Swing"], measures: [{ key: "frontKneeFlex", stage: "Midstance", pick: "max", label: "Stance knee flexion", sub: "Max knee bend in midstance" }, { key: "trunkIncl", stage: "Midstance", pick: "start", label: "Trunk lean", sub: "Lean from vertical" }] },
    { name: "Uphill running", camera: "Side-on", model: "Gait cycle", stages: ["Initial contact", "Midstance", "Toe-off", "Swing"], measures: [{ key: "trunkIncl", stage: "Midstance", pick: "start", label: "Trunk lean", sub: "Lean from vertical" }] },
  ]),
  sport("sprinting", "Sprinting", "Sprints are split into the set position, drive phase and upright running. Film side-on, at hip height.", [
    { name: "Block start", camera: "Side-on", model: "Start phases", stages: ["Set", "Push", "First step", "Drive"], measures: [{ key: "trunkIncl", stage: "Drive", pick: "start", label: "Body lean", sub: "Lean from vertical in the drive" }] },
    { name: "Acceleration", camera: "Side-on", model: "Gait cycle", stages: ["Contact", "Push-off", "Swing"], measures: [{ key: "trunkIncl", stage: "Contact", pick: "start", label: "Body lean", sub: "Lean from vertical" }] },
    { name: "Max-velocity stride", camera: "Side-on", model: "Gait cycle", stages: ["Contact", "Push-off", "Swing"], measures: [] },
  ]),
  sport("basketball", "Basketball", "Shots are split into dip, rise, set point, release and follow-through. Film side-on to the shooting hand, feet in frame.", [
    { name: "Jump shot", camera: "Side-on", model: "Shot phases", stages: ["Dip", "Rise", "Set point", "Release", "Follow-through"], measures: [{ key: "frontKneeFlex", stage: "Dip", pick: "max", label: "Knee flexion", sub: "Max knee bend in the dip" }, { key: "elbowFlex", stage: "Set point", pick: "start", label: "Shooting elbow flexion", sub: "At the set point" }] },
    { name: "Free throw", camera: "Side-on", model: "Shot phases", stages: ["Dip", "Rise", "Set point", "Release", "Follow-through"], measures: [{ key: "elbowFlex", stage: "Set point", pick: "start", label: "Shooting elbow flexion", sub: "At the set point" }] },
    { name: "Layup", camera: "Side-on", model: "Layup phases", stages: ["Gather", "Takeoff", "Release", "Landing"], measures: [] },
  ]),
  sport("soccer", "Soccer", "Kicks are split into approach, plant, backswing, contact and follow-through. Film side-on to the kicking leg.", [
    { name: "Instep shot", camera: "Side-on", model: "Kick phases", stages: ["Approach", "Plant", "Backswing", "Contact", "Follow-through"], measures: [{ key: "backKneeFlex", stage: "Backswing", pick: "max", label: "Kicking knee flexion", sub: "Max knee bend in the backswing" }, { key: "trunkIncl", stage: "Contact", pick: "start", label: "Trunk lean", sub: "At contact" }] },
    { name: "Side-foot pass", camera: "Side-on", model: "Kick phases", stages: ["Approach", "Plant", "Contact", "Follow-through"], measures: [] },
    { name: "Header", camera: "Side-on", model: "Header phases", stages: ["Approach", "Takeoff", "Contact", "Landing"], measures: [] },
  ]),
  sport("volleyball", "Volleyball", "Attacks are split into approach, arm swing, takeoff, contact and landing. Film side-on.", [
    { name: "Spike approach", camera: "Side-on", model: "Attack phases", stages: ["Approach", "Arm swing", "Takeoff", "Contact", "Landing"], measures: [{ key: "frontKneeFlex", stage: "Takeoff", pick: "max", label: "Knee flexion", sub: "Max knee bend before takeoff" }, { key: "shoulderElev", stage: "Contact", pick: "start", label: "Shoulder elevation", sub: "Hitting arm, at contact" }] },
    { name: "Jump serve", camera: "Side-on", model: "Serve phases", stages: ["Toss", "Approach", "Takeoff", "Contact", "Landing"], measures: [] },
    { name: "Forearm pass", camera: "Front-on", model: "Pass phases", stages: ["Ready", "Platform", "Contact", "Follow-through"], measures: [{ key: "frontKneeFlex", stage: "Platform", pick: "max", label: "Knee flexion", sub: "Max knee bend" }] },
  ]),
  sport("baseball", "Baseball", "Pitches follow windup, stride, arm cocking, acceleration and follow-through; swings follow load, stride, swing and contact.", [
    { name: "Overhand pitch", camera: "Side-on", model: "Pitching phases", stages: ["Windup", "Stride", "Arm cocking", "Acceleration", "Release", "Follow-through"], measures: [{ key: "shoulderElev", stage: "Release", pick: "start", label: "Shoulder elevation", sub: "Throwing arm, at release" }] },
    { name: "Batting swing", camera: "Side-on", model: "Swing phases", stages: ["Stance", "Load", "Stride", "Swing", "Contact", "Follow-through"], measures: [{ key: "frontKneeFlex", stage: "Contact", pick: "start", label: "Front knee flexion", sub: "At contact" }] },
    { name: "Infield throw", camera: "Side-on", model: "Throwing phases", stages: ["Gather", "Arm cocking", "Release", "Follow-through"], measures: [] },
  ]),
  sport("softball", "Softball", "Windmill pitches are split into windup, arm circle, stride, release and follow-through.", [
    { name: "Windmill pitch", camera: "Side-on", model: "Windmill phases", stages: ["Windup", "Arm circle", "Stride", "Release", "Follow-through"], measures: [] },
    { name: "Batting swing", camera: "Side-on", model: "Swing phases", stages: ["Stance", "Load", "Stride", "Swing", "Contact", "Follow-through"], measures: [{ key: "frontKneeFlex", stage: "Contact", pick: "start", label: "Front knee flexion", sub: "At contact" }] },
  ]),
  sport("swimming", "Swimming", "Strokes are split into catch, pull, push and recovery; turns into approach, flip, push-off and streamline. Underwater footage usually can't be body-tracked, so swimming feedback comes from the AI coach reviewing your frames.", [
    { name: "Freestyle stroke", camera: "Side-on, underwater", model: "Stroke phases", stages: ["Entry", "Catch", "Pull", "Push", "Recovery"], measures: [] },
    { name: "Backstroke", camera: "Side-on, underwater", model: "Stroke phases", stages: ["Entry", "Catch", "Pull", "Push", "Recovery"], measures: [] },
    { name: "Breaststroke", camera: "Side-on or below, underwater", model: "Stroke phases", stages: ["Glide", "Outsweep", "Insweep", "Recovery", "Kick"], measures: [] },
    { name: "Butterfly", camera: "Side-on, underwater", model: "Stroke phases", stages: ["Entry", "Catch", "Pull", "Push", "Recovery"], measures: [] },
    { name: "Flip turn", camera: "Side-on, underwater", model: "Turn phases", stages: ["Approach", "Tuck", "Flip", "Plant", "Push-off", "Streamline"], measures: [] },
    { name: "Dive start", camera: "Side-on", model: "Start phases", stages: ["Set", "Drive", "Flight", "Entry", "Glide"], measures: [] },
  ]),
  sport("weightlifting", "Weightlifting", "Lifts are split into setup, descent or pull, bottom position and lockout. Film side-on at hip height with the bar path in frame.", [
    { name: "Back squat", camera: "Side-on", model: "Squat phases", stages: ["Setup", "Descent", "Bottom", "Ascent", "Lockout"], measures: [{ key: "frontKneeFlex", stage: "Bottom", pick: "max", label: "Knee flexion", sub: "At the bottom position" }, { key: "trunkIncl", stage: "Bottom", pick: "max", label: "Trunk inclination", sub: "Forward lean at the bottom" }] },
    { name: "Deadlift", camera: "Side-on", model: "Pull phases", stages: ["Setup", "Lift-off", "Knee pass", "Lockout"], measures: [{ key: "trunkIncl", stage: "Setup", pick: "start", label: "Trunk inclination", sub: "At the start of the pull" }] },
    { name: "Overhead press", camera: "Side-on", model: "Press phases", stages: ["Rack", "Press", "Lockout", "Lower"], measures: [{ key: "trunkIncl", stage: "Press", pick: "max", label: "Trunk lean", sub: "Max lean during the press" }] },
    { name: "Clean", camera: "Side-on", model: "Olympic lift phases", stages: ["Setup", "First pull", "Second pull", "Catch", "Recovery"], measures: [] },
    { name: "Snatch", camera: "Side-on", model: "Olympic lift phases", stages: ["Setup", "First pull", "Second pull", "Catch", "Recovery"], measures: [] },
  ]),
  sport("long-jump", "Long jump", "Jumps are split into approach, penultimate step, takeoff, flight and landing. Film side-on at the board.", [
    { name: "Long jump", camera: "Side-on", model: "Jump phases", stages: ["Approach", "Penultimate", "Takeoff", "Flight", "Landing"], measures: [{ key: "frontKneeFlex", stage: "Takeoff", pick: "max", label: "Takeoff knee flexion", sub: "Max knee bend on the board" }, { key: "trunkIncl", stage: "Takeoff", pick: "start", label: "Trunk lean", sub: "At takeoff" }] },
  ]),
  sport("high-jump", "High jump", "Jumps are split into approach, curve, takeoff, bar clearance and landing. Film side-on to the takeoff.", [
    { name: "Fosbury flop", camera: "Side-on", model: "Jump phases", stages: ["Approach", "Curve", "Takeoff", "Clearance", "Landing"], measures: [{ key: "frontKneeFlex", stage: "Takeoff", pick: "max", label: "Takeoff knee flexion", sub: "Max knee bend at takeoff" }] },
  ]),
  sport("javelin", "Javelin", "Throws are split into approach, crossover steps, block, release and follow-through. Film side-on from the throwing-arm side.", [
    { name: "Javelin throw", camera: "Side-on", model: "Throw phases", stages: ["Approach", "Crossover", "Block", "Release", "Follow-through"], measures: [{ key: "frontKneeFlex", stage: "Block", pick: "start", label: "Block knee flexion", sub: "Front knee at the block" }, { key: "elbowFlex", stage: "Release", pick: "start", label: "Elbow flexion", sub: "Throwing arm, at release" }] },
  ]),
  sport("boxing", "Boxing", "Punches are split into guard, load, extension, impact and return. Film front-on or at 45°, guard hand and feet visible.", [
    { name: "Jab", camera: "Front-on or 45°", model: "Punch phases", stages: ["Guard", "Extension", "Impact", "Return"], measures: [{ key: "offElbowFlex", stage: "Impact", pick: "min", label: "Elbow flexion", sub: "Lead (jabbing) arm, at full extension" }] },
    { name: "Cross", camera: "Front-on or 45°", model: "Punch phases", stages: ["Guard", "Load", "Extension", "Impact", "Return"], measures: [{ key: "elbowFlex", stage: "Impact", pick: "min", label: "Elbow flexion", sub: "Punching arm, at full extension" }] },
    { name: "Lead hook", camera: "Front-on or 45°", model: "Punch phases", stages: ["Guard", "Load", "Swing", "Impact", "Return"], measures: [{ key: "elbowFlex", stage: "Impact", pick: "start", label: "Elbow flexion", sub: "Punching arm, at impact" }] },
    { name: "Uppercut", camera: "Front-on or 45°", model: "Punch phases", stages: ["Guard", "Load", "Drive", "Impact", "Return"], measures: [] },
  ]),
];

export const getSportDef = (id: string) => SPORTS.find((s) => s.id === id);

/**
 * The 3D model for a movement: a curated reference from lib/library.ts when
 * one exists, else an illustrative hand-posed model from lib/models.ts.
 */
export function getModel(mv: Movement): { motion: Motion; curated: boolean } | null {
  if (mv.libraryId) {
    const lib = getLibraryMovement(mv.libraryId);
    if (lib) return { motion: lib.motion, curated: true };
  }
  if (mv.id === "tennis:slice-serve") return { motion: SLICE_SERVE_MOTION, curated: false };
  const m = illustrativeModel(mv.id, mv.stages);
  return m ? { motion: m, curated: false } : null;
}
export const ALL_MOVEMENTS = SPORTS.flatMap((s) => s.movements);
export const getMovement = (id: string) => ALL_MOVEMENTS.find((m) => m.id === id);
/** Find a catalog movement for legacy attempts (library id or sport:slug). */
export function movementFor(skillId: string, sportId?: string, skillName?: string): Movement | undefined {
  return (
    getMovement(skillId) ??
    ALL_MOVEMENTS.find((m) => m.libraryId === skillId) ??
    (sportId && skillName ? ALL_MOVEMENTS.find((m) => m.sport === sportId && m.name.toLowerCase() === skillName.toLowerCase()) : undefined)
  );
}
