---
"@jolly-pixel/pixel-draw.renderer": minor
"@jolly-pixel/voxel.renderer": patch
---

Add `PixelDocument.transparency(geometry)`, classifying pixels as opaque, cutout or translucent. Through `VoxelTransparencyPassNode`, full-alpha texels of blended blocks now hide what lies behind, so a window frame stays solid while its glass blends.
