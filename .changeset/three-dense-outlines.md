---
"@jolly-pixel/three": patch
"@jolly-pixel/desktop": patch
---

Selecting and orbiting around a detailed mesh no longer stalls the viewport. `Grid` and `AnchorGizmo` cost less to draw; changing `showSection`, `showAxes` or `hideCellOnSection` on a `Grid` now recompiles its shader, so avoid animating them.
