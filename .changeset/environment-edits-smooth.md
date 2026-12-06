---
"@jolly-pixel/backend.three": patch
---

Editing fog or sky color values no longer recompiles every material, and switching the fog kind, reflections, sky, glow or tone mapping keeps the last frame on the canvas until the new shaders compile instead of flashing missing objects.
