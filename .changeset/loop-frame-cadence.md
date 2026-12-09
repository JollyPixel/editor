---
"@jolly-pixel/loop": minor
---

Add `FrameCadence`, which tells a frame rate capped from outside (energy saver, battery) from an overloaded one. `FrameRateGovernor` no longer halves below its new `minFps` (30 by default), so displays under 60 Hz no longer halve unless you lower it.
