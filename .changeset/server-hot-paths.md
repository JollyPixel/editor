---
"@jolly-pixel/accounts": minor
"@jolly-pixel/asset-server": minor
"@jolly-pixel/desktop": patch
---

Signed-in requests, project settings, the audit tab and the projects page answer faster. Avatars and game builds a browser already holds now come back as a 304 instead of downloading again. `@jolly-pixel/accounts/node` exports its `SqliteDatabase`, whose `run` now answers `changes` and `lastInsertRowid`, and `ProjectFile` exposes a `revision` naming its current document.
