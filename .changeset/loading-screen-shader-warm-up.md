---
"@jolly-pixel/runtime": major
"@jolly-pixel/backend.three": patch
---

`load()` keeps the loading screen up until the first frame's shaders have compiled (3 s at most) and loads assets during `loadingDelay`. Custom `RuntimeBackend`s must add `pendingCompiles` and `compiled()`.
