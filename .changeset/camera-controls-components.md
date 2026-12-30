---
"@jolly-pixel/backend.three": minor
"@jolly-pixel/ecs": patch
"@jolly-pixel/physics": patch
"@jolly-pixel/desktop": patch
---

`Camera3DControls` and `OrbitFlyCamera` (now `OrbitFlyControls`) are no longer cameras: add a `CameraComponent` beside them with the camera options, whose defaults differ (`addAudioListener`, `fov`, `far`). `scene.capture()` keeps changes made by code to audio, models and uniforms.
