---
"@jolly-pixel/backend.three": patch
---

`lockAspectRatio()` and `unlockAspectRatio()` resize the canvas right away when the renderer already observes its size, instead of at the next window or parent resize.
