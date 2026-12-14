---
"@jolly-pixel/runtime": minor
"@jolly-pixel/desktop": patch
---

Add a `"viewport"` value to `focusCanvas`: the canvas takes focus back from a clicked button when the pointer enters it. The 3D editors use it, so Space or Enter pressed over the view no longer presses the last clicked button again.
