# MotionMirror

See a movement on your own body model, practise one change, and track what changes over time.

MotionMirror is a local-first athletic technique studio built with Next.js 16, React 19, TypeScript and MediaPipe. It includes 15 sports, movement references, video pose reconstruction, optional AI coaching, stage-aligned comparison, reports, and a progress/practice workspace.

## Run

```sh
npm ci
cp .env.example .env.local
# Add ANTHROPIC_API_KEY for AI coaching.
npm run dev
```

Open http://localhost:3000. For production, run `npm run build && npm start`.

Pose tracking runs in the browser. MediaPipe WASM is copied locally during install; the pose model downloads from Google on first use. AI coaching requires the server-side credentials in `.env.example`. Without credentials, measurement, visualization, reference playback, practice and progress tracking remain available; the report explains that AI feedback is unavailable.

## What works

- **Analyze:** select a sport and skill, upload/trim video, check footage, reconstruct motion, identify stages and measure angles. AI review uses sampled still frames and joint data, and can be retried from the report.
- **Technique and comparison:** inspect a reference at your body proportions; rotate, slow down, choose stages, and compare against your reconstructed movement.
- **My progress:** select any movement, choose a captured attempt, and explore the visual transition from captured form to reference form. Play or scrub the movement, select a stage, rotate, and toggle the original as a ghost. The visual blend is an illustrative rehearsal, not a prediction or a personalized correction.
- **History:** follow each measured angle across attempts, see published ranges where available, and set a focus. Synthetic sample attempts are labelled and excluded from real-attempt history when real attempts exist. A larger angle is not automatically an improvement.
- **Practice:** create and complete movement-specific goals; record session duration and notes; review or remove sessions. Practice history survives browser reloads and is included in the data export.
- **Library:** browse/search every sport, view models, upload custom reference videos, and reopen or delete those references. All local tools are available without prototype payment switches or artificial limits.
- **Reports:** review measurements, sources, coaching cues and drills; print/save as PDF; share a text summary, copy it, or download it when browser sharing is unavailable.
- **Profile:** edit body proportions or estimate them from a photo, manage sports and handedness, choose whether to keep original videos, download data, and delete videos or all local data. Storage failures show a recovery notice instead of silently claiming to save.

To explore without a video, open **My progress → Try sample attempts**. This loads three sample tennis serves once. These are synthetic data, not an assessment of you.

## Data and reference limits

Data is stored in this browser’s localStorage and IndexedDB. There is no account backend, cross-device sync, coach portal, or payment service. Data exports include reports, motion, still frames, goals and practice notes; original video blobs are not included. The data export is a readable JSON archive, not an in-app restore flow.

Original videos stay on the device. If AI feedback is requested, selected still frames and joint data are sent through the server to Anthropic. Turning off original-video storage does not turn off the sampled frames retained with reports.

Published numerical ranges currently cover tennis serves only, with citations in `lib/research.ts`. Other models are illustrative animations, not measured research or motion capture. Single-camera pose estimates can be noisy; hidden limbs and underwater footage may not track. The app labels uncertainty and still offers frame-based coaching when tracking fails. Changes of about ±3° can be measurement noise.

## Checks

```sh
npm test                 # persistence, history, models, references, request validation
npm run check:reference   # curated models vs the sourced ranges
npm run lint
npm run build
```

Browser verification covers progress empty/sample states, playback/stage selection, reference visualization, movement selection, goal completion, focus selection, practice logging, reload persistence, and desktop/mobile layouts. A stationary synthetic WebM fixture was also uploaded through tracking, measurement, comparison, reporting and progress, and through custom-reference extraction/playback. Live AI output quality requires a configured deployment and real athlete footage; it is not established by local mocked or validation tests.

## Main files

- `components/views/JourneyView.tsx` — rehearsal, history, goals and practice
- `lib/journey.ts` — matching history, legacy measurements and range distance
- `lib/reference.ts` — uploaded and catalog reference resolution
- `lib/store.ts` — local persistence and actions
- `lib/catalog.ts`, `lib/models.ts`, `lib/library.ts` — movements and animations
- `lib/pose.ts`, `lib/stages.ts`, `lib/measures.ts` — tracking and measurement
- `app/api/analyze/route.ts`, `lib/coach.ts` — validated AI service contract
