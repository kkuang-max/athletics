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

## The analysis flow

`Home → New analysis → 1 Sport → 2 Video → Processing → 3 Analysis → 4 Technique → 5 Compare → 6 Report → practise → Progress`

| Screen | Route | What it does |
| --- | --- | --- |
| Home | `/` | Latest report, current focus with its trend across attempts, recent analyses (including one still processing) |
| 1 · Sport | `/analyze` | 15 sports, with movements per sport. Each movement has its own stage model and camera set-up (`lib/catalog.ts`) |
| 2 · Video | `/analyze/video` | Upload and trim the clip. A footage check covers whole body in frame, camera angle, frame rate and limbs leaving the frame. Settings: hand, serve type |
| Processing | `/analyze/processing` | Live skeleton on your frames, 3D rebuild, stages, angles, ranges, then AI coach review. Runs as a background job, so you can leave the page |
| 3 · Analysis | `/movements/[id]` | Your video with the tracked skeleton and stage chips. Angles measured per stage against published ranges, with confidence |
| 4 · Technique | `/movements/[id]/technique` | Mannequin model built to your limb lengths, posed inside the published ranges. Findings cite their sources, plus an overlay of you against the model |
| 5 · Compare | `/movements/[id]/compare` | Your video and the model locked to the same stage (side by side or overlaid), with synced timelines |
| 6 · Report | `/movements/[id]/report` | Summary, findings (what to change and how to practise), AI coach observations, limits and sources. Export to PDF (print) and share a summary |
| Progress | `/movements/[id]/progress` | This attempt against the previous one: change per measure, then set your next focus |
| Library | `/explore`, `/explore/[movement]` | Movements per sport, how each sport is analysed, and a viewer for each model |
| Profile | `/profile` | Body segment lengths (cm, or estimated from a photo), sports with level and hand, privacy toggles, data export and deletion, plan |

### Research ranges: verified only

`lib/research.ts` lists every reference range shown in the app, each with its source. At the moment these cover the tennis serve (flat, kick and slice):

| Measure | Range shown | Source |
| --- | --- | --- |
| Front knee flexion, trophy (end of loading) | 55–74° (64.5 ± 9.7°) | Jacquier-Bret & Gorce 2024 meta-analysis; Hornestam et al. 2021 |
| Trunk inclination, trophy | 18–32° (25.0 ± 7.1°) | Jacquier-Bret & Gorce 2024 |
| Shoulder elevation, ball impact | 94–128° (110.7 ± 16.9°) | Jacquier-Bret & Gorce 2024 |
| Elbow flexion, ball impact | 14–46° (30.1 ± 15.9°) | Jacquier-Bret & Gorce 2024 |

The serve's 8 stages follow Kovacs & Ellenbecker (2011). Other movements show measured angles with "no published range on file", plus the AI coach's feedback. The AI is told not to invent ranges or cite studies. `npx tsx scripts/check-reference.ts` checks that the curated 3D reference models sit inside these ranges.

### How it works

- **Pose and video** (`lib/pose.ts`, `components/VideoSkeleton.tsx`): MediaPipe runs in the browser and produces 3D joints (for angles) and 2D screen positions (for the skeleton drawn over your video). Originals are kept in IndexedDB only while "Keep original videos" is on.
- **Stages** (`lib/stages.ts`): serves use detected events: contact is the highest point of the hitting hand, trophy is the deepest front-knee bend before it, and release is the toss hand passing the shoulder. Other modelled tennis strokes are aligned to their 3D reference with DTW. Everything else uses stage times the AI coach reads from your frames.
- **Measures** (`lib/measures.ts`): flexion angles in the research convention, picked per stage (max, min, start or end), with per-joint confidence.
- **Model** (`components/Figure.tsx`, mannequin variant): the reference is posed by forward kinematics (`lib/library.ts`) and retargeted to your segment lengths and handedness.
- **AI coach** (`app/api/analyze/route.ts`): Claude Opus 5.5 with a structured-output schema. It gets the frames, joint angles and range comparisons, and returns a verdict, strengths, fixes, stage times, filming tips and a safety note.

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
