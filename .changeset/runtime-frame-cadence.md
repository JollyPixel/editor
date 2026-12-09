---
"@jolly-pixel/runtime": major
"@jolly-pixel/backend.three": minor
"@jolly-pixel/ui": minor
"@jolly-pixel/desktop": minor
---

Add `runtime.cadence` (throttled or overloaded frames, shown in the HUD), an Energy saving setting capping 3D editors at 30 fps, and a duration returned by `StatsRecorder.end()`. A custom `RuntimeBackend` must add `gpuTime` (`null` if unmeasured).
