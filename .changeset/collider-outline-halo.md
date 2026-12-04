---
"@jolly-pixel/backend.three": minor
---

`ColliderOutline` draws 2-pixel lines with a dark halo, dimmed where geometry hides them. The lines now live under the scene root and follow the actor on `update()`, so they no longer show up when you walk the actor's node.
