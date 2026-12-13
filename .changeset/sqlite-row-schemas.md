---
"@jolly-pixel/accounts": major
---

`SqliteDatabase.get` and `all` now take a zod schema first and parse every row with it, throwing when a row does not match. Replace `db.get<Row>(sql, ...parameters)` with `db.get(rowSchema, sql, ...parameters)`.
