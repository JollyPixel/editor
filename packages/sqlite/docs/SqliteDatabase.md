# SqliteDatabase

A `node:sqlite` connection. Each SQL text is prepared once and reused while the connection stays open.

### `SqliteDatabase.open(location?, create?)`

Opens or creates the database at `location`, creating its directory. `":memory:"` (`IN_MEMORY_LOCATION`, the default) keeps everything in memory.

File databases use WAL with `synchronous=NORMAL`: a power loss can drop the last commits, a process crash cannot. Foreign keys are enforced.

On POSIX systems, a directory it creates gets mode `0700`, and the database file is set to `0600` on every open, even when it already exists. SQLite gives the WAL and shared-memory files the mode of the database.

With `create`, it answers what `create(db)` returns, such as a store that creates its tables. When `create` throws, the connection is closed and the error propagates.

### `new SqliteDatabase(db)`

Wraps a `DatabaseSync` that is already open, and closes it with `close()`. It turns foreign keys on and changes no other setting.

### `isOpen`

Whether the connection is open. Queries throw once it is closed.

### `userVersion`

The `PRAGMA user_version` of the database, `0` until a store sets it.

### `exec(sql)`

Runs one or more statements without parameters, such as a schema. It drops the prepared statements, so a query prepared before a schema change sees the new columns.

### `get(schema, sql, ...parameters)` and `all(schema, sql, ...parameters)`

Answer the first row, or `undefined`, and every row, each parsed with the `zod` or `zod/mini` `schema`. A row the schema rejects throws a `$ZodError`.

### `run(sql, ...parameters)`

Runs a statement and answers its `changes` and `lastInsertRowid`.

### `transaction(body)`

Runs the synchronous `body` inside `BEGIN IMMEDIATE` and answers its result. A throw rolls the transaction back and propagates.

### `close()`

Closes the connection; closing twice does nothing. It is also `Disposable`.

## `databaseFiles(name)`

The names of the files SQLite may keep for the database `name`: the database, then its `-journal`, `-wal` and `-shm` files. Use it to ignore a database in Git or a file watcher.
