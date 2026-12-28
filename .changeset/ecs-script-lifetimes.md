---
"@jolly-pixel/ecs": minor
"@jolly-pixel/desktop": minor
---

A component stops receiving hooks, timers, `listen()` and `@InputListener` calls as soon as it or its actor is removed, even later in the same frame. Read `component.live` to check both.
