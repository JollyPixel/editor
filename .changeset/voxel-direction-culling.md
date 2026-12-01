---
"@jolly-pixel/voxel.renderer": patch
---

On WebGPU devices with `indirect-first-instance`, chunks skip the faces turned away from the camera and from shadow-casting lights, and `renderer.info` counts only the faces drawn.
