---
"@jolly-pixel/ecs": minor
"@jolly-pixel/desktop": minor
---

Find actors with `findChild`, `findSibling` and `findAncestor`, and components with `findComponentsInChildren` and `findComponentsInParent`. A component stops receiving calls as soon as it or its actor is removed; `component.live` checks both.
