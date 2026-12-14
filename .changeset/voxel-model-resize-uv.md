---
"@jolly-pixel/desktop": patch
---

Resizing a voxel-model block now resizes its UV faces to match, keeping the same pixels per voxel, and undoes in one step. Golems resize blocks the same way with the new `resizeBlocks` intent.
