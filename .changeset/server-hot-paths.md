---
"@jolly-pixel/accounts": minor
"@jolly-pixel/asset-server": minor
"@jolly-pixel/desktop": patch
---

Avatars and game builds a browser already holds come back as a 304. `@jolly-pixel/accounts/node` exports `SqliteDatabase`, whose `run` returns `changes` and `lastInsertRowid`, and `ProjectFile` exposes a `revision` for its current document.
