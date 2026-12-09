---
"@jolly-pixel/backend.three": patch
"@jolly-pixel/pixel-draw.renderer": patch
"@jolly-pixel/ui": patch
"@jolly-pixel/desktop": patch
---

The renderer's first frame draws at the canvas's size instead of waiting for its first resize report, so 3D editors finish opening sooner. Fields check for a missing theme scope once per tag.
