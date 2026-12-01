# MotionMirror: hand-off context

Paste this file into a new chat to continue the work. It covers what's been built, how it works, the decisions made so far and what's still open.

## Project

- **What it is:** an athletic technique app. You pick a sport and a movement, then upload a video. The app tracks your body in the browser, measures joint angles per stage, compares them with published research ranges (where we have them) and shows your movement next to a 3D model built to your proportions. An AI coach (Claude) reviews key frames and reports what to fix.
- **Repo:** `github.com/kkuang-max/athletics`. All work is on branch **`claude/blissful-newton-ra4gow`**; nothing has been merged into `main`.
- **Deployed on Vercel** (the user's own project). `ANTHROPIC_API_KEY` is set in Vercel's environment variables.
- **Stack:** Next.js 16.2 (App Router, Turbopack), React 19, TypeScript, Tailwind 4 (mostly custom CSS in `app/globals.css`), `@mediapipe/tasks-vision` (pose estimation), `@anthropic-ai/sdk` with `zod` (AI coach), and `@fontsource/inter` plus `@fontsource/barlow-condensed`.
- `AGENTS.md` says: *"This is NOT the Next.js you know"*. Read `node_modules/next/dist/docs/` before using Next APIs.

## Run

```bash
npm install            # postinstall copies the MediaPipe WASM to public/mediapipe (gitignored)
cp .env.example .env.local   # add ANTHROPIC_API_KEY
npm run dev
```

Useful scripts:
- `npx tsx scripts/check-reference.ts`: checks that the curated tennis models sit inside the published ranges.
- `npx tsx scripts/model-sheet.tsx out.html`: renders a contact sheet of every movement model at every stage, for visual review.

## Design inputs from the user

1. **PRD:** "MotionMirror PRD v0.1", an MVP for recreational athletes. Its principles are visualisation first, learning over scoring, transparency about AI limits and privacy.
2. **Early designs:** "Movement studio" and "Comparison studio". These were superseded by the next set.
3. **Current design pack:** `MotionMirror-screens.zip`, 12 screens. Flow map, Home, Sport, Video (footage check), Processing, Analysis, Technique, Compare, Report, Progress, Explore (movement library) and Profile. The visual language is dark purple "stages" (`#1C1038`/`#2D1C57`), ink `#140B2B`, yellow `#FFD60A`, orange skeleton `#FF7A2F`, a dashed blue ghost (`#6EA8FF`) and beige mannequin models. Display type is italic Barlow Condensed and body text is Inter.

## User's requests so far, in order

1. Build the PRD and designs as a Next.js app (done).
2. Upload only, no camera recording; 15 sports; an AI coach that judges whether the technique is accurate and recommends fixes (done).
3. Flip turn not detected → denser frames, filmstrip trimming, fallback when tracking fails. MediaPipe timestamp crash fixed (done).
4. Vercel font build error → switched to self-hosted Fontsource fonts (done).
5. Short breaststroke clip not assessed → frames every 0.25 s on short clips; the prompt accepts unusual angles (done).
6. Progress bar stuck at "100%" while the AI ran → honest indeterminate state with a timer; client timeout (done).
7. Implement the 12-screen design pack (done).
8. "You vs the model" should work for every sport → illustrative 3D models for all movements (done, commit `504a43f`).

## How it works (file map)

| Area | Files |
| --- | --- |
| Sports, movements, stages, measures | `lib/catalog.ts`: 15 sports (tennis, golf, running, sprinting, basketball, soccer, volleyball, baseball, softball, swimming, weightlifting, long jump, high jump, javelin, boxing). Also `getModel(movement)` and `movementFor()` for legacy attempts |
| Published ranges and citations | `lib/research.ts`: **only verified values** (see below) |
| Curated 3D references (tennis) | `lib/library.ts`: keyframes posed by forward kinematics (`fk`), the 8-stage serve, sample attempts, `SLICE_SERVE_MOTION` |
| Illustrative models (all other movements) | `lib/models.ts`: a joint-angle pose language (`PoseSpec`) and ~45 hand-posed models; `illustrativeModel(id, stages)` |
| Skeleton, retargeting, projection | `lib/skeleton.ts`: 14 joints; avatar with height and segment lengths (`segments`, cm) |
| Motion clips | `lib/motion.ts`: `Motion` type (frames, conf, jointConf, phases, `screen` 2D landmarks, aspect, implement) |
| Pose estimation | `lib/pose.ts`: MediaPipe in the browser; global monotonic `tick()` clock (important); pre-scan bail-out; `captureFrames`, `filmstrip`, `framesFor` |
| Footage check | `lib/footage.ts`: body in frame, camera angle (side-on, front or 45°), FPS via requestVideoFrameCallback, limbs leaving the frame |
| Stage detection | `lib/stages.ts`: serves use events (contact = highest hitting wrist; trophy = max front-knee flexion; release = toss wrist above shoulder). Curated tennis uses DTW against the reference. Everything else uses AI-located stage times, then even splits as a fallback |
| Measures | `lib/measures.ts`: flexion angles per stage (pick max, min, start or end) with per-joint confidence and range status |
| Background analysis job | `lib/job.ts`: a singleton that survives page navigation. Steps: landmarks → 3D → stages → angles → ranges → AI coach. Saves the attempt and the video in IndexedDB |
| AI coach | `app/api/analyze/route.ts`, `lib/coach.ts` (Zod schema), `lib/coachClient.ts` |
| Storage | `lib/store.ts` (localStorage, `useStore`, actions); `lib/videoStore.ts` (IndexedDB originals when "Keep original videos" is on) |
| Screens | `components/views/flow/*`: SportStep, VideoStep, ProcessingView, AnalysisView, TechniqueView, CompareFlowView, ReportView, ProgressView, useAttempt, shared. Plus `components/views/{HomeView,MovementsView,ExploreView,ReferenceView,ProfileView,OnboardingView}.tsx` |
| Rendering | `components/Figure.tsx` (variants: avatar, skeleton, you, ghost, mini, **mannequin**; implements racquet, club, bat); `Stage.tsx` (3D viewport, `fitFor` framing for horizontal poses, ground none/shadow/rings); `VideoSkeleton.tsx` (your video with the tracked skeleton drawn on top); `ModelThumb.tsx`; `flow.tsx` (Stepper, StageChips, RangeBar, MeasureRow) |

Routes: `/`, `/analyze`, `/analyze/video`, `/analyze/processing`, `/movements`, `/movements/[id]` (Analysis), `/movements/[id]/technique`, `/movements/[id]/compare`, `/movements/[id]/report`, `/movements/[id]/progress`, `/explore`, `/explore/[movementId]`, `/explore/upload`, `/profile`, `/onboarding`, `/api/analyze`. Old routes `/movements/upload` and `/profile/avatar` redirect.

## What technique is compared against

There are three layers, and the UI labels each one honestly:

1. **Published research ranges.** These exist only for the **tennis serve** (flat, kick and slice):
   - Front-knee flexion at trophy: 64.5 ± 9.7°, shown as 55–74°. Sources: Jacquier-Bret & Gorce 2024 meta-analysis (*Front Sports Act Living*, PMC11260724) and Hornestam et al. 2021 (*Sensors*, PMC8398391).
   - Trunk inclination at trophy: 25.0 ± 7.1° (18–32°).
   - Shoulder elevation at impact: 110.7 ± 16.9° (94–128°).
   - Elbow flexion at impact: 30.1 ± 15.9° (14–46°).
   - The 8 serve stages come from Kovacs & Ellenbecker 2011 (*Sports Health*, PMC3445225).
   - The design pack's own numbers (47–81°, 67–88°, 85–107°) could **not** be verified, so they aren't used. The user was told and asked for sources.
2. **3D models.** Curated tennis references (flat serve, kick serve, forehand, one-handed backhand, volley, smash) are posed inside the ranges above. Every other movement has an **illustrative** model, hand-posed from common coaching descriptions and **not** derived from research. These are labelled "illustrative" in the UI. Compare and Technique show the athlete against these models stage by stage. For illustrative models, angle differences carry no "correct range".
3. **The AI coach (Claude Opus 5.5).** It judges the technique from the frames against general coaching knowledge for that skill. It gets measured angles and ranges (where they exist) and is told **not to invent numeric ranges or cite studies**.

For every sport except the tennis serve, measured angles show "no published range on file". The real verdict comes from the AI coach plus the illustrative model.

## AI coach details

- Called with `client.beta.messages.parse`: model `claude-opus-5-5`, `effort: "medium"`, Zod output format, `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`, `maxDuration = 120`.
- Input: up to 24 JPEG frames (512 px; one every 0.25 s on short clips, every 0.5 s on long ones), sport, skill, level, hand, goal, pose summary, the movement's stage names, and measures with ranges.
- Output: verdict (accurate / mostly_accurate / needs_work / cannot_assess), accuracy 0–100, headline, summary, strengths, up to 4 fixes (observed, why, how_to_fix, drill, frame), skill_window, stages[{name, t}], footage_feedback and safety_note.
- Client side: 150 s timeout, Cancel aborts the request, and the attempt is saved even if the AI step fails (retry from the Report).
- **Never tested against the real API from this environment** (no key here). It was tested with a mock server via `ANTHROPIC_BASE_URL`.

## Testing approach used

- Each round ran `npx tsc --noEmit`, `npx eslint .` and `npm run build`.
- Playwright (preinstalled Chromium) drove the flows. Headless Chromium can't decode H.264, so test clips are converted to VP9 WebM with ffmpeg.
- A mock Anthropic server stood in for the real API: `ANTHROPIC_API_KEY=dummy ANTHROPIC_BASE_URL=http://localhost:3999` returns canned JSON and captures the frames it was sent.
- Test media: MediaPipe's public `pose.jpg` turned into a short panning clip, and the user's own clips IMG_5784 (an underwater flip turn: MediaPipe can't track it, so it falls back to frames only) and IMG_5626 (breaststroke filmed from below).

## Known limitations and open items

- Illustrative models are approximate. Some poses could be refined; use `scripts/model-sheet.tsx` to review them.
- Underwater swimming can't be body-tracked, so swimming gets AI feedback only (no angles and no skeleton on the video).
- There is no backend. Data lives in localStorage and IndexedDB on one device. "Share reports with coaches" is disabled; "Use my data to improve" only stores the preference. The Premium plan toggles with no payment.
- Research ranges exist only for the tennis serve. More sourced ranges are the most valuable next step (golf, running, squat and others), but add only values verified against the source.
- Nothing has been merged into `main`. The user hasn't asked for a PR yet.
- Real AI output quality and latency on Vercel haven't been confirmed. If requests run past ~60 s, check the Vercel plan's function duration limit.
