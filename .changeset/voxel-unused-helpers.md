---
"@jolly-pixel/voxel.renderer": major
---

Remove `projectFaceUv()` and `VoxelWorld.uniqueLayerName()`. Call `faceUvs(face, [vertex])` instead of the first; adding, cloning or renaming a layer already picks a free name.
