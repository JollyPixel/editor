---
"@jolly-pixel/asset-server": patch
"@jolly-pixel/event-store": minor
"@jolly-pixel/sqlite": minor
---

Add `ReplicatedDatabase`, which copies a SQLite database to S3 and restores it when its file is missing. `persistence.sqlite()` also takes an open `SqliteDatabase`. Files projected from an event log that was since rolled back are written again.
