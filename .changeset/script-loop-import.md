---
"@jolly-pixel/ecs": minor
"@jolly-pixel/backend.three": minor
"@jolly-pixel/runtime": major
"@jolly-pixel/loop": patch
"@jolly-pixel/desktop": minor
---

Scripts can import `@jolly-pixel/loop` and pause, slow down or retime the game through `world.loop`, and `suspendWhenHidden` keeps a paused loop paused. The world of a custom `RuntimeBackend` must declare a writable `loop: GameLoop`.
