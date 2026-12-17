---
"@jolly-pixel/pixel-draw.renderer": minor
"@jolly-pixel/desktop": patch
---

Drawing on large textures and resizing the canvas are much smoother. Setting `texture` or `texture.init` now copies the source canvas instead of drawing into it: read the result from `textureCanvas()`.
