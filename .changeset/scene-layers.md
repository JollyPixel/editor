---
"@jolly-pixel/ecs": major
"@jolly-pixel/backend.three": major
"@jolly-pixel/physics": minor
"@jolly-pixel/desktop": minor
---

Put actors on render layers with `actor.layers` and pick what cameras draw with `cullingMask` (every layer by default), also in the scene editor. Replace `layer: 3` with `layers: LayerMask.from([3])` and `enableLayer` with `applyLayers`.
