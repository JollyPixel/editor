---
"@jolly-pixel/backend.three": minor
"@jolly-pixel/three": minor
"@jolly-pixel/voxel.renderer": minor
"@jolly-pixel/runtime": patch
---

Update three.js to 0.188.0, where hemisphere and ambient lights also reflect on standard materials.
Breaking: install `three@^0.188.0` and replace the renderer option `webgpu.trackTimestamp` with `gpuTime`.
