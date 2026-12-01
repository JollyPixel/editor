---
"@jolly-pixel/backend.three": minor
"@jolly-pixel/voxel.renderer": patch
---

Frames reach the canvas in one copy: `"draw"` handlers now render into the frame before it is presented. Voxel chunks and distant tile averaging cost less GPU time per frame.
