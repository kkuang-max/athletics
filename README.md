# MotionMirror

Personalized athletic movement visualization: **see yourself do it before you do it.**
Upload a video of your technique in any of 15 sports and an **AI coach** (Claude) tells you whether it's accurate and what to fix. Your movement is also reconstructed on your own avatar, so you can explore it from any angle and compare it with a reference.

This is the MVP described in the MotionMirror PRD (v0.1). The scope is one sport (tennis), and the UI follows the *Movement studio* and *Comparison studio* designs.

## Run it

```bash
npm install      # also copies the MediaPipe WASM runtime into public/mediapipe
cp .env.example .env.local   # then put your Anthropic API key in it
npm run dev      # http://localhost:3000
```

`ANTHROPIC_API_KEY` is read only on the server by `app/api/analyze/route.ts`. Without it, everything else still works and attempts show "AI feedback isn't configured".

`npm run build && npm start` for production. Built with Next.js 16 (App Router), React 19, TypeScript, and `@mediapipe/tasks-vision`.

To try it without footage, go to **My movements → Explore with sample attempts**, or use **Upload video → Generate a simulated attempt** for a tennis skill. Simulated attempts get no AI feedback because there's no video.

## AI coach

1. **Upload video** (`/movements/upload`): pick one of 15 sports (tennis, badminton, pickleball, table tennis, swimming, running, golf, basketball, soccer, volleyball, baseball/softball, cricket, boxing, weightlifting, gymnastics). Then pick a skill from that sport's list, or "Other", and add an optional goal.
2. In the browser, MediaPipe tracks the body and reconstructs it in 3D. If tracking fails (for example, underwater footage), the clip is still analyzed from its frames.
3. Eight still frames, the joint angles at those moments, the reconstruction confidence, and, for tennis skills with a 3D reference, the per-phase differences are POSTed to `/api/analyze`.
4. The route calls **Claude Opus 5.5** (`client.beta.messages.parse` with a Zod schema, `effort: "high"`, server-side refusal fallbacks) and returns structured feedback: a verdict (accurate / mostly accurate / needs work / can't assess), a 0–100 accuracy estimate, strengths, up to 4 prioritized fixes (what was seen, why it matters, a cue, a drill, and the relevant frame), filming tips, and a safety note.
5. The feedback is saved with the attempt and can be re-run. The video itself is never uploaded or stored.

## What's in it

| Area | Route | PRD |
| --- | --- | --- |
| Onboarding (sport, experience, goals, avatar) | `/onboarding` | Key screens |
| Home (continue practice, saved movements, goals, recent activity) | `/` | IA: Home |
| Movement library: categories, search, animated previews, Premium items | `/explore` | DM-01 |
| Reference preview on your avatar: save, cues, safety note | `/explore/[id]` | DM-04/05/06 |
| Reference upload → trim → extract motion | `/explore/upload` | DM-02/03 |
| Video upload: sport → skill → trim → pose tracking → AI coach feedback | `/movements/upload` | AM-01…05, MC-09/10 |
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
- Videos are never stored or uploaded. Pose tracking runs on the device, and only 8 still frames plus joint data are sent to the AI coach.
- All data lives in `localStorage`. Profile → *Privacy & data* lets you download it as JSON or delete it.
- The pose model (`pose_landmarker_full.task`) is fetched from Google's MediaPipe model storage on first use.

### Prototype limitations

- No backend yet. The PRD's FastAPI and Supabase services are not wired up, and subscriptions switch locally without payment.
- Library references are hand-authored keyframe animations, not motion capture.
- Reconstruction is single-camera with per-frame grounding, so vertical jumps are flattened.
- The 3D reference library and side-by-side comparison cover tennis only. Other sports get AI feedback and the 3D reconstruction of your own attempt.
- Not implemented: avatar from photos, automatic segmentation of repetitions, multi-camera fusion, and sharing with coaches.
