---
"@jolly-pixel/voxel.renderer": minor
"@jolly-pixel/physics": minor
"@jolly-pixel/physics.rapier": minor
"@jolly-pixel/desktop": minor
---

Voxel maps now collide as one smooth trimesh per chunk, so bodies no longer bump on block edges; a body starting inside a block falls through. Rapier trimeshes now smooth shared edges and, like Box3D, collide on front faces only. `computeOcclusionMask()` now accepts any `FacePlacement` iterable.
