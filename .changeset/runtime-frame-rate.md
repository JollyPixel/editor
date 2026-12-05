---
"@jolly-pixel/runtime": major
"@jolly-pixel/backend.three": major
---

Add a `frameRate` option (`FrameRate.adaptive()`, `display()` or `capped(fps)`) and `runtime.governor`, so a game can turn off halving. Replace `load({ maxFps })` with `frameRate: FrameRate.capped(maxFps)`, or `FrameRate.display()` for `Infinity`.
