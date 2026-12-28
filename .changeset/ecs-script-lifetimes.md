---
"@jolly-pixel/ecs": minor
"@jolly-pixel/desktop": minor
---

Follow components and actors that come and go with `actor.componentRef()` and `actor.actorRef()`, and find them with `findChild`, `findSibling` and `findAncestor`. A component stops receiving calls as soon as it or its actor is removed; `component.live` checks both.
