---
"@jolly-pixel/ui": major
"@jolly-pixel/runtime": major
"@jolly-pixel/backend.three": major
"@jolly-pixel/utils": minor
"@jolly-pixel/desktop": minor
---

Add `@jolly-pixel/profiler`, a bottom profiler in 3D editors that graphs every metric and records Chrome traces. Import `StatsRecorder` from it, and replace `mountPanel()` with `mountProfiler({ target })` or `mountProfilerDrawer()`.
