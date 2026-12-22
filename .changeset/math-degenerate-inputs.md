---
"@jolly-pixel/math": minor
---

`mat4.decompose` and `quat.lookAt` no longer return NaN for a zero scale, a zero `up` or a non-unit `up` parallel to the view. `Easing` now clamps bezier `y1` and `y2` to the new `EASING_BOUNDS.y`, `[-10, 10]`.
