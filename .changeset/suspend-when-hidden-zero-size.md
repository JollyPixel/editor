---
"@jolly-pixel/loop": patch
---

`suspendWhenHidden` now also stops the loop while its target has no size, such as a canvas in a `display: none` frame, which an `IntersectionObserver` still reports as visible.
