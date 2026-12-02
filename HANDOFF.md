# MotionMirror development context

The current implementation and setup are documented in README.md. Work is now based on the repository's `main` branch.

## Progress and completion update — December 2, 2026

- Added `/progress`: body-proportioned movement rehearsal, captured/reference visualization slider, ghost overlay, stage selection, slow playback and camera controls.
- Added full measurement history, focus selection, movement-specific practice goals, session duration and notes, persistence and export inclusion.
- Synthetic samples load once and are kept separate from recorded-attempt history.
- Fixed uploaded custom references opening as not found; they are listed in Explore and use the normal stage/playback viewer.
- Removed artificial local subscription gates and nonfunctional future privacy toggles. The existing tools are accessible without a fake payment flow.
- Added sharing fallback downloads, storage quota warnings, video decode errors/timeouts, editable body fields, request/response validation and IndexedDB transaction completion handling.
- Added `npm test` and `npm run check:reference`; build and lint also pass.

## Boundaries

Data remains local to this browser/device. There is no account backend, synchronization, subscription processing or coach portal. The export is a readable JSON archive, without original video blobs or an import flow.

Published ranges cover tennis serves only. Other movements use illustrative models. The rehearsal slider blends joint positions for visualization; it is not a prediction, a measured improvement, or an individualized biomechanical correction.

Local browser checks cover the progress loop and uploaded custom-reference extraction/playback using a stationary synthetic video fixture. These establish flow behavior, not accuracy on real sport footage. No live Anthropic credentials were available locally, so the deployed AI coach still needs real-video verification with the configured service.
