---
"@jolly-pixel/accounts": major
"@jolly-pixel/asset-server": minor
"@jolly-pixel/event-store": minor
---

Import `SqliteDatabase` from the new `@jolly-pixel/sqlite`, not `accounts/node`, and pass `get` and `all` a zod row schema first. `persistence.sqlite()` files are now owner-only on POSIX, and `createAssetBackend` needs `databaseFiles("events.db")` in `stateIgnores` to git-ignore a SQLite log.
