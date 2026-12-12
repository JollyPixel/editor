---
"@jolly-pixel/physics": major
"@jolly-pixel/physics.rapier": minor
"@jolly-pixel/physics.box3d": minor
"@jolly-pixel/desktop": minor
---

Add an experimental Box3D physics engine, plus shape casts, overlaps, collision groups and contact points; ray casts now skip sensors. Custom backends must add `castShape()`, `overlapShape()` and `ContactEvent.touch`, and code using `RayHit` or `ActorRayHit` must use `CastHit` or `ActorCastHit`.
