---
"@jolly-pixel/controls": patch
"@jolly-pixel/backend.three": minor
"@jolly-pixel/desktop": patch
---

A key that runs a `Keyboard` binding no longer reads as held until it is released, and `OrbitFlyControls` ignores its fly and look keys while Ctrl or Meta is held, so shortcuts such as Ctrl+Z no longer move the camera.
