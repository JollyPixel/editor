---
"@jolly-pixel/three": patch
---

Box silhouettes follow off-center bounds, and `"silhouette"` draws them around `InstancedBufferGeometry` meshes such as voxel map chunks. `HighlightGroupSilhouette` no longer throws on meshes whose vertices all lie on one line.
