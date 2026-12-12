---
"@jolly-pixel/ui": major
"@jolly-pixel/runtime": major
"@jolly-pixel/backend.three": major
"@jolly-pixel/voxel.renderer": patch
"@jolly-pixel/utils": minor
"@jolly-pixel/desktop": minor
---

Add `@jolly-pixel/profiler` (a bottom profiler dock in 3D editors), `jolly-figure` and strip `actions` on `jolly-pane-group`. Import `StatsRecorder` from it, replace `mountPanel()` with `mountProfiler({ target })`, and match metrics by `id`: labels changed and `RendererMetrics` drops `group`.
