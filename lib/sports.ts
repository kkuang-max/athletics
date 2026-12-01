/**
 * Sports supported for AI video feedback. Tennis additionally has a curated
 * 3D reference library (lib/library.ts) for side-by-side comparison.
 */
export type Sport = {
  id: string;
  name: string;
  /** Short line shown on the picker. */
  blurb: string;
  skills: string[];
  /** Hand-held implement name, if any (used to phrase handedness). */
  implement?: string;
  /** Camera advice specific to the sport. */
  filming: string;
};

export const SPORTS: Sport[] = [
  { id: "tennis", name: "Tennis", blurb: "Serves, groundstrokes, volleys", implement: "racquet", skills: ["Flat serve", "Kick serve", "Topspin forehand", "One-handed backhand", "Two-handed backhand", "Forehand volley", "Overhead smash", "Split step"], filming: "Film from behind the baseline or side-on, whole body and racquet in frame." },
  { id: "badminton", name: "Badminton", blurb: "Clears, smashes, net play", implement: "racquet", skills: ["Overhead clear", "Jump smash", "Drop shot", "Backhand clear", "Low serve", "High serve", "Net kill", "Footwork to the rear court"], filming: "Side-on from the sideline, include the full jump and landing." },
  { id: "pickleball", name: "Pickleball", blurb: "Dinks, drives, serves", implement: "paddle", skills: ["Serve", "Third-shot drop", "Dink", "Forehand drive", "Backhand drive", "Volley at the kitchen line"], filming: "Side-on at waist height, paddle visible throughout." },
  { id: "table-tennis", name: "Table tennis", blurb: "Loops, pushes, serves", implement: "bat", skills: ["Forehand loop", "Backhand loop", "Forehand drive", "Push", "Pendulum serve", "Block"], filming: "Front or 45° angle, include legs — footwork matters." },
  { id: "swimming", name: "Swimming", blurb: "Strokes, starts, turns", skills: ["Freestyle stroke", "Backstroke", "Breaststroke", "Butterfly", "Flip turn", "Dive start", "Streamline kick"], filming: "Side-on from the pool deck; underwater footage gives the best arm-path view." },
  { id: "running", name: "Running", blurb: "Form, sprint starts, hurdles", skills: ["Distance running form", "Sprint acceleration", "Block start", "Hurdle clearance", "Uphill running"], filming: "Side-on on a flat stretch, camera fixed, several strides in frame." },
  { id: "golf", name: "Golf", blurb: "Full swing, chipping, putting", implement: "club", skills: ["Driver swing", "Iron swing", "Chip shot", "Pitch shot", "Bunker shot", "Putting stroke"], filming: "Face-on or down-the-line at hip height, club head visible at the top." },
  { id: "basketball", name: "Basketball", blurb: "Shooting, layups, defence", skills: ["Jump shot", "Free throw", "Layup", "Crossover dribble", "Defensive slide", "Rebound jump"], filming: "Side-on to the shooting hand, include feet and the release." },
  { id: "soccer", name: "Soccer", blurb: "Shooting, passing, ball control", skills: ["Instep shot", "Side-foot pass", "Long ball", "Header", "First touch", "Penalty kick"], filming: "Side-on to the kicking leg, ball and plant foot in frame." },
  { id: "volleyball", name: "Volleyball", blurb: "Spikes, serves, passing", skills: ["Spike approach", "Jump serve", "Float serve", "Forearm pass", "Overhead set", "Block"], filming: "Side-on for spikes and serves, front-on for passing." },
  { id: "baseball", name: "Baseball / Softball", blurb: "Hitting, pitching, throwing", implement: "bat", skills: ["Batting swing", "Overhand pitch", "Windmill pitch", "Infield throw", "Outfield throw", "Bunt"], filming: "Side-on from the open side, include the stride foot." },
  { id: "cricket", name: "Cricket", blurb: "Batting, bowling, fielding", implement: "bat", skills: ["Fast bowling action", "Spin bowling action", "Cover drive", "Pull shot", "Forward defence", "Fielding throw"], filming: "Side-on to the crease, whole run-up or stance in frame." },
  { id: "boxing", name: "Boxing", blurb: "Punches, stance, footwork", skills: ["Jab", "Cross", "Lead hook", "Uppercut", "Slip and counter", "Stance and footwork"], filming: "Front-on or 45°, guard hand and feet visible." },
  { id: "weightlifting", name: "Weightlifting", blurb: "Squat, deadlift, Olympic lifts", skills: ["Back squat", "Front squat", "Deadlift", "Bench press", "Overhead press", "Clean", "Snatch"], filming: "Side-on at hip height, bar path and feet in frame." },
  { id: "gymnastics", name: "Gymnastics", blurb: "Tumbling, handstands, landings", skills: ["Handstand", "Cartwheel", "Round-off", "Back handspring", "Forward roll", "Stuck landing"], filming: "Side-on with plenty of space above and around the athlete." },
];

export const getSport = (id: string) => SPORTS.find((s) => s.id === id);

export const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Tennis skill names that have a curated 3D reference in the library. */
export const TENNIS_LIBRARY_IDS: Record<string, string> = {
  "Flat serve": "flat-serve",
  "Kick serve": "kick-serve",
  "Topspin forehand": "forehand",
  "One-handed backhand": "one-hand-backhand",
  "Forehand volley": "forehand-volley",
  "Overhead smash": "overhead-smash",
  "Split step": "split-step",
};
