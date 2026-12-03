# MotionMirror

Upload a clip and see your movement measured, rebuilt in 3D, and compared with a model at your proportions.

MotionMirror is a local-first athletic technique studio built with Next.js 16, React 19, TypeScript and MediaPipe. It includes 15 sports, movement references, video pose reconstruction, optional AI coaching, stage-aligned comparison, and reports.

## Run

```sh
npm ci
cp .env.example .env.local
# Add ANTHROPIC_API_KEY for AI coaching.
npm run dev
```

Open http://localhost:3000. For production, run `npm run build && npm start`.

Pose tracking runs in the browser. MediaPipe WASM is copied locally during install; the pose model downloads from Google on first use. AI coaching requires the server-side credentials in `.env.example`. Without credentials, measurement, 3D reconstruction and comparison remain available; the report explains that AI feedback is unavailable.

## What works

- **Analyze:** select a sport and skill, upload/trim video, check footage, reconstruct motion, identify stages and measure angles. AI review uses sampled still frames and joint data, and can be retried from the report.
- **Technique and comparison:** inspect a reference at your body proportions; rotate, slow down, choose stages, and compare against your reconstructed movement.
- **Reports:** review measurements, sources, coaching cues and drills; print/save as PDF; share a text summary, copy it, or download it when browser sharing is unavailable.
- **3D views:** turn, tilt (camera, side, above, below), pan and zoom; the athlete's path through space is shown, not just their pose.
- **Profile:** edit body proportions or estimate them from a photo, choose whether to keep original videos, and delete videos or all local data. Storage failures show a recovery notice instead of silently claiming to save.

To explore without a video, use **Try sample attempts** on Home or My movements. This loads three sample tennis serves once. These are synthetic data, not an assessment of you.

## Data and reference limits

Data is stored in this browser’s localStorage and IndexedDB. There is no account backend, cross-device sync, coach portal, or payment service. Original videos stay on the device. If AI feedback is requested, selected still frames and joint data are sent through the server to Anthropic. Turning off original-video storage does not turn off the sampled frames retained with reports.

Published numerical ranges currently cover tennis serves only, with citations in `lib/research.ts`. Other models are illustrative animations, not measured research or motion capture. Single-camera pose estimates can be noisy; hidden limbs and underwater footage may not track. The app labels uncertainty and still offers frame-based coaching when tracking fails. Changes of about ±3° can be measurement noise.

## Checks

```sh
npm test                 # persistence, samples, models, request validation
npm run check:reference   # curated models vs the sourced ranges
npm run lint
npm run build
```

Live AI output quality requires a configured deployment and real athlete footage; it is not established by local mocked or validation tests.

## Main files

- `components/views/flow/` — the upload → analysis → technique → compare → report walkthrough
- `components/Stage.tsx`, `components/Figure.tsx` — 3D viewer
- `lib/store.ts` — local persistence and actions
- `lib/catalog.ts`, `lib/models.ts`, `lib/library.ts` — movements and animations
- `lib/pose.ts`, `lib/stages.ts`, `lib/measures.ts` — tracking and measurement
- `app/api/analyze/route.ts`, `lib/coach.ts` — validated AI service contract
