---
"@jolly-pixel/ecs": minor
"@jolly-pixel/backend.three": minor
"@jolly-pixel/three": minor
---

Add `static` and `batch` render hints (`actor.render`) that skip transform updates and batch meshes sharing a material in Play. `MeshRenderer` and `TextRenderer` now share equal materials: change them through `configure`, not `threeMesh.material`.
