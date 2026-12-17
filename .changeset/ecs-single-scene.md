---
"@jolly-pixel/ecs": major
"@jolly-pixel/desktop": minor
---

Run a world without a DOM or a GPU with `Systems.HeadlessWorld`, and read expanded prefabs through `SceneInstance.expansion`. A world now holds one scene: replace `appendScene()` with actors, and `ActorRegistry` in tests with `HeadlessWorld`.
