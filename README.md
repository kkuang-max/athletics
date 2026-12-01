# MotionMirror

Personalized athletic movement visualization: **see yourself do it before you do it.**
Preview reference movements on your own avatar, reconstruct your attempts from video, and compare the two, frame by frame and from any angle.

This is the MVP described in the MotionMirror PRD (v0.1). The scope is one sport (tennis), and the UI follows the *Movement studio* and *Comparison studio* designs.

## Run it

```bash
npm install      # also copies the MediaPipe WASM runtime into public/mediapipe
npm run dev      # http://localhost:3000
```

`npm run build && npm start` for production. Built with Next.js 16 (App Router), React 19, TypeScript, and `@mediapipe/tasks-vision`.

To try it without footage, go to **My movements → Explore with sample attempts**, or use **Record attempt → Generate a simulated attempt**.

## What's in it

| Area | Route | PRD |
| --- | --- | --- |
| Onboarding (sport, experience, goals, avatar) | `/onboarding` | Key screens |
| Home (continue practice, saved movements, goals, recent activity) | `/` | IA: Home |
| Movement library: categories, search, animated previews, Premium items | `/explore` | DM-01 |
| Reference preview on your avatar: save, cues, safety note | `/explore/[id]` | DM-04/05/06 |
| Reference upload → trim → extract motion | `/explore/upload` | DM-02/03 |
| Personal upload or camera recording → validate → reconstruct | `/movements/record` | AM-01…06 |
| Movement studio (Observe) | `/movements/[id]` | MV-01…11, AM-04/05 |
| Comparison studio (side by side / overlay) | `/movements/[id]/compare` | MC-01…08, PT-03 |
| History, organized by skill, key positions over time | `/movements` | PT-01/02/06 |
| Avatar setup (measurements, proportions, handedness, colour) | `/profile/avatar` | AV-01…04, AV-06 |
| Profile: goals, notes, preferences, plan, data export/delete | `/profile` | PT-04/05, privacy NFR |

### How it works

- **Skeleton and retargeting** (`lib/skeleton.ts`): 14-joint 3D skeleton. Retargeting keeps each bone's direction from the source and swaps in the avatar's bone lengths, which come from height and proportion sliders. Planted feet stay planted, and references are mirrored for left-handed athletes.
- **Viewer** (`components/Stage.tsx`, `Figure.tsx`): SVG orthographic 3D projection with depth sorting. Drag to rotate, shift-drag or two fingers to pan, scroll or pinch to zoom, and there are keyboard controls. Layers: trajectory, joint angles, skeleton, and body-part isolation.
- **Pose estimation** (`lib/pose.ts`): MediaPipe Pose Landmarker runs **in the browser**. Each frame's world landmarks are mapped to the skeleton. Missing frames are interpolated, and the result is smoothed and given per-joint confidence. Footage checks flag a missing person, a person too small in frame, feet out of frame, low resolution, and occluded spans (for example, "Frames 42–58: your left arm leaves the camera frame…").
- **Phase alignment** (`lib/analysis.ts`): dynamic time warping on bone-direction features maps the reference's phases onto your attempt. Synchronized playback then time-warps piecewise between phases ("Phases aligned").
- **Differences**: rule-based, observable *positions*, not scores. Examples are elbow height relative to the shoulder line, reach, elbow and knee angles, trunk tilt, off-arm height, and stance width. The largest difference is circled on both figures.

### Transparency and privacy

- Every movement is labelled **Generated**, **Estimated from video** (with a confidence %), or **Retargeted to you**. Low-confidence limbs are drawn dashed, and their spans are hatched on the timeline.
- Videos are processed on the device and never stored or uploaded; only joint positions are kept.
- All data lives in `localStorage`. Profile → *Privacy & data* lets you download it as JSON or delete it.
- The pose model (`pose_landmarker_full.task`) is fetched from Google's MediaPipe model storage on first use.

### Prototype limitations

- No backend yet. The PRD's FastAPI and Supabase services are not wired up, and subscriptions switch locally without payment.
- Library references are hand-authored keyframe animations, not motion capture.
- Reconstruction is single-camera with per-frame grounding, so vertical jumps are flattened.
- Not implemented (P1/P2): avatar from photos, automatic segmentation of repetitions, multi-camera fusion, LLM explanations, drill suggestions, and sharing with coaches.
